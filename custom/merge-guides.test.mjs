import assert from 'node:assert/strict'
import { applyAliasesToFile } from './apply-aliases.mjs'
import { mergeGuideFiles, mergeGuideXml } from './merge-guides.mjs'
import { parseChannels, writeChannelFile } from './channels-file.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const merged = mergeGuideXml([
  `<?xml version="1.0"?><tv>
<channel id="Pluto.us"><display-name>Pluto</display-name></channel>
<programme start="20261228000000 +0000" stop="20261228010000 +0000" channel="Pluto.us"><title>One</title></programme>
</tv>`,
  `<?xml version="1.0"?><tv>
<channel id="CNN.us@SD"><display-name>CNN</display-name></channel>
<programme start="20261228000000 +0000" stop="20261228010000 +0000" channel="CNN.us@SD"><title>News</title></programme>
</tv>`
])

assert.match(merged, /channel id="Pluto.us"/)
assert.match(merged, /channel id="CNN.us@SD"/)
assert.equal((merged.match(/<programme /g) || []).length, 2)

const manyProgrammes = Array.from({ length: 200000 }, (_, index) => (
  `<programme start="20261228000000 +0000" stop="20261228010000 +0000" channel="CNN.us@SD"><title>Show ${index}</title></programme>`
)).join('\n')
const large = mergeGuideXml([
  `<tv><channel id="CNN.us@SD"><display-name>CNN</display-name></channel>\n${manyProgrammes}\n</tv>`
])
assert.equal((large.match(/<programme /g) || []).length, 200000)

const filepath = path.join(os.tmpdir(), 'purefusion-channel-write.xml')
writeChannelFile(filepath, [
  {
    site: 'tvpassport.com',
    site_id: 'ae-us-hd--eastern-feed/17034',
    lang: 'en',
    xmltv_id: 'AE.us@East',
    name: 'A&E US HD - Eastern Feed'
  }
])
const written = parseChannels(fs.readFileSync(filepath, 'utf8'))
assert.equal(written[0].name, 'A&E US HD - Eastern Feed')
assert.equal(written[0].xmltv_id, 'AE.us@East')
fs.rmSync(filepath, { force: true })

const mergedPath = path.join(os.tmpdir(), 'purefusion-merged-guide.xml')
const firstPath = path.join(os.tmpdir(), 'purefusion-merge-a.xml')
const secondPath = path.join(os.tmpdir(), 'purefusion-merge-b.xml')
fs.writeFileSync(firstPath, '<tv><channel id="Pluto.us"><display-name>Pluto</display-name></channel><programme channel="Pluto.us"><title>One</title></programme></tv>')
fs.writeFileSync(secondPath, '<tv><channel id="CNN.us@SD"><display-name>CNN</display-name></channel><programme channel="CNN.us@SD"><title>News</title></programme></tv>')
mergeGuideFiles([firstPath, secondPath], mergedPath)
const mergedFile = fs.readFileSync(mergedPath, 'utf8')
assert.match(mergedFile, /channel id="Pluto.us"/)
assert.match(mergedFile, /channel id="CNN.us@SD"/)

const aliasedPath = path.join(os.tmpdir(), 'purefusion-aliased-guide.xml')
applyAliasesToFile(mergedPath, aliasedPath, [{ id: 'CNN.us', xmltv_id: 'CNN.us@SD', name: 'CNN' }])
const aliasedFile = fs.readFileSync(aliasedPath, 'utf8')
assert.match(aliasedFile, /channel id="CNN.us"/)
assert.match(aliasedFile, /programme channel="CNN.us"/)

for (const tempFile of [mergedPath, firstPath, secondPath, aliasedPath]) {
  fs.rmSync(tempFile, { force: true })
}

console.log('guide merge tests passed')
