const NAME_SYNONYMS = new Map([
  ['disneyjr', 'disneyjunior'],
  ['disneyjunior', 'disneyjunior'],
  ['ae', 'aande'],
  ['aetv', 'aande'],
  ['aande', 'aande'],
  ['aenetwork', 'aande'],
  ['msnow', 'msnow'],
  ['msnbc', 'msnow'],
  ['gsn', 'gameshownetwork'],
  ['gameshownetwork', 'gameshownetwork'],
  ['eentertainment', 'e'],
  ['eentertainmenttelevision', 'e'],
  ['byutv', 'byutv'],
  ['byuminustv', 'byutv'],
  ['lafftv', 'laff'],
  ['laff', 'laff'],
  ['heroesandicons', 'heroesandicons'],
  ['heroesicons', 'heroesandicons'],
  ['hi', 'heroesandicons'],
  ['cartoonnetworkwest', 'cartoonnetwork'],
  ['nickjr', 'nickjr'],
  ['nickjunior', 'nickjr'],
  ['tvland', 'tvland'],
  ['historychannel', 'history'],
  ['history', 'history']
])

const ID_SYNONYMS = new Map([
  ['eentertainmenttelevision.us', 'e.us'],
  ['gsn.us', 'gameshownetwork.us'],
  ['msnow.us', 'msnbc.us'],
  ['msnbc.us', 'msnbc.us'],
  ['heroesandicons.us', 'heroesandiconsnetwork.us'],
  ['byuminustv.us', 'byutv.us'],
  ['lafftv.us', 'laff.us'],
  ['cwwpix.us', 'wpix71.us'],
  ['mywwor.us', 'wor.us'],
  ['disney.us', 'disneyjunior.us'],
  ['disneyjr.us', 'disneyjunior.us']
])

export function compact(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '')
}

export function canonicalName(value) {
  let key = compact(value)
  key = key.replace(/^(plutous|pluto|kids|prime|tv|us|usa)/, '')
  let previous = ''
  while (key && key !== previous) {
    previous = key
    key = key.replace(/(hd|sd|fhd|uhd|4k|east|west|eastern|pacific|feed|usa|us)$/g, '')
  }
  if (NAME_SYNONYMS.has(key)) return NAME_SYNONYMS.get(key)
  if (key.endsWith('channel') && key.length > 10) {
    const shortened = key.slice(0, -7)
    if (NAME_SYNONYMS.has(shortened)) return NAME_SYNONYMS.get(shortened)
    return shortened
  }
  return key
}

export function baseId(id) {
  return String(id || '').split('@')[0]
}

export function feedOf(id) {
  return String(id || '').split('@')[1] || ''
}

export function isUsaXmltvId(xmltvId) {
  const id = String(xmltvId || '')
  if (!id) return false
  const country = baseId(id).split('.').pop()?.toLowerCase()
  if (country === 'us') return true
  return /^(US|USA)$/i.test(feedOf(id))
}

export function wantsWest(row) {
  return /\b(west|pacific)\b/i.test(`${row.epgId || ''} ${row.name || ''} ${row.tvgName || ''} ${row.customName || ''}`)
}

export function feedScore(channel, west = false) {
  const text = `${channel.xmltv_id} ${channel.name}`
  let score = 0
  if (/HD/i.test(text)) score += 4
  if (west) {
    if (/West|Pacific/i.test(text)) score += 6
    if (/East|Eastern/i.test(text)) score -= 2
  } else {
    if (/East|Eastern/i.test(text)) score += 3
    if (/West|Pacific/i.test(text)) score -= 1
  }
  return score
}

export function pickFeed(candidates, west) {
  if (!candidates.length) return null
  return [...candidates].sort((a, b) => feedScore(b, west) - feedScore(a, west))[0]
}

export function namesAgree(left, right) {
  const a = canonicalName(left)
  const b = canonicalName(right)
  if (!a || !b) return false
  return a === b
}

export function createLineupIndex(lineup) {
  const byExact = new Map()
  const byBase = new Map()
  const byName = new Map()
  const byCallsign = new Map()

  for (const channel of lineup) {
    byExact.set(channel.xmltv_id.toLowerCase(), channel)
    const base = baseId(channel.xmltv_id).toLowerCase()
    if (!byBase.has(base)) byBase.set(base, [])
    byBase.get(base).push(channel)

    const name = canonicalName(channel.name)
    if (name) {
      if (!byName.has(name)) byName.set(name, [])
      byName.get(name).push(channel)
    }

    for (const match of String(channel.name).matchAll(/\b([KW][A-Z]{2,3})(?:-|$|\b)/g)) {
      const callsign = match[1].toLowerCase()
      if (!byCallsign.has(callsign)) byCallsign.set(callsign, [])
      byCallsign.get(callsign).push(channel)
    }
  }

  return { byExact, byBase, byName, byCallsign }
}

export function matchPlaylistChannel(row, index) {
  const west = wantsWest(row)
  const epg = String(row.epgId || '').trim()
  const labels = [row.customName, row.tvgName, row.name].filter(Boolean)

  if (epg && epg !== 'dummy.epg' && !/^tvg-id-/i.test(epg)) {
    const exact = index.byExact.get(epg.toLowerCase())
    if (exact) return { channel: exact, how: 'exact' }

    const synonymId = ID_SYNONYMS.get(epg.toLowerCase()) || ID_SYNONYMS.get(baseId(epg).toLowerCase())
    if (synonymId && index.byBase.has(synonymId)) {
      const picked = pickFeed(index.byBase.get(synonymId), west)
      if (!labels.length || labels.some(label => namesAgree(label, picked.name) || namesAgree(label, picked.xmltv_id) || namesAgree(label, synonymId))) {
        return { channel: picked, how: 'id-synonym' }
      }
    }

    const base = index.byBase.get(baseId(epg).toLowerCase())
    if (base) {
      const picked = pickFeed(base, west)
      if (!labels.length || labels.some(label => namesAgree(label, picked.name) || namesAgree(label, picked.xmltv_id))) {
        return { channel: picked, how: 'base' }
      }
    }

    const strippedWest = baseId(epg).toLowerCase().replace(/west(?=\.us$)/, '')
    if (strippedWest !== baseId(epg).toLowerCase() && index.byBase.has(strippedWest)) {
      return { channel: pickFeed(index.byBase.get(strippedWest), true), how: 'base-west' }
    }

    const callsign = baseId(epg).replace(/\.us$/i, '').toLowerCase()
    if (/^[kw][a-z]{2,4}$/.test(callsign) && index.byCallsign.has(callsign)) {
      const hits = index.byCallsign.get(callsign)
      if (hits.length === 1 || labels.some(label => hits.some(channel => namesAgree(label, channel.name)))) {
        return { channel: pickFeed(hits, west), how: 'callsign' }
      }
    }
  }

  for (const label of labels) {
    const key = canonicalName(label)
    if (key && index.byName.has(key)) {
      return { channel: pickFeed(index.byName.get(key), west), how: 'name' }
    }

    const callsign = String(label).toUpperCase().match(/\(([KW][A-Z]{2,4})\)/)
    if (callsign && index.byCallsign.has(callsign[1].toLowerCase())) {
      const hits = index.byCallsign.get(callsign[1].toLowerCase())
      if (hits.length === 1) return { channel: pickFeed(hits, west), how: 'callsign-name' }
    }
  }

  return null
}

export function isLoopOrPlaceholder(row) {
  const text = `${row.groupTitle || ''} ${row.name || ''} ${row.tvgName || ''} ${row.customName || ''}`
  return /ADULT|24\s*\/\s*7|24\s+7|PPV|RADIO|XMAS|CHRISTMAS|FOR ADULTS|INTERNET RADIO/i.test(text)
}
