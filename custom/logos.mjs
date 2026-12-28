import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logosPath = path.join(root, 'temp', 'data', 'logos.json')
const feedsPath = path.join(root, 'temp', 'data', 'feeds.json')

export function loadLogoIndex() {
  if (!fs.existsSync(logosPath) || !fs.existsSync(feedsPath)) {
    return null
  }

  const logos = JSON.parse(fs.readFileSync(logosPath, 'utf8'))
  const feeds = JSON.parse(fs.readFileSync(feedsPath, 'utf8'))
  const logosByStream = new Map()

  for (const logo of logos) {
    if (logo.in_use === false || !isAppLogoUrl(logo.url)) continue
    const keys = [logo.feed ? `${logo.channel}@${logo.feed}` : logo.channel]
    for (const key of keys) {
      if (!logosByStream.has(key)) logosByStream.set(key, [])
      logosByStream.get(key).push(logo)
    }
  }

  return { logosByStream, feeds }
}

export function resolveLogo(xmltvId, name, index) {
  if (!index) return ''
  const channelId = String(xmltvId || '').split('@')[0]
  const direct = pickLogo(index.logosByStream.get(xmltvId) || index.logosByStream.get(channelId) || [])
  if (direct) return direct.url

  const callsign = String(name || '').toUpperCase().match(/\(([KW][A-Z]{2,3})\)/)
  const network = networkOf(name)
  if (!callsign || !network) return ''

  const hits = index.feeds.filter(feed => {
    if (feedNetwork(feed) !== network) return false
    const text = `${feed.id} ${feed.name}`.toUpperCase()
    return new RegExp(`\\b${callsign[1]}(?:-?TV|-?DT)?\\b`).test(text)
  })
  const unique = [...new Map(hits.map(feed => [`${feed.channel}@${feed.id}`, feed])).values()]
  if (unique.length !== 1) return ''

  const logo = pickLogo(index.logosByStream.get(`${unique[0].channel}@${unique[0].id}`) || [])
  return logo?.url || ''
}

export function applyLogos(xml, channels, index) {
  if (!index) return { xml, filled: 0, withLogo: countIcons(xml) }

  const names = new Map(channels.map(channel => [channel.xmltv_id, channel.name]))
  let filled = 0
  const next = xml.replace(/<channel id="([^"]+)">([\s\S]*?)<\/channel>/g, (block, id, inner) => {
    if (inner.includes('<icon ')) return block
    const logo = resolveLogo(decode(id), names.get(decode(id)) || '', index)
    if (!logo) return block
    filled += 1
    return `<channel id="${id}">${inner}<icon src="${escapeXml(logo)}"/></channel>`
  })

  return { xml: next, filled, withLogo: countIcons(next) }
}

export function countIcons(xml) {
  let count = 0
  for (const match of xml.matchAll(/<channel id="[^"]+">([\s\S]*?)<\/channel>/g)) {
    if (match[1].includes('<icon ')) count += 1
  }
  return count
}

export function countIconsInBuffer(buffer) {
  try {
    return countIcons(buffer.toString('utf8'))
  } catch (error) {
    if (!(error instanceof Error) || !/Invalid string length|Cannot create a string longer/i.test(error.message)) {
      throw error
    }
  }

  const open = Buffer.from('<channel ')
  const close = Buffer.from('</channel>')
  const icon = Buffer.from('<icon ')
  let count = 0
  let pos = 0
  while (pos < buffer.length) {
    const start = buffer.indexOf(open, pos)
    if (start < 0) break
    const end = buffer.indexOf(close, start)
    if (end < 0) break
    if (buffer.subarray(start, end).includes(icon)) count += 1
    pos = end + close.length
  }
  return count
}

export function isAppLogoUrl(url) {
  try {
    const parsed = new URL(String(url || ''))
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) return false
    if (!parsed.hostname || (parsed.port && parsed.port !== '443')) return false
    const file = parsed.pathname.split('/').pop() || ''
    const dot = file.lastIndexOf('.')
    if (dot < 0 || dot === file.length - 1) return false
    return ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(file.slice(dot + 1).toLowerCase())
  } catch {
    return false
  }
}

function pickLogo(logos) {
  const usable = logos.filter(logo => isAppLogoUrl(logo.url))
  if (!usable.length) return null
  return [...usable].sort((a, b) => score(b) - score(a))[0]
}

function score(logo) {
  let value = 0
  if (logo.format === 'PNG' || logo.format === 'JPEG' || logo.format === 'WebP') value += 3
  if ((logo.width || 0) >= 200) value += 2
  if ((logo.tags || []).includes('horizontal')) value += 1
  return value
}

function networkOf(name) {
  const match = String(name || '').toUpperCase().match(/^(ABC|NBC|CBS|FOX|CW|PBS|TELEMUNDO|UNIVISION)\b/)
  return match ? match[1] : ''
}

function feedNetwork(feed) {
  const id = String(feed.channel || '').replace(/\.us$/i, '').toUpperCase()
  if (id === 'THECWPLUS' || id === 'CWPLUS') return 'CW'
  return id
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
