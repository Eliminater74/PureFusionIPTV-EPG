import fs from 'node:fs'

export function applyAliases(xml, aliases) {
  if (!aliases.length) return { xml, addedChannels: 0, addedProgrammes: 0 }

  const existingIds = new Set()
  const iconsByChannel = new Map()
  for (const match of xml.matchAll(/<channel id="([^"]+)">([\s\S]*?)<\/channel>/g)) {
    const channelId = decode(match[1])
    existingIds.add(channelId)
    const icon = match[2].match(/<icon\b[^>]*\bsrc="([^"]+)"/)
    if (icon) iconsByChannel.set(channelId, decode(icon[1]))
  }

  const programmesByChannel = new Map()
  let pos = 0
  while (pos < xml.length) {
    const start = xml.indexOf('<programme', pos)
    if (start < 0) break
    const end = xml.indexOf('</programme>', start)
    if (end < 0) break
    const block = xml.slice(start, end + '</programme>'.length)
    const channelMatch = block.match(/\bchannel="([^"]+)"/)
    if (channelMatch) {
      const channelId = decode(channelMatch[1])
      if (!programmesByChannel.has(channelId)) programmesByChannel.set(channelId, [])
      programmesByChannel.get(channelId).push(block)
    }
    pos = end + '</programme>'.length
  }

  const channelBlocks = []
  const programmeBlocks = []
  let addedChannels = 0
  let addedProgrammes = 0

  for (const alias of aliases) {
    if (!alias?.id || !alias?.xmltv_id) continue
    if (existingIds.has(alias.id)) continue
    if (!existingIds.has(alias.xmltv_id)) continue

    const programmes = programmesByChannel.get(alias.xmltv_id) || []
    if (!programmes.length) continue

    const display = escapeXml(alias.name || alias.id)
    const icon = iconsByChannel.get(alias.xmltv_id)
    const iconTag = icon ? `<icon src="${escapeXml(icon)}"/>` : ''
    channelBlocks.push(`<channel id="${escapeXml(alias.id)}"><display-name>${display}</display-name>${iconTag}</channel>`)
    for (const programme of programmes) {
      programmeBlocks.push(programme.replace(/channel="[^"]*"/, `channel="${escapeXml(alias.id)}"`))
      addedProgrammes += 1
    }
    existingIds.add(alias.id)
    addedChannels += 1
  }

  if (!addedChannels) return { xml, addedChannels: 0, addedProgrammes: 0 }

  const insertion = `${channelBlocks.join('\n')}\n${programmeBlocks.join('\n')}\n`
  const next = xml.replace(/<\/tv>\s*$/i, `${insertion}</tv>\n`)
  return { xml: next, addedChannels, addedProgrammes }
}

export function readAliases(filepath) {
  if (!fs.existsSync(filepath)) return []
  const parsed = JSON.parse(fs.readFileSync(filepath, 'utf8'))
  return Array.isArray(parsed) ? parsed : []
}

export function assertAliases(aliases, channels) {
  const errors = []
  const lineupIds = new Set(channels.map(channel => channel.xmltv_id))
  const seen = new Set()

  if (!aliases.length) errors.push('alias list is empty')

  aliases.forEach((alias, index) => {
    const label = alias?.id || `alias ${index + 1}`
    if (!alias?.id) errors.push(`${label}: missing id`)
    if (!alias?.xmltv_id) errors.push(`${label}: missing xmltv_id`)
    if (alias?.id && seen.has(alias.id)) errors.push(`${label}: duplicate alias id`)
    if (alias?.id) seen.add(alias.id)
    if (alias?.xmltv_id && !lineupIds.has(alias.xmltv_id)) {
      errors.push(`${label}: ${alias.xmltv_id} is not in custom/usa.channels.xml`)
    }
  })

  return errors
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function decode(value) {
  return String(value)
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
}
