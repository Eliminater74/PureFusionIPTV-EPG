import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const sources = [
  {
    site: 'tvpassport.com',
    file: 'sites/tvpassport.com/tvpassport.com.channels.xml',
    note: 'preferred USA source'
  },
  {
    site: 'tvguide.com',
    file: 'sites/tvguide.com/tvguide.com.channels.xml',
    note: 'use when TVPassport has no listing'
  },
  {
    site: 'zap2it.com',
    file: 'sites/zap2it.com/zap2it.com.channels.xml',
    note: 'many entries have an empty xmltv_id'
  },
  {
    site: 'tvtv.us',
    file: 'sites/tvtv.us/tvtv.us.channels.xml',
    note: 'US lineup ids missing from TVPassport'
  },
  {
    site: 'ontvtonight.com',
    file: 'sites/ontvtonight.com/ontvtonight.com_us.channels.xml',
    note: 'US listings; skip empty xmltv_id and Canada rows'
  },
  {
    site: 'pluto.tv',
    file: 'sites/pluto.tv/pluto.tv_us.channels.xml',
    note: 'Pluto TV US'
  },
  {
    site: 'plex.tv',
    file: 'sites/plex.tv/plex.tv_us.channels.xml',
    note: 'Plex US'
  },
  {
    site: 'xumo.tv',
    file: 'sites/xumo.tv/xumo.tv.channels.xml',
    note: 'Xumo; keep .us ids only'
  },
  {
    site: 'distro.tv',
    file: 'sites/distro.tv/distro.tv.channels.xml',
    note: 'DistroTV US'
  },
  {
    site: 'i.mjh.nz',
    file: 'sites/i.mjh.nz/i.mjh.nz_samsung.channels.xml',
    note: 'Samsung TV Plus; use a SamsungTVPlus/us site_id'
  },
  {
    site: 'i.mjh.nz',
    file: 'sites/i.mjh.nz/i.mjh.nz_pbs.channels.xml',
    note: 'PBS stations'
  },
  {
    site: 'i.mjh.nz',
    file: 'sites/i.mjh.nz/i.mjh.nz_metv.channels.xml',
    note: 'MeTV'
  },
  {
    site: 'tcm.com',
    file: 'sites/tcm.com/tcm.com.channels.xml',
    note: 'TCM US'
  }
]

const args = process.argv.slice(2)
let siteFilter = ''
let limit = 25
const queryParts = []

for (const arg of args) {
  if (arg === '--help' || arg === '-h') {
    printHelp()
    process.exit(0)
  } else if (arg.startsWith('--site=')) {
    siteFilter = arg.slice('--site='.length).trim()
  } else if (arg.startsWith('--limit=')) {
    limit = Number(arg.slice('--limit='.length))
  } else if (arg.startsWith('-')) {
    console.error(`Unknown option: ${arg}`)
    printHelp()
    process.exit(1)
  } else {
    queryParts.push(arg)
  }
}

const query = queryParts.join(' ').trim()

if (!query) {
  printHelp()
  process.exit(1)
}

if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
  console.error('--limit must be an integer from 1 to 200')
  process.exit(1)
}

const selected = sources.filter(source => !siteFilter || source.site === siteFilter)
if (selected.length === 0) {
    console.error(
      `Unknown site "${siteFilter}". Use tvpassport.com, tvguide.com, zap2it.com, tvtv.us, ontvtonight.com, pluto.tv, plex.tv, xumo.tv, distro.tv, i.mjh.nz, or tcm.com.`
    )
  process.exit(1)
}

const needle = query.toLowerCase()
const matches = []

for (const source of selected) {
  const filepath = path.join(root, source.file)
  const xml = fs.readFileSync(filepath, 'utf8')
  const lines = xml.split(/\r?\n/)

  for (const line of lines) {
    if (!line.includes('<channel ')) continue
    if (!line.toLowerCase().includes(needle)) continue

    matches.push({
      source,
      line: line.trim(),
      hasXmltvId: /xmltv_id="[^"]+"/.test(line)
    })
  }
}

matches.sort((a, b) => {
  const rank = source => sources.findIndex(item => item.site === source.site)
  return (
    relevance(a) - relevance(b) ||
    Number(b.hasXmltvId) - Number(a.hasXmltvId) ||
    rank(a.source) - rank(b.source) ||
    a.line.localeCompare(b.line)
  )
})

const shown = matches.slice(0, limit)

console.log(`Query: ${query}`)
console.log(`Preferred source: tvpassport.com`)
console.log(`${matches.length} match(es), showing ${shown.length}.`)
console.log('Copy one <channel> line into custom/usa.channels.xml.')
console.log('Keep each xmltv_id unique. Skip lines whose xmltv_id is empty.')
console.log('')

let currentSite = ''
for (const match of shown) {
  if (match.source.site !== currentSite) {
    currentSite = match.source.site
    console.log(`${currentSite} (${match.source.note})`)
  }
  console.log(`  ${match.line}`)
  if (!match.hasXmltvId) {
    console.log('    xmltv_id is empty. Do not copy this line until an official iptv-org id is set.')
  }
}

if (matches.length > shown.length) {
  console.log('')
  console.log(`Results truncated. Raise the cap with --limit=${Math.min(matches.length, 200)}.`)
}

function relevance(match) {
  const id = attribute(match.line, 'xmltv_id').toLowerCase()
  const name = match.line.replace(/<[^>]+>/g, '').trim().toLowerCase()
  const baseId = id.split('@')[0]
  if (baseId === needle || baseId.startsWith(`${needle}.`) || id.startsWith(`${needle}@`)) return 0
  if (name === needle || name.startsWith(`${needle} `) || name.startsWith(`${needle}-`)) return 1
  return 2
}

function attribute(line, name) {
  const match = line.match(new RegExp(`${name}="([^"]*)"`))
  return match ? match[1] : ''
}

function printHelp() {
  console.log(`Usage: npm run purefusion:find-channel -- <query> [--site=<site>] [--limit=<n>]

Search USA channel definitions already shipped with this fork.

Examples:
  npm run purefusion:find-channel -- AMC
  npm run purefusion:find-channel -- "Newsmax" --site=tvpassport.com
  npm run purefusion:find-channel -- WTVT

Sites, in preference order:
  tvpassport.com    primary USA source
  tvguide.com       when TVPassport has no listing
  zap2it.com        USA listings, xmltv_id often blank
  tvtv.us           extra US lineup ids
  ontvtonight.com   US file only
  pluto.tv          Pluto TV US
  plex.tv           Plex US
  xumo.tv           keep .us ids only
  distro.tv         DistroTV
  i.mjh.nz          Samsung TV Plus US, PBS, MeTV`)
}
