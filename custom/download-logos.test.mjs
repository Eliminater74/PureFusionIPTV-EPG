import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { downloadLogoFolder, imageExtension, logoFileName } from './download-logos.mjs'

assert.equal(logoFileName('history.us', 'History', 'png'), 'history--history-us.png')
assert.equal(logoFileName('ABC.us', 'ABC (KABC) Los Angeles', 'png'), 'abc-kabc-los-angeles--abc-us.png')

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
assert.equal(imageExtension(png), 'png')
assert.equal(imageExtension(Buffer.from('<svg></svg>')), '')

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'purefusion-logos-'))
const catalog = [
  { id: 'history.us', name: 'History', logo: 'https://example.com/history.png' },
  { id: 'History.us@East', name: 'History', logo: 'https://example.com/history.png' }
]

let fetches = 0
const first = await downloadLogoFolder(catalog, {
  directory,
  fetchLogo: async () => {
    fetches += 1
    return { bytes: png, extension: 'png' }
  }
})
assert.equal(first.saved, 2)
assert.equal(fetches, 1)
assert.equal(fs.existsSync(path.join(directory, 'history--history-us.png')), true)
assert.equal(fs.existsSync(path.join(directory, 'history--history-us-east.png')), true)

const second = await downloadLogoFolder(catalog, {
  directory,
  fetchLogo: async () => {
    throw new Error('should reuse the saved files')
  }
})
assert.equal(second.reused, 2)
assert.equal(second.fetched, 0)

fs.rmSync(directory, { recursive: true, force: true })
console.log('download logos tests passed')
