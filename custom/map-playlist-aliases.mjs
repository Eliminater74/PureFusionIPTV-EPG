import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseChannels } from './channels-file.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const playlistPath = process.argv[2] || path.join(root, 'temp', 'playlists', 'live-channels.json')
const lineupPath = path.join(root, 'custom', 'usa.channels.xml')
const aliasPath = path.join(root, 'custom', 'usa.aliases.json')
const reportPath = path.join(root, 'temp', 'playlists', 'alias-report.json')

if (!fs.existsSync(playlistPath)) {
  console.error(`playlist export not found: ${playlistPath}`)
  process.exit(1)
}

const playlist = JSON.parse(fs.readFileSync(playlistPath, 'utf8'))
const lineup = parseChannels(fs.readFileSync(lineupPath, 'utf8'))

const skipGroup = /ADULT|24\/7|PPV|RADIO|XMAS|CHRISTMAS|FOR ADULTS|INTERNET RADIO/i
const synonyms = new Map([
  ['disneyjr', 'disneyjunior'],
  ['disneyjunior', 'disneyjunior'],
  ['ae', 'a and e'],
  ['aande', 'a and e'],
  ['msnow', 'msnow'],
  ['gsn', 'gameshownetwork'],
  ['e', 'eentertainment'],
  ['eentertainmenttelevision', 'eentertainment'],
  ['byuminustv', 'byutv'],
  ['lafftv', 'laff'],
  ['heroesandicons', 'heroesicons'],
  ['hi', 'heroesicons'],
  ['cartoonnetworkwest', 'cartoonnetwork'],
  ['nickjr', 'nickjr'],
  ['tvland', 'tvland']
])

const idSynonyms = new Map([
  ['eentertainmenttelevision.us', 'e.us'],
  ['gsn.us', 'gameshownetwork.us'],
  ['msnow.us', 'msnbc.us'],
  ['heroesandicons.us', 'heroesandiconsnetwork.us'],
  ['byuminustv.us', 'byutv.us'],
  ['lafftv.us', 'laff.us'],
  ['cwwpix.us', 'wpix71.us'],
  ['mywwor.us', 'wor.us']
])

function baseId(id) {
  return String(id || '').split('@')[0]
}

function compact(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(hd|sd|fhd|uhd|4k|east|west|eastern|pacific|us|usa|tv|channel|the|kids|pluto|feed)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
}

function wantsWest(row) {
  return /\b(west|pacific)\b/i.test(`${row.epgId || ''} ${row.name || ''} ${row.tvgName || ''} ${row.customName || ''}`)
}

function pickFeed(candidates, west) {
  if (!candidates.length) return null
  const ranked = [...candidates].sort((a, b) => feedScore(b, west) - feedScore(a, west))
  return ranked[0]
}

function feedScore(channel, west = false) {
  const text = `${channel.xmltv_id} ${channel.name}`
  let score = 0
  if (/HD/i.test(text)) score += 4
  if (west) {
    if (/West|Pacific/i.test(text)) score += 6
    if (/East|Eastern/i.test(text)) score -= 2
  } else {
    if (/East|Eastern/i.test(text)) score += 3
    if (/West|Pacific/i.test(text)) score -= 1
  }
  return score
}

function isUsaCandidate(channel) {
  if (skipGroup.test(channel.groupTitle || '')) return false
  const epg = channel.epgId || ''
  if (/\.us(@|$)/i.test(epg)) return true
  if (/USA|US TV|PLUTO TV USA|LOCAL|KIDS TV|PREMIUM MOVIES|PREMIUM SPORTS|USA FULL HD/i.test(channel.groupTitle || '')) return true
  if (/^(US|USA)\s*[\|:]/i.test(channel.name || '')) return true
  return false
}

const byExact = new Map()
const byBase = new Map()
const byName = new Map()
const byCallsign = new Map()

for (const channel of lineup) {
  byExact.set(channel.xmltv_id.toLowerCase(), channel)
  const base = baseId(channel.xmltv_id).toLowerCase()
  if (!byBase.has(base)) byBase.set(base, [])
  byBase.get(base).push(channel)

  const name = compact(channel.name)
  if (name) {
    if (!byName.has(name)) byName.set(name, [])
    byName.get(name).push(channel)
  }

  for (const match of channel.name.matchAll(/\b([KW][A-Z]{2,3})(?:-|$|\b)/g)) {
    const callsign = match[1].toLowerCase()
    if (!byCallsign.has(callsign)) byCallsign.set(callsign, [])
    byCallsign.get(callsign).push(channel)
  }
}

function findByName(label, west) {
  let key = compact(label)
  if (synonyms.has(key)) key = compact(synonyms.get(key))
  if (key && byName.has(key)) return pickFeed(byName.get(key), west)

  if (key.length >= 6) {
    for (const [name, channels] of byName) {
      if (name.includes(key) || key.includes(name)) return pickFeed(channels, west)
    }
  } else if (key.length >= 2) {
    const hits = []
    for (const [name, channels] of byName) {
      if (name === key || name.startsWith(key)) hits.push(...channels)
    }
    if (hits.length) return pickFeed(hits, west)
  }
  return null
}

function matchChannel(row) {
  const west = wantsWest(row)
  const epg = String(row.epgId || '').trim()
  if (epg && epg !== 'dummy.epg') {
    const exact = byExact.get(epg.toLowerCase())
    if (exact) return { channel: exact, how: 'exact' }
    if (!/^tvg-id-/i.test(epg)) {
      const synonymId = idSynonyms.get(epg.toLowerCase())
      if (synonymId && byBase.has(synonymId)) {
        return { channel: pickFeed(byBase.get(synonymId), west), how: 'id-synonym' }
      }
      const base = byBase.get(baseId(epg).toLowerCase())
      if (base) return { channel: pickFeed(base, west), how: 'base' }
      const strippedWest = baseId(epg).toLowerCase().replace(/west(?=\.us$)/, '')
      if (strippedWest !== baseId(epg).toLowerCase() && byBase.has(strippedWest)) {
        return { channel: pickFeed(byBase.get(strippedWest), true), how: 'base-west' }
      }
      const callsign = baseId(epg).replace(/\.us$/i, '').toLowerCase()
      if (/^[kw][a-z]{2,4}$/.test(callsign) && byCallsign.has(callsign)) {
        return { channel: pickFeed(byCallsign.get(callsign), west), how: 'callsign' }
      }
    }
  }

  const labels = [row.customName, row.tvgName, row.name].filter(Boolean)
  for (const label of labels) {
    const named = findByName(label, west)
    if (named) return { channel: named, how: 'name' }
    const callsign = String(label).toUpperCase().match(/\b([KW][A-Z]{2,4})\b/)
    if (callsign && /^[KW][A-Z]{2,4}$/.test(callsign[1]) && byCallsign.has(callsign[1].toLowerCase())) {
      return { channel: pickFeed(byCallsign.get(callsign[1].toLowerCase()), west), how: 'callsign-name' }
    }
  }

  return null
}

const aliases = new Map()
const unmatched = []
let considered = 0

function addAlias(id, xmltvId, name) {
  const aliasId = String(id || '').trim()
  if (!aliasId || aliasId === xmltvId) return
  if (aliases.has(aliasId)) return
  aliases.set(aliasId, { id: aliasId, xmltv_id: xmltvId, name: name || aliasId })
}

for (const channel of lineup) {
  const preferred = pickFeed(byBase.get(baseId(channel.xmltv_id).toLowerCase()) || [channel], false)
  addAlias(baseId(channel.xmltv_id), preferred.xmltv_id, preferred.name)
  addAlias(baseId(channel.xmltv_id).toLowerCase(), preferred.xmltv_id, preferred.name)
}

for (const row of playlist) {
  if (!isUsaCandidate(row)) continue
  considered += 1
  const matched = matchChannel(row)
  if (!matched) {
    unmatched.push({
      name: row.name,
      epgId: row.epgId,
      groupTitle: row.groupTitle,
      playlistId: row.playlistId
    })
    continue
  }

  const display = row.customName || row.tvgName || row.name
  const epg = String(row.epgId || '').trim()
  if (epg && epg !== 'dummy.epg') {
    addAlias(epg, matched.channel.xmltv_id, display)
    addAlias(epg.toLowerCase(), matched.channel.xmltv_id, display)
  }
}

const aliasList = [...aliases.values()].sort((a, b) => a.id.localeCompare(b.id))
fs.writeFileSync(aliasPath, `${JSON.stringify(aliasList, null, 2)}\n`)
fs.mkdirSync(path.dirname(reportPath), { recursive: true })
fs.writeFileSync(reportPath, `${JSON.stringify({
  considered,
  aliases: aliasList.length,
  unmatched: unmatched.length,
  unmatchedSamples: unmatched.slice(0, 80)
}, null, 2)}\n`)

console.log(`wrote ${aliasList.length} aliases to custom/usa.aliases.json`)
console.log(`matched playlist rows considered: ${considered}`)
console.log(`unmatched USA playlist rows: ${unmatched.length}`)
