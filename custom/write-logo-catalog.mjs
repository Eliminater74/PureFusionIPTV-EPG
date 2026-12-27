import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAliases } from './apply-aliases.mjs'
import { readChannelFile } from './channels-file.mjs'
import { loadLogoIndex, resolveLogo } from './logos.mjs'

const MAX_ROWS = 20000
const MAX_ID = 64

export function buildLogoCatalog(channels, aliases, index) {
  const byXmltvId = new Map(channels.map(channel => [channel.xmltv_id, channel]))
  const rows = new Map()

  for (const channel of channels) {
    addRow(rows, channel.xmltv_id, channel.name, resolveLogo(channel.xmltv_id, channel.name, index), channel.name)
  }

  for (const alias of aliases) {
    const source = byXmltvId.get(alias.xmltv_id)
    const logo = resolveLogo(alias.xmltv_id, source?.name || alias.name || '', index)
    addRow(rows, alias.id, alias.name || source?.name || alias.id, logo, source?.name || '')
  }

  return [...rows.values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, MAX_ROWS)
}

function addRow(rows, id, name, logo, altName) {
  const catalogId = String(id || '').trim()
  const display = String(name || '').trim()
  if (!catalogId || catalogId.length > MAX_ID || !display || !logo) return

  const key = catalogId.toLowerCase()
  if (rows.has(key)) return

  const row = { id: catalogId, name: display, country: 'US', logo }
  const alt = String(altName || '').trim()
  if (alt && alt !== display) row.alt_names = [alt]
  rows.set(key, row)
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const index = loadLogoIndex()
  if (!index) {
    console.error('temp/data/logos.json and feeds.json are required')
    process.exit(1)
  }
  const catalog = buildLogoCatalog(
    readChannelFile(path.join(root, 'custom', 'usa.channels.xml')),
    readAliases(path.join(root, 'custom', 'usa.aliases.json')),
    index
  )
  const output = path.join(root, 'public', 'logos.json')
  fs.mkdirSync(path.dirname(output), { recursive: true })
  fs.writeFileSync(output, `${JSON.stringify(catalog)}\n`)
  console.log(`wrote ${catalog.length} logos to public/logos.json`)
}
