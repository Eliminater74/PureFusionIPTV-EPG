import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readChannelFile } from './channels-file.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const lineup = readChannelFile(path.join(root, 'custom', 'usa.channels.xml'))
const aliasPath = path.join(root, 'custom', 'usa.aliases.json')
const aliases = JSON.parse(fs.readFileSync(aliasPath, 'utf8'))
const lineupIds = new Set(lineup.map(channel => channel.xmltv_id))
const kept = aliases.filter(alias => lineupIds.has(alias.xmltv_id))

fs.writeFileSync(aliasPath, `${JSON.stringify(kept, null, 2)}\n`)
console.log(`kept ${kept.length} aliases and removed ${aliases.length - kept.length} aliases whose channels left the lineup`)
