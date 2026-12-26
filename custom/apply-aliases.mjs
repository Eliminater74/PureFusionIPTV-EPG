import fs from 'node:fs'

export function applyAliases(xml, aliases) {
  if (!aliases.length) return { xml, addedChannels: 0, addedProgrammes: 0 }

  const existingIds = new Set([...xml.matchAll(/<channel\b[^>]*\bid="([^"]+)"/g)].map(match => decode(match[1])))
  const programmesByChannel = new Map()
  for (const match of xml.matchAll(/<programme\b[^>]*\bchannel="([^"]+)"[\s\S]*?<\/programme>/g)) {
    const channelId = decode(match[1])
    if (!programmesByChannel.has(channelId)) programmesByChannel.set(channelId, [])
    programmesByChannel.get(channelId).push(match[0])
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
    channelBlocks.push(`<channel id="${escapeXml(alias.id)}"><display-name>${display}</display-name></channel>`)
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
