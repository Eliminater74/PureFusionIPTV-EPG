import { XmlDocument } from 'libxml2-wasm'

export const MIN_GUIDE_BYTES = 8192
export const MIN_CHANNEL_RATIO = 0.8
export const MIN_PROGRAMME_CHANNEL_RATIO = 0.7

export function validateGuideXml(xml, options = {}) {
  const minBytes = options.minBytes ?? MIN_GUIDE_BYTES
  const minChannelRatio = options.minChannelRatio ?? MIN_CHANNEL_RATIO
  const minProgrammeChannelRatio = options.minProgrammeChannelRatio ?? MIN_PROGRAMME_CHANNEL_RATIO
  const expectedChannels = options.expectedChannels
  const expectedChannelIds = options.expectedChannelIds
  const errors = []
  const bytes = Buffer.byteLength(xml)
  let channelCount = 0
  let programCount = 0

  if (!xml.trim()) errors.push('guide is empty')
  if (bytes < minBytes) errors.push(`guide is ${bytes} bytes, below the ${minBytes} byte minimum`)

  let document
  try {
    document = XmlDocument.fromString(xml)
    const rootName = document.root?.name
    if (rootName !== 'tv') errors.push(`root element is <${rootName || 'missing'}>, expected <tv>`)
    channelCount = countTags(xml, 'channel')
    programCount = countTags(xml, 'programme')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    errors.push(`XML is not well-formed: ${message}`)
  } finally {
    document?.dispose?.()
  }

  if (channelCount < 1) errors.push('guide has no <channel> elements')
  if (programCount < 1) errors.push('guide has no <programme> elements')

  if (typeof expectedChannels === 'number' && expectedChannels > 0) {
    if (channelCount > expectedChannels && !options.allowAliasChannels) {
      errors.push(`guide has ${channelCount} channels, more than the ${expectedChannels} requested`)
    }

    const minimumChannels = Math.max(1, Math.ceil(expectedChannels * minChannelRatio))
    if (channelCount > 0 && channelCount < minimumChannels) {
      errors.push(
        `guide has ${channelCount} channels, fewer than the sane minimum of ${minimumChannels}`
      )
    }
  }

  if (channelCount > 0 && programCount > 0 && programCount < channelCount) {
    errors.push(`guide has ${programCount} programmes for ${channelCount} channels`)
  }

  if (Array.isArray(expectedChannelIds) && expectedChannelIds.length) {
    const channelsWithProgrammes = countChannelsWithProgrammes(xml, expectedChannelIds)
    const minimum = Math.max(1, Math.ceil(expectedChannelIds.length * minProgrammeChannelRatio))
    if (channelsWithProgrammes < minimum) {
      errors.push(
        `guide has listings for ${channelsWithProgrammes} of ${expectedChannelIds.length} requested channels, below the minimum of ${minimum}`
      )
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    bytes,
    channelCount,
    programCount
  }
}

export function validateGuideBuffer(buffer, options = {}) {
  try {
    return validateGuideXml(buffer.toString('utf8'), options)
  } catch (error) {
    if (!(error instanceof Error) || !/Invalid string length|Cannot create a string longer/i.test(error.message)) {
      throw error
    }
  }

  const minBytes = options.minBytes ?? MIN_GUIDE_BYTES
  const minChannelRatio = options.minChannelRatio ?? MIN_CHANNEL_RATIO
  const minProgrammeChannelRatio = options.minProgrammeChannelRatio ?? MIN_PROGRAMME_CHANNEL_RATIO
  const expectedChannels = options.expectedChannels
  const expectedChannelIds = options.expectedChannelIds
  const errors = []
  const bytes = buffer.length
  const channelCount = countTagsInBuffer(buffer, 'channel')
  const programCount = countTagsInBuffer(buffer, 'programme')

  if (!bytes) errors.push('guide is empty')
  if (bytes < minBytes) errors.push(`guide is ${bytes} bytes, below the ${minBytes} byte minimum`)
  if (buffer.indexOf('<tv') < 0 || buffer.lastIndexOf('</tv>') < 0) {
    errors.push('root element is missing, expected <tv>')
  }
  if (channelCount < 1) errors.push('guide has no <channel> elements')
  if (programCount < 1) errors.push('guide has no <programme> elements')

  if (typeof expectedChannels === 'number' && expectedChannels > 0) {
    if (channelCount > expectedChannels && !options.allowAliasChannels) {
      errors.push(`guide has ${channelCount} channels, more than the ${expectedChannels} requested`)
    }

    const minimumChannels = Math.max(1, Math.ceil(expectedChannels * minChannelRatio))
    if (channelCount > 0 && channelCount < minimumChannels) {
      errors.push(
        `guide has ${channelCount} channels, fewer than the sane minimum of ${minimumChannels}`
      )
    }
  }

  if (channelCount > 0 && programCount > 0 && programCount < channelCount) {
    errors.push(`guide has ${programCount} programmes for ${channelCount} channels`)
  }

  if (Array.isArray(expectedChannelIds) && expectedChannelIds.length) {
    const channelsWithProgrammes = countChannelsWithProgrammesInBuffer(buffer, expectedChannelIds)
    const minimum = Math.max(1, Math.ceil(expectedChannelIds.length * minProgrammeChannelRatio))
    if (channelsWithProgrammes < minimum) {
      errors.push(
        `guide has listings for ${channelsWithProgrammes} of ${expectedChannelIds.length} requested channels, below the minimum of ${minimum}`
      )
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    bytes,
    channelCount,
    programCount
  }
}

function countTags(xml, name) {
  const pattern = new RegExp(`<${name}(?:\\s|>)`, 'g')
  return xml.match(pattern)?.length ?? 0
}

function countChannelsWithProgrammes(xml, expectedChannelIds) {
  const wanted = new Set(expectedChannelIds)
  const found = new Set()
  for (const match of xml.matchAll(/<programme\b[^>]*\bchannel="([^"]+)"/g)) {
    if (wanted.has(match[1])) found.add(match[1])
  }
  return found.size
}

function countTagsInBuffer(buffer, name) {
  const open = Buffer.from(`<${name}`)
  let count = 0
  let pos = 0
  while (pos < buffer.length) {
    const found = buffer.indexOf(open, pos)
    if (found < 0) break
    const next = buffer[found + open.length]
    if (next === 0x20 || next === 0x3e) count += 1
    pos = found + open.length
  }
  return count
}

function countChannelsWithProgrammesInBuffer(buffer, expectedChannelIds) {
  const wanted = new Set(expectedChannelIds)
  const found = new Set()
  const needle = Buffer.from('channel="')
  let pos = 0
  while (pos < buffer.length) {
    const start = buffer.indexOf(needle, pos)
    if (start < 0) break
    const valueStart = start + needle.length
    const valueEnd = buffer.indexOf(0x22, valueStart)
    if (valueEnd < 0) break
    const id = buffer.subarray(valueStart, valueEnd).toString('utf8')
    if (wanted.has(id)) found.add(id)
    pos = valueEnd + 1
  }
  return found.size
}
