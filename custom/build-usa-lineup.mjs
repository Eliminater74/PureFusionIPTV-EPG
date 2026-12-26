import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { countryCode, parseChannels } from './channels-file.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outputPath = path.join(root, 'custom', 'usa.channels.xml')

const sources = [
  { file: 'sites/tvpassport.com/tvpassport.com.channels.xml' },
  { file: 'sites/tvguide.com/tvguide.com.channels.xml' },
  { file: 'sites/zap2it.com/zap2it.com.channels.xml' },
  { file: 'sites/tvtv.us/tvtv.us.channels.xml' },
  { file: 'sites/ontvtonight.com/ontvtonight.com_us.channels.xml' },
  { file: 'sites/pluto.tv/pluto.tv_us.channels.xml' },
  { file: 'sites/plex.tv/plex.tv_us.channels.xml' },
  { file: 'sites/xumo.tv/xumo.tv.channels.xml' },
  { file: 'sites/distro.tv/distro.tv.channels.xml' },
  { file: 'sites/i.mjh.nz/i.mjh.nz_samsung.channels.xml', siteIdPrefix: 'SamsungTVPlus/us#' },
  { file: 'sites/i.mjh.nz/i.mjh.nz_pbs.channels.xml' },
  { file: 'sites/i.mjh.nz/i.mjh.nz_metv.channels.xml' },
  { file: 'sites/tcm.com/tcm.com.channels.xml' }
]

const picked = new Map()
const sourceCounts = {}

for (const source of sources) {
  const filepath = path.join(root, source.file)
  if (!fs.existsSync(filepath)) continue
  const channels = parseChannels(fs.readFileSync(filepath, 'utf8'))

  for (const channel of channels) {
    if (!channel.site || !channel.site_id || !channel.xmltv_id || !channel.name) continue
    if (countryCode(channel.xmltv_id) !== 'us') continue
    if (source.siteIdPrefix && !channel.site_id.startsWith(source.siteIdPrefix)) continue
    if (picked.has(channel.xmltv_id)) {
      const current = picked.get(channel.xmltv_id)
      if (rank(channel) > rank(current)) picked.set(channel.xmltv_id, channel)
      continue
    }
    picked.set(channel.xmltv_id, { ...channel, lang: channel.lang || 'en' })
    sourceCounts[channel.site] = (sourceCounts[channel.site] || 0) + 1
  }
}

const lineup = [...picked.values()].sort((a, b) => a.name.localeCompare(b.name) || a.xmltv_id.localeCompare(b.xmltv_id))
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<channels>',
  ...lineup.map(channel => `  <channel site="${escapeXml(channel.site)}" site_id="${escapeXml(channel.site_id)}" lang="${escapeXml(channel.lang || 'en')}" xmltv_id="${escapeXml(channel.xmltv_id)}">${escapeXml(channel.name)}</channel>`),
  '</channels>',
  ''
].join('\n')

fs.writeFileSync(outputPath, xml)
console.log(`wrote ${lineup.length} USA channels to custom/usa.channels.xml`)
console.log(sourceCounts)

function rank(channel) {
  const text = `${channel.xmltv_id} ${channel.name}`
  let score = 0
  if (/HD/i.test(text)) score += 4
  if (/East|Eastern/i.test(text)) score += 3
  if (/West|Pacific/i.test(text)) score -= 1
  return score
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
