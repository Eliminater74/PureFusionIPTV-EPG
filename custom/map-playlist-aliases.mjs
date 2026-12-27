import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseChannels } from './channels-file.mjs'
import {
  baseId,
  createLineupIndex,
  isLoopOrPlaceholder,
  matchPlaylistChannel,
  pickFeed
} from './match-channels.mjs'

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
const index = createLineupIndex(lineup)

const skipGroup = /ADULT|24\/7|PPV|RADIO|XMAS|CHRISTMAS|FOR ADULTS|INTERNET RADIO/i

function isUsaCandidate(channel) {
  if (skipGroup.test(channel.groupTitle || '')) return false
  if (isLoopOrPlaceholder(channel)) return false
  const epg = channel.epgId || ''
  if (/\.us(@|$)/i.test(epg)) return true
  if (/USA|US TV|PLUTO TV USA|LOCAL|KIDS TV|PREMIUM MOVIES|PREMIUM SPORTS|USA FULL HD/i.test(channel.groupTitle || '')) return true
  if (/^(US|USA)\s*[\|:]/i.test(channel.name || '')) return true
  return false
}

const aliases = new Map()
const unmatched = []
const skippedConflicts = []
let considered = 0

function addAlias(id, xmltvId, name) {
  const aliasId = String(id || '').trim()
  if (!aliasId || aliasId === xmltvId) return
  if (aliases.has(aliasId)) return
  aliases.set(aliasId, { id: aliasId, xmltv_id: xmltvId, name: name || aliasId })
}

for (const channel of lineup) {
  const preferred = pickFeed(index.byBase.get(baseId(channel.xmltv_id).toLowerCase()) || [channel], false)
  addAlias(baseId(channel.xmltv_id), preferred.xmltv_id, preferred.name)
  addAlias(baseId(channel.xmltv_id).toLowerCase(), preferred.xmltv_id, preferred.name)
}

const rowsByEpg = new Map()
for (const row of playlist) {
  if (!isUsaCandidate(row)) continue
  considered += 1
  const epg = String(row.epgId || '').trim()
  if (epg && epg !== 'dummy.epg') {
    if (!rowsByEpg.has(epg)) rowsByEpg.set(epg, [])
    rowsByEpg.get(epg).push(row)
  }

  const matched = matchPlaylistChannel(row, index)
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
  if (epg && epg !== 'dummy.epg') {
    addAlias(epg, matched.channel.xmltv_id, display)
    addAlias(epg.toLowerCase(), matched.channel.xmltv_id, display)
  }
}

for (const [epg, rows] of rowsByEpg) {
  const names = [...new Set(rows.map(row => String(row.customName || row.tvgName || row.name || '').trim()).filter(Boolean))]
  if (names.length < 2) continue
  const matches = rows.map(row => matchPlaylistChannel(row, index)).filter(Boolean)
  const counts = new Map()
  for (const match of matches) {
    counts.set(match.channel.xmltv_id, (counts.get(match.channel.xmltv_id) || 0) + 1)
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) {
    aliases.delete(epg)
    aliases.delete(epg.toLowerCase())
    skippedConflicts.push({ epgId: epg, names, targets: ranked.map(([id]) => id) })
    continue
  }
  if (ranked.length) {
    const winner = matches.find(match => match.channel.xmltv_id === ranked[0][0])
    aliases.delete(epg)
    aliases.delete(epg.toLowerCase())
    addAlias(epg, winner.channel.xmltv_id, winner.channel.name)
    addAlias(epg.toLowerCase(), winner.channel.xmltv_id, winner.channel.name)
  }
}

const aliasList = [...aliases.values()].sort((a, b) => a.id.localeCompare(b.id))
fs.writeFileSync(aliasPath, `${JSON.stringify(aliasList, null, 2)}\n`)
fs.mkdirSync(path.dirname(reportPath), { recursive: true })
fs.writeFileSync(reportPath, `${JSON.stringify({
  considered,
  aliases: aliasList.length,
  unmatched: unmatched.length,
  skippedConflicts: skippedConflicts.length,
  unmatchedSamples: unmatched.slice(0, 80),
  conflictSamples: skippedConflicts.slice(0, 40)
}, null, 2)}\n`)

console.log(`wrote ${aliasList.length} aliases to custom/usa.aliases.json`)
console.log(`matched playlist rows considered: ${considered}`)
console.log(`unmatched USA playlist rows: ${unmatched.length}`)
console.log(`skipped conflicting playlist ids: ${skippedConflicts.length}`)
