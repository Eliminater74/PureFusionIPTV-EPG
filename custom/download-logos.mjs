import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAliases } from './apply-aliases.mjs'
import { readChannelFile } from './channels-file.mjs'
import { loadLogoIndex } from './logos.mjs'
import { buildLogoCatalog } from './write-logo-catalog.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logosDir = path.join(root, 'logos')
const manifestPath = path.join(logosDir, 'manifest.json')
const concurrency = 6
const maxBytes = 2_000_000

export function logoFileName(id, name, extension) {
  const label = slug(name) || 'channel'
  const key = slug(id) || 'id'
  return `${label}--${key}.${extension}`
}

export function imageExtension(bytes) {
  if (!bytes || bytes.length < 12) return ''
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif'
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'webp'
  return ''
}

export async function downloadLogoFolder(catalog, options = {}) {
  const directory = options.directory || logosDir
  const fetchLogo = options.fetchLogo || fetchLogoBytes
  const previous = readManifest(path.join(directory, 'manifest.json'))
  const previousById = new Map(previous.map(entry => [entry.id.toLowerCase(), entry]))
  fs.mkdirSync(directory, { recursive: true })

  const downloaded = new Map()
  const entries = []
  let reused = 0
  let fetched = 0
  let failed = 0

  await mapPool(catalog, concurrency, async row => {
    const prior = previousById.get(row.id.toLowerCase())
    if (prior?.url === row.logo && prior.file && fs.existsSync(path.join(directory, prior.file))) {
      entries.push({ id: row.id, name: row.name, file: prior.file, url: row.logo, sha256: prior.sha256 })
      reused += 1
      return
    }

    let pending = downloaded.get(row.logo)
    if (!pending) {
      pending = fetchLogo(row.logo)
      downloaded.set(row.logo, pending)
    }
    const image = await pending
    if (!image) {
      failed += 1
      return
    }

    const file = logoFileName(row.id, row.name, image.extension)
    fs.writeFileSync(path.join(directory, file), image.bytes)
    entries.push({
      id: row.id,
      name: row.name,
      file,
      url: row.logo,
      sha256: crypto.createHash('sha256').update(image.bytes).digest('hex')
    })
    fetched += 1
  })

  entries.sort((a, b) => a.id.localeCompare(b.id))
  const keep = new Set(entries.map(entry => entry.file))
  for (const file of fs.readdirSync(directory)) {
    if (!/\.(png|jpe?g|gif|webp)$/i.test(file)) continue
    if (!keep.has(file)) fs.rmSync(path.join(directory, file), { force: true })
  }

  const manifestFile = path.join(directory, 'manifest.json')
  const previousManifest = readManifestDocument(manifestFile)
  const unchanged = JSON.stringify(previousManifest.files || []) === JSON.stringify(entries)
  fs.writeFileSync(
    manifestFile,
    `${JSON.stringify({
      generatedAt: unchanged && previousManifest.generatedAt ? previousManifest.generatedAt : new Date().toISOString(),
      count: entries.length,
      files: entries
    }, null, 2)}\n`
  )

  return { saved: entries.length, reused, fetched, failed }
}

async function fetchLogoBytes(url) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(20000),
        headers: {
          'user-agent': 'PureFusionIPTV-EPG/1.0 (logo sync; https://github.com/Eliminater74/PureFusionIPTV-EPG)',
          accept: 'image/png,image/jpeg,image/webp,image/gif,*/*;q=0.8'
        }
      })
      if (!response.ok) {
        if (response.status === 404 || response.status === 410) return null
        continue
      }
      const bytes = Buffer.from(await response.arrayBuffer())
      if (!bytes.length || bytes.length > maxBytes) return null
      const extension = imageExtension(bytes)
      if (!extension) return null
      return { bytes, extension }
    } catch {
      // Retry timeouts and dropped connections.
    }
  }
  return null
}

function readManifest(filepath) {
  return readManifestDocument(filepath).files || []
}

function readManifestDocument(filepath) {
  if (!fs.existsSync(filepath)) return {}
  try {
    const parsed = JSON.parse(fs.readFileSync(filepath, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function slug(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

async function mapPool(items, limit, worker) {
  let next = 0
  async function run() {
    while (next < items.length) {
      const index = next
      next += 1
      await worker(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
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
  const result = await downloadLogoFolder(catalog)
  console.log(`saved ${result.saved} logo files in logos/`)
  console.log(`downloaded ${result.fetched}, reused ${result.reused}, failed ${result.failed}`)
  if (!result.saved) process.exit(1)
}
