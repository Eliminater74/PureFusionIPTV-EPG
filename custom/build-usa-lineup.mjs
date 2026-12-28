import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseChannels } from './channels-file.mjs'
import { compact, isUsaXmltvId } from './match-channels.mjs'
import { isDeadSite, recoverPassportIds } from './remap-sources.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outputPath = path.join(root, 'custom', 'usa.channels.xml')
const channelsApiPath = path.join(root, 'temp', 'data', 'channels.json')
const feedsApiPath = path.join(root, 'temp', 'data', 'feeds.json')

const sources = [
  { file: 'sites/tvpassport.com/tvpassport.com.channels.xml' },
  { file: 'sites/tvguide.com/tvguide.com.channels.xml' },
  { file: 'sites/zap2it.com/zap2it.com.channels.xml' },
  { file: 'sites/ontvtonight.com/ontvtonight.com_us.channels.xml' },
  { file: 'sites/pluto.tv/pluto.tv_us.channels.xml', recoverIds: true },
  { file: 'sites/plex.tv/plex.tv_us.channels.xml', recoverIds: true },
  { file: 'sites/xumo.tv/xumo.tv.channels.xml', recoverIds: true },
  { file: 'sites/i.mjh.nz/i.mjh.nz_samsung.channels.xml', siteIdPrefix: 'SamsungTVPlus/us#' },
  { file: 'sites/i.mjh.nz/i.mjh.nz_pbs.channels.xml' },
  { file: 'sites/i.mjh.nz/i.mjh.nz_metv.channels.xml' },
  { file: 'sites/tcm.com/tcm.com.channels.xml' }
]

const official = loadOfficialIndex()
const previousLineup = fs.existsSync(outputPath) ? parseChannels(fs.readFileSync(outputPath, 'utf8')) : []
const picked = new Map()
const sourceCounts = {}
let recovered = 0

for (const channel of previousLineup) {
  if (!channel.xmltv_id || isDeadSite(channel.site)) continue
  picked.set(channel.xmltv_id, channel)
}

for (const source of sources) {
  const filepath = path.join(root, source.file)
  if (!fs.existsSync(filepath)) continue
  let channels = parseChannels(fs.readFileSync(filepath, 'utf8'))
  if (source.file.includes('tvpassport.com')) {
    channels = recoverPassportIds(channels, previousLineup)
  }

  for (const channel of channels) {
    if (!channel.site || !channel.site_id || !channel.name) continue
    if (isDeadSite(channel.site)) continue
    if (source.siteIdPrefix && !channel.site_id.startsWith(source.siteIdPrefix)) continue

    let xmltvId = channel.xmltv_id
    if (!xmltvId && source.recoverIds) {
      xmltvId = official.recover(channel.name)
      if (xmltvId) recovered += 1
    }
    if (!xmltvId || !isUsaXmltvId(xmltvId)) continue

    const next = { ...channel, xmltv_id: xmltvId, lang: channel.lang || 'en' }
    if (picked.has(xmltvId)) {
      const current = picked.get(xmltvId)
      if (sourceRank(next) > sourceRank(current) || (sourceRank(next) === sourceRank(current) && rank(next) > rank(current))) {
        picked.set(xmltvId, next)
      }
      continue
    }
    picked.set(xmltvId, next)
    sourceCounts[next.site] = (sourceCounts[next.site] || 0) + 1
  }
}

const lineup = [...picked.values()].sort((a, b) => a.name.localeCompare(b.name) || a.xmltv_id.localeCompare(b.xmltv_id))
for (const key of Object.keys(sourceCounts)) delete sourceCounts[key]
for (const channel of lineup) sourceCounts[channel.site] = (sourceCounts[channel.site] || 0) + 1
const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<channels>',
  ...lineup.map(channel => `  <channel site="${escapeXml(channel.site)}" site_id="${escapeXml(channel.site_id)}" lang="${escapeXml(channel.lang || 'en')}" xmltv_id="${escapeXml(channel.xmltv_id)}">${escapeXml(channel.name)}</channel>`),
  '</channels>',
  ''
].join('\n')

fs.writeFileSync(outputPath, xml)
console.log(`wrote ${lineup.length} USA channels to custom/usa.channels.xml`)
console.log(`recovered ${recovered} official ids for FAST channels that had an empty xmltv_id`)
console.log(sourceCounts)

function loadOfficialIndex() {
  if (!fs.existsSync(channelsApiPath) || !fs.existsSync(feedsApiPath)) {
    console.error('temp/data/channels.json and temp/data/feeds.json are required to recover empty FAST ids')
    console.error('Download them from https://iptv-org.github.io/api/channels.json and feeds.json')
    return { recover: () => '' }
  }

  const channels = JSON.parse(fs.readFileSync(channelsApiPath, 'utf8')).filter(channel => channel.country === 'US' && !channel.closed)
  const feeds = JSON.parse(fs.readFileSync(feedsApiPath, 'utf8'))
  const feedsByChannel = new Map()
  for (const feed of feeds) {
    if (!feedsByChannel.has(feed.channel)) feedsByChannel.set(feed.channel, [])
    feedsByChannel.get(feed.channel).push(feed)
  }

  const byExactName = new Map()
  const byCompactName = new Map()
  for (const channel of channels) {
    addName(byExactName, String(channel.name || '').trim().toLowerCase(), channel)
    addName(byCompactName, compact(channel.name), channel)
    for (const name of channel.alt_names || []) {
      addName(byExactName, String(name || '').trim().toLowerCase(), channel)
      if (compact(name).length >= 8) addName(byCompactName, compact(name), channel)
    }
  }

  return {
    recover(name) {
      const exact = uniqueChannel(byExactName.get(String(name || '').trim().toLowerCase()))
      const compacted = uniqueChannel(byCompactName.get(compact(name)))
      const channel = exact || compacted
      if (!channel) return ''
      const feed = pickFeed(feedsByChannel.get(channel.id) || [])
      return feed ? `${channel.id}@${feed.id}` : `${channel.id}@SD`
    }
  }
}

function addName(map, key, channel) {
  if (!key) return
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(channel)
}

function uniqueChannel(hits) {
  if (!hits?.length) return null
  const unique = [...new Map(hits.map(hit => [hit.id, hit])).values()]
  return unique.length === 1 ? unique[0] : null
}

function pickFeed(feeds) {
  if (!feeds.length) return null
  return [...feeds].sort((a, b) => Number(b.is_main) - Number(a.is_main) || String(a.id).localeCompare(String(b.id)))[0]
}

function sourceRank(channel) {
  if (channel.site === 'tvpassport.com') return 5
  if (channel.site === 'tvguide.com') return 4
  if (channel.site === 'zap2it.com' || channel.site === 'ontvtonight.com') return 3
  if (isDeadSite(channel.site)) return 0
  return 2
}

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
