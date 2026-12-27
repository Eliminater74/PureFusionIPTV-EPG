import assert from 'node:assert/strict'
import { createLineupIndex, matchPlaylistChannel, namesAgree, isUsaXmltvId } from './match-channels.mjs'

const lineup = [
  { xmltv_id: 'EntertainmentTonight.us@SD', name: 'ET', site: 'tvtv.us' },
  { xmltv_id: 'IONTV.us@East', name: 'ION', site: 'tvpassport.com' },
  { xmltv_id: 'ESTV.us@SD', name: 'ES.TV HD', site: 'tvtv.us' },
  { xmltv_id: 'History.us@East', name: 'History', site: 'tvguide.com' },
  { xmltv_id: 'History.us@West', name: 'History West', site: 'tvtv.us' },
  { xmltv_id: 'DisneyJunior.us@East', name: 'Disney Junior USA HD - East', site: 'tvpassport.com' },
  { xmltv_id: 'DisneyChannel.us@East', name: 'Disney - Eastern Feed', site: 'tvpassport.com' },
  { xmltv_id: 'MSNBC.us@SD', name: 'MS NOW HD', site: 'tvpassport.com' },
  { xmltv_id: 'AE.us@East', name: 'A&E', site: 'tvguide.com' },
  { xmltv_id: 'ZeeTVUSA.us@SD', name: 'Zee TV USA', site: 'tvtv.us' },
  { xmltv_id: 'KABCTV71.us@HD', name: 'ABC (KABC) Los Angeles, CA HD', site: 'tvpassport.com' },
  { xmltv_id: 'NickJr.us@East', name: 'Nick Jr. - East', site: 'tvpassport.com' }
]

const index = createLineupIndex(lineup)

assert.equal(isUsaXmltvId('History.us@East'), true)
assert.equal(isUsaXmltvId('BBCEarth.uk@US'), true)
assert.equal(isUsaXmltvId('BBCEarth.uk@HD'), false)

assert.equal(namesAgree('History Channel', 'History'), true)
assert.equal(namesAgree('21 Jump Street', 'ET'), false)
assert.equal(namesAgree('WWE NETWORK', 'ET'), false)
assert.equal(namesAgree('Al Jazeera News', 'Zee TV USA'), false)

assert.equal(matchPlaylistChannel({ epgId: 'History.us', name: 'HISTORY' }, index).channel.xmltv_id, 'History.us@East')
assert.equal(matchPlaylistChannel({ epgId: 'disney.us', name: 'DISNEY JR' }, index).channel.xmltv_id, 'DisneyJunior.us@East')
assert.equal(matchPlaylistChannel({ epgId: 'disney.us', name: 'DISNEY CHANNEL' }, index).channel.xmltv_id, 'DisneyChannel.us@East')
assert.equal(matchPlaylistChannel({ epgId: 'msnow.us', name: 'MS NOW' }, index).channel.xmltv_id, 'MSNBC.us@SD')
assert.equal(matchPlaylistChannel({ epgId: '21jumpstreet.us', name: '21 JUMP STREET' }, index), null)
assert.equal(matchPlaylistChannel({ epgId: 'a&enetwork.us', name: 'WWE NETWORK' }, index), null)
assert.equal(matchPlaylistChannel({ epgId: 'aljazeeraenglish.us', name: 'JAZEERA ENGLISH' }, index), null)
assert.equal(matchPlaylistChannel({ epgId: 'KABC.us', name: 'ABC 7 Los Angeles' }, index).how, 'callsign')
assert.equal(matchPlaylistChannel({ epgId: 'disneychannel.us', name: 'KIDS DISNEY CHANNEL' }, index).channel.xmltv_id, 'DisneyChannel.us@East')
assert.equal(matchPlaylistChannel({ epgId: '90skids.pluto', name: 'PLUTO US 90 S KIDS' }, index), null)
assert.equal(matchPlaylistChannel({ epgId: 'doctorwhoclassic.pluto', name: 'PLUTO US DOCTOR WHO CLASSIC' }, index), null)
assert.equal(matchPlaylistChannel({ epgId: 'nickjr.us', name: 'NICK JUNIOR' }, index).channel.xmltv_id, 'NickJr.us@East')

console.log('match-channels tests passed')
