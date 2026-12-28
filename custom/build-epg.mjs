import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { assertChannelList, readChannelFile, writeChannelFile } from './channels-file.mjs'
import { applyAliasesToFile, assertAliases, readAliases } from './apply-aliases.mjs'
import { applyLogos, countIconsInBuffer, loadLogoIndex } from './logos.mjs'
import { buildLogoCatalog } from './write-logo-catalog.mjs'
import { mergeGuideFiles } from './merge-guides.mjs'
import { reportValidation, validateGuideFile } from './validate-guide.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const channelsPath = path.join(root, 'custom', 'usa.channels.xml')
const aliasesPath = path.join(root, 'custom', 'usa.aliases.json')
const tempGuidePath = path.join(root, 'temp', 'purefusion-guide.xml')
const passportChannelsPath = path.join(root, 'temp', 'usa.passport.channels.xml')
const fastChannelsPath = path.join(root, 'temp', 'usa.fast.channels.xml')
const passportGuidePath = path.join(root, 'temp', 'purefusion-passport.xml')
const fastGuidePath = path.join(root, 'temp', 'purefusion-fast.xml')
const publicDir = path.join(root, 'public')
const guidePath = path.join(publicDir, 'guide.xml')
const gzipPath = path.join(publicDir, 'guide.xml.gz')
const statusPath = path.join(publicDir, 'status.json')
const logoCatalogPath = path.join(publicDir, 'logos.json')

const days = boundedInteger('DAYS', 7, 1, 14)
const maxConnections = boundedInteger('MAX_CONNECTIONS', 4, 1, 5)
const startedAt = Date.now()

const channels = readChannelFile(channelsPath)
const channelErrors = assertChannelList(channels)
if (channelErrors.length) {
  console.error('custom/usa.channels.xml is not usable:')
  for (const error of channelErrors) console.error(`  - ${error}`)
  process.exit(1)
}

const aliases = readAliases(aliasesPath)
const aliasErrors = assertAliases(aliases, channels)
if (aliasErrors.length) {
  console.error('custom/usa.aliases.json is not usable:')
  for (const error of aliasErrors.slice(0, 40)) console.error(`  - ${error}`)
  process.exit(1)
}

fs.mkdirSync(path.dirname(tempGuidePath), { recursive: true })
fs.rmSync(tempGuidePath, { force: true })

const npmExecPath = process.env.npm_execpath
const grabCommand = npmExecPath
  ? [process.execPath, npmExecPath, 'run', 'grab', '---']
  : [process.platform === 'win32' ? 'npm.cmd' : 'npm', 'run', 'grab', '---']

const passportChannels = channels.filter(channel => channel.site === 'tvpassport.com')
const fastChannels = channels.filter(channel => channel.site !== 'tvpassport.com')
writeChannelFile(passportChannelsPath, passportChannels)
writeChannelFile(fastChannelsPath, fastChannels)

const grabbed = []
if (fastChannels.length) {
  grabChannels(fastChannelsPath, fastGuidePath, maxConnections)
  grabbed.push(fastGuidePath)
}
if (passportChannels.length) {
  console.log(`grabbing ${passportChannels.length} TVPassport channels one request at a time`)
  grabChannels(passportChannelsPath, passportGuidePath, 1)
  grabbed.push(passportGuidePath)
}

mergeGuideFiles(grabbed, tempGuidePath)

const scraped = validateGuideFile(tempGuidePath, channelsPath, { allowAliasChannels: false })
reportValidation(scraped)
if (!scraped.ok) {
  console.error('validation failed, so the published files were left unchanged')
  process.exit(1)
}

const logoIndex = loadLogoIndex()
if (!logoIndex) {
  console.error('temp/data/logos.json and feeds.json are missing, so channel logos were left as scraped')
  process.exit(1)
}
const logoCatalog = buildLogoCatalog(channels, aliases, logoIndex)
if (!logoCatalog.length) {
  console.error('the logo catalog is empty, so the published files were left unchanged')
  process.exit(1)
}
const logos = applyLogos(fs.readFileSync(tempGuidePath, 'utf8'), channels, logoIndex)
if (logos.filled) {
  fs.writeFileSync(tempGuidePath, logos.xml)
  console.log(`added ${logos.filled} channel logos from the iptv-org database`)
}

const aliasedPath = `${tempGuidePath}.aliased`
const aliased = applyAliasesToFile(tempGuidePath, aliasedPath, aliases)
if (aliased.addedChannels) {
  fs.renameSync(aliasedPath, tempGuidePath)
  console.log(`added ${aliased.addedChannels} playlist alias channels and ${aliased.addedProgrammes} programmes`)
} else {
  fs.rmSync(aliasedPath, { force: true })
}

const result = validateGuideFile(tempGuidePath, channelsPath, { allowAliasChannels: true })
reportValidation(result)
if (!result.ok) {
  console.error('validation failed, so the published files were left unchanged')
  process.exit(1)
}

const xml = fs.readFileSync(tempGuidePath)
const gzip = zlib.gzipSync(xml, { level: 9 })
const logoCount = countIconsInBuffer(xml)
const sites = [...new Set(channels.map(channel => channel.site))].sort()
const status = {
  generatedAt: new Date().toISOString(),
  status: 'ok',
  channelCount: result.channelCount,
  programCount: result.programCount,
  scrapedChannelCount: scraped.channelCount,
  aliasChannelCount: aliased.addedChannels,
  aliasCount: aliases.length,
  logoCount,
  logosFilledFromDatabase: logos.filled,
  logoCatalogCount: logoCatalog.length,
  daysRequested: days,
  maxConnections,
  durationMs: Date.now() - startedAt,
  channelsFile: 'custom/usa.channels.xml',
  aliasesFile: 'custom/usa.aliases.json',
  sites,
  bytes: result.bytes,
  gzipBytes: gzip.length
}

fs.mkdirSync(publicDir, { recursive: true })
writeAtomically(guidePath, xml)
writeAtomically(gzipPath, gzip)
writeAtomically(statusPath, `${JSON.stringify(status, null, 2)}\n`)
writeAtomically(logoCatalogPath, `${JSON.stringify(logoCatalog)}\n`)
fs.rmSync(tempGuidePath, { force: true })

console.log(`published ${path.relative(root, guidePath)}`)
console.log(`published ${path.relative(root, gzipPath)}`)
console.log(`published ${path.relative(root, statusPath)}`)
console.log(`published ${path.relative(root, logoCatalogPath)} (${logoCatalog.length} logos)`)

function grabChannels(channelFile, outputFile, connections) {
  fs.rmSync(outputFile, { force: true })
  const grab = spawnSync(
    grabCommand[0],
    [
      ...grabCommand.slice(1),
      `--channels=${path.relative(root, channelFile).replace(/\\/g, '/')}`,
      `--output=${path.relative(root, outputFile).replace(/\\/g, '/')}`,
      `--days=${days}`,
      `--maxConnections=${connections}`
    ],
    {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
      shell: process.platform === 'win32' && !npmExecPath
    }
  )

  if (grab.status !== 0) {
    console.error('guide generation failed, so the published files were left unchanged')
    process.exit(grab.status || 1)
  }
}

function boundedInteger(name, fallback, min, max) {
  const raw = process.env[name]
  const value = raw === undefined || raw === '' ? fallback : Number(raw)
  if (!Number.isInteger(value) || value < min || value > max) {
    console.error(`${name} must be an integer from ${min} to ${max}`)
    process.exit(1)
  }
  return value
}

function writeAtomically(filepath, contents) {
  const temporary = `${filepath}.partial`
  fs.writeFileSync(temporary, contents)
  fs.renameSync(temporary, filepath)
}
