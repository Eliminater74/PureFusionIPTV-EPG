import assert from 'node:assert/strict'
import { validateGuideBuffer, validateGuideXml } from './guide-xml.mjs'

const xml = `<?xml version="1.0"?><tv>
<channel id="CNN.us@SD"><display-name>CNN</display-name></channel>
<channel id="History.us@East"><display-name>History</display-name></channel>
<programme start="20261227000000 +0000" stop="20261227010000 +0000" channel="History.us@East"><title>Test</title></programme>
</tv>`

const thin = validateGuideXml(xml, {
  expectedChannels: 2,
  expectedChannelIds: ['CNN.us@SD', 'History.us@East'],
  minBytes: 1,
  minProgrammeChannelRatio: 0.7
})
assert.equal(thin.ok, false)
assert.match(thin.errors.join(' '), /listings for 1 of 2 requested channels/)

const covered = validateGuideXml(xml.replace('</tv>', '<programme start="20261227000000 +0000" stop="20261227010000 +0000" channel="CNN.us@SD"><title>News</title></programme></tv>'), {
  expectedChannels: 2,
  expectedChannelIds: ['CNN.us@SD', 'History.us@East'],
  minBytes: 1,
  minProgrammeChannelRatio: 0.7
})
assert.equal(covered.ok, true)

const buffered = validateGuideBuffer(Buffer.from(xml.replace('</tv>', '<programme start="20261227000000 +0000" stop="20261227010000 +0000" channel="CNN.us@SD"><title>News</title></programme></tv>')), {
  expectedChannels: 2,
  expectedChannelIds: ['CNN.us@SD', 'History.us@East'],
  minBytes: 1,
  minProgrammeChannelRatio: 0.7
})
assert.equal(buffered.ok, true)

console.log('guide coverage tests passed')
