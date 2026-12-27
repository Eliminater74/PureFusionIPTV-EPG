import assert from 'node:assert/strict'
import { applyAliases } from './apply-aliases.mjs'
import { applyLogos, isAppLogoUrl, resolveLogo } from './logos.mjs'
import { buildLogoCatalog } from './write-logo-catalog.mjs'

const index = {
  logosByStream: new Map([
    ['History.us', [
      { url: 'https://example.com/history.svg', format: 'SVG', width: 500, tags: [] },
      { url: 'https://example.com/history.png', format: 'PNG', width: 500, tags: [] }
    ]],
    ['ABC.us@KABCTV', [{ url: 'https://example.com/kabc.png', format: 'PNG', width: 960, tags: [] }]],
    ['Fox.us@KHBBLD', [{ url: 'https://example.com/fox.png', format: 'PNG', width: 200, tags: [] }]]
  ]),
  feeds: [
    { channel: 'ABC.us', id: 'KABCTV', name: 'KABC-TV' },
    { channel: 'Fox.us', id: 'KHBBLD', name: 'KHBB-LD' }
  ]
}

assert.equal(isAppLogoUrl('https://example.com/history.svg'), false)
assert.equal(isAppLogoUrl('http://example.com/history.png'), false)
assert.equal(resolveLogo('History.us@East', 'History', index), 'https://example.com/history.png')
assert.equal(resolveLogo('KABCTV71.us@HD', 'ABC (KABC) Los Angeles, CA HD', index), 'https://example.com/kabc.png')
assert.equal(resolveLogo('KHBBLD211.us@HD', 'ABC (KHBB) Helena, MT HD', index), '')

const filled = applyLogos(
  '<tv><channel id="History.us@East"><display-name>History</display-name></channel><channel id="KABCTV71.us@HD"><display-name>ABC (KABC) Los Angeles, CA HD</display-name></channel></tv>',
  [
    { xmltv_id: 'History.us@East', name: 'History' },
    { xmltv_id: 'KABCTV71.us@HD', name: 'ABC (KABC) Los Angeles, CA HD' }
  ],
  index
)
assert.equal(filled.filled, 2)
assert.match(filled.xml, /History\.us@East"><display-name>History<\/display-name><icon src="https:\/\/example.com\/history.png"\/>/)

const aliased = applyAliases(
  filled.xml.replace(
    '</tv>',
    '<programme channel="History.us@East" start="20261227000000 +0000" stop="20261227010000 +0000"><title>Test</title></programme></tv>'
  ),
  [{ id: 'History.us', xmltv_id: 'History.us@East', name: 'History' }]
)
assert.match(aliased.xml, /channel id="History.us"><display-name>History<\/display-name><icon src="https:\/\/example.com\/history.png"\/>/)

const catalog = buildLogoCatalog(
  [{ xmltv_id: 'History.us@East', name: 'History' }],
  [{ id: 'History.us', xmltv_id: 'History.us@East', name: 'HISTORY' }],
  index
)
assert.deepEqual(
  catalog.map(row => row.id),
  ['History.us', 'History.us@East']
)
assert.equal(catalog.find(row => row.id === 'History.us').logo, 'https://example.com/history.png')
assert.deepEqual(catalog.find(row => row.id === 'History.us').alt_names, ['History'])

console.log('logos tests passed')
