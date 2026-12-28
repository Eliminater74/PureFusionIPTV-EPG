import { canonicalName, compact, feedScore, namesAgree } from './match-channels.mjs'

const DEAD_SITES = new Set(['tvtv.us', 'distro.tv'])

export function isDeadSite(site) {
  return DEAD_SITES.has(site)
}

export function stationIdentity(value) {
  const text = String(value || '').toUpperCase()
  const match = text.match(/\(([KW][A-Z]{2,3})(?:-(?:TV|DT|LD|CD|LP|CA))?(\d{1,2})?\)/)
    || text.match(/\b([KW][A-Z]{2,3})(?:-(?:TV|DT|LD|CD|LP|CA)\d*|\d{1,2})\b/)
  if (!match) return null
  const digits = match[2] || text.match(new RegExp(`\\b${match[1]}(?:-(?:TV|DT|LD|CD|LP|CA))?(\\d{1,2})\\b`))?.[1] || ''
  return {
    callsign: match[1],
    subchannel: digits ? String(Number(digits)) : ''
  }
}

export function wantsWestFeed(channel) {
  return /\b(west|pacific)\b/i.test(`${channel.xmltv_id || ''} ${channel.name || ''}`)
}

export function wantsEastFeed(channel) {
  return /\b(east|eastern)\b/i.test(`${channel.xmltv_id || ''} ${channel.name || ''}`)
}

export function createReplacementIndex(candidates) {
  const usable = candidates.filter(candidate => candidate?.site_id && candidate?.name && !isDeadSite(candidate.site))
  const byName = new Map()
  const byStation = new Map()
  const byCanonical = new Map()

  for (const candidate of usable) {
    add(byName, stripQuality(compact(candidate.name)), candidate)
    const station = stationIdentity(candidate.name) || stationIdentity(candidate.site_id.replace(/-/g, ' '))
    if (station) add(byStation, `${station.callsign}:${station.subchannel}`, candidate)
    const canonical = canonicalName(candidate.name)
    if (canonical) add(byCanonical, canonical, candidate)
  }

  return { usable, byName, byStation, byCanonical }
}

export function findReplacement(channel, candidates) {
  const index = candidates?.usable ? candidates : createReplacementIndex(candidates || [])
  const usable = index.usable
  if (!usable.length) return null

  const exactName = index.byName.get(stripQuality(compact(channel.name))) || []
  if (exactName.length) return pickCandidate(exactName, channel)

  const station = stationIdentity(channel.name) || stationIdentity(channel.xmltv_id)
  if (station) {
    const stationHits = index.byStation.get(`${station.callsign}:${station.subchannel}`) || []
    const agreed = stationHits.filter(candidate => stationNamesAgree(channel.name, candidate.name))
    if (agreed.length) return pickCandidate(agreed, channel)
    if (stationHits.length === 1 && (!networkName(channel.name) || !networkName(stationHits[0].name))) {
      return stationHits[0]
    }
    return null
  }

  const named = (index.byCanonical.get(canonicalName(channel.name)) || []).filter(candidate => nationalNamesAgree(channel, candidate))
  if (!named.length) return null
  const directed = named.filter(candidate => feedAgrees(channel, candidate))
  if ((wantsWestFeed(channel) || wantsEastFeed(channel)) && !directed.length) return null
  return pickCandidate(directed.length ? directed : named, channel)
}

export function recoverPassportIds(passportChannels, knownChannels) {
  const index = createReplacementIndex(passportChannels)
  const assigned = new Map()

  for (const known of knownChannels) {
    const hit = findReplacement(known, index)
    if (!hit) continue
    const current = assigned.get(hit.site_id)
    if (!current || feedScore(known, wantsWestFeed(known)) >= feedScore(current, wantsWestFeed(current))) {
      assigned.set(hit.site_id, known)
    }
  }

  return passportChannels.map(passport => {
    if (passport.xmltv_id) return passport
    const known = assigned.get(passport.site_id)
    return known ? { ...passport, xmltv_id: known.xmltv_id } : passport
  })
}

function add(map, key, value) {
  if (!key) return
  if (!map.has(key)) map.set(key, [])
  map.get(key).push(value)
}

function sameStationName(left, right) {
  return stripQuality(compact(left)) === stripQuality(compact(right))
}

function stripQuality(value) {
  return String(value || '').replace(/(fhd|uhd|hd|sd|4k)$/g, '')
}

function pickCandidate(candidates, channel) {
  const west = wantsWestFeed(channel)
  return [...candidates].sort((left, right) => {
    const hd = Number(/HD/i.test(right.name)) - Number(/HD/i.test(left.name))
    if (hd) return hd
    return feedScore(right, west) - feedScore(left, west) || left.site_id.localeCompare(right.site_id)
  })[0]
}

function stationNamesAgree(left, right) {
  if (compact(left) === compact(right)) return true
  const leftNetwork = networkName(left)
  const rightNetwork = networkName(right)
  if (!leftNetwork || !rightNetwork) return false
  if (leftNetwork === rightNetwork) return true
  const shorter = leftNetwork.length <= rightNetwork.length ? leftNetwork : rightNetwork
  const longer = leftNetwork.length <= rightNetwork.length ? rightNetwork : leftNetwork
  return shorter.length >= 4 && longer.includes(shorter)
}

function networkName(value) {
  const text = String(value || '')
  const beforeStation = text.split(/\(|\b[KW][A-Z]{2,3}(?:-(?:TV|DT|LD|CD|LP|CA))?\d*\b/i)[0]
  return canonicalName(beforeStation).replace(/tv$/g, '')
}

function nationalNamesAgree(channel, candidate) {
  if (namesAgree(channel.name, candidate.name)) return true
  const left = canonicalName(channel.name)
  const right = canonicalName(candidate.name)
  return Boolean(left && right && left === right)
}

function feedAgrees(channel, candidate) {
  const candidateWest = /\b(west|pacific)\b/i.test(candidate.name)
  const candidateEast = /\b(east|eastern)\b/i.test(candidate.name)
  if (wantsWestFeed(channel)) return candidateWest || !candidateEast
  if (wantsEastFeed(channel)) return candidateEast || !candidateWest
  return !candidateWest
}
