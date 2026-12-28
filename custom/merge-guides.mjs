export function mergeGuideXml(parts) {
  const chunks = ['<?xml version="1.0" encoding="UTF-8"?>', '<tv>']
  let channelCount = 0

  for (const xml of parts) {
    channelCount += appendTags(xml, 'channel', chunks)
  }

  if (!channelCount) {
    throw new Error('merged guide has no channels')
  }

  for (const xml of parts) {
    appendTags(xml, 'programme', chunks)
  }

  chunks.push('</tv>', '')
  return chunks.join('\n')
}

function appendTags(xml, tag, chunks) {
  if (!xml || !xml.trim()) return 0

  const pattern = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'g')
  let count = 0
  let match = pattern.exec(xml)
  while (match) {
    chunks.push(match[0])
    count++
    match = pattern.exec(xml)
  }
  return count
}
