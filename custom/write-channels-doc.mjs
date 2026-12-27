import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseChannels } from './channels-file.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const lineup = parseChannels(fs.readFileSync(path.join(root, 'custom', 'usa.channels.xml'), 'utf8'))
const aliases = JSON.parse(fs.readFileSync(path.join(root, 'custom', 'usa.aliases.json'), 'utf8'))
const sourceCounts = {}
for (const channel of lineup) sourceCounts[channel.site] = (sourceCounts[channel.site] || 0) + 1
const sourceSummary = Object.entries(sourceCounts)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([site, count]) => `${site} ${count}`)
  .join(', ')

const rows = lineup
  .slice()
  .sort((a, b) => a.name.localeCompare(b.name) || a.xmltv_id.localeCompare(b.xmltv_id))
  .map(channel => `| ${escapeCell(channel.name)} | \`${channel.xmltv_id}\` | \`${channel.site}\` | \`${channel.site_id}\` |`)

const markdown = [
  '# Configured USA channels',
  '',
  `${lineup.length} USA channels. One row is one unique XMLTV id in [\`usa.channels.xml\`](usa.channels.xml). TVPassport is used first. TVGuide, TVTV, OnTVTonight, Pluto TV, Plex, Xumo, DistroTV, Samsung TV Plus US, PBS, MeTV, and TCM fill ids TVPassport does not map. East or HD is used when the same id has more than one listing. The XMLTV id is what players map against.`,
  '',
  `Playlist ids from WickedIPTV, PinkPoneyClub, and NexusIPTV are published as aliases in [\`usa.aliases.json\`](usa.aliases.json). ${aliases.length} aliases copy a scraped channel onto the playlist \`tvg-id\`, such as \`History.us\` for \`History.us@East\`.`,
  '',
  `Sources in this file: ${sourceSummary}.`,
  '',
  '| Channel | XMLTV id | Source | Site id |',
  '| --- | --- | --- | --- |',
  ...rows,
  ''
].join('\n')

fs.writeFileSync(path.join(root, 'custom', 'CHANNELS.md'), markdown)
console.log(`wrote ${lineup.length} rows to custom/CHANNELS.md`)

function escapeCell(value) {
  return String(value).replace(/\|/g, '\\|')
}
