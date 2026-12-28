export function mergeGuideXml(parts) {
  const channels = []
  const programmes = []

  for (const xml of parts) {
    if (!xml || !xml.trim()) continue
    channels.push(...(xml.match(/<channel\b[\s\S]*?<\/channel>/g) || []))
    programmes.push(...(xml.match(/<programme\b[\s\S]*?<\/programme>/g) || []))
  }

  if (!channels.length) {
    throw new Error('merged guide has no channels')
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<tv>',
    ...channels,
    ...programmes,
    '</tv>',
    ''
  ].join('\n')
}
