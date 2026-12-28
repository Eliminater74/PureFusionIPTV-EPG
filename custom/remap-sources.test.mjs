import assert from 'node:assert/strict'
import { findReplacement, recoverPassportIds, stationIdentity } from './remap-sources.mjs'

const passport = [
  { site: 'tvpassport.com', site_id: 'adult-swim--east-hd/7336', name: 'Adult Swim - East HD', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'adult-swim--east/607', name: 'Adult Swim - East', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'adult-swim--west-hd/16799', name: 'Adult Swim - West HD', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'ae-us-hd--pacific-feed/13493', name: 'A&E US HD - Pacific Feed', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'ae-us-hd--eastern-feed/17034', name: 'A&E US HD - Eastern Feed', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'kmtp-san-francisco-ca/7844', name: '(KMTP) San Francisco, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'ntd-tv-kmtp-dt5-san-francisco-ca/16398', name: 'NTD TV (KMTP-DT5) San Francisco, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'moviesphere-gold-kkpm-cd4/1', name: 'MovieSphere Gold (KKPM-CD4) Sacramento, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'daystar-kkpm-cd3/2', name: 'Daystar (KKPM-CD3) Clovis, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: '3abn-latino-klfb-ld2/3', name: '3ABN Latino (KLFB-LD2) Salinas, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'sonlife-kqmm/4', name: 'SonLife (KQMM-CD) Santa Maria, CA', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'antenna-kdaf2-dallas-tx/10563', name: 'Antenna (KDAF2) Dallas, TX', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'aspire-tv-hd/10761', name: 'ASPiRE TV HD', xmltv_id: '' },
  { site: 'tvpassport.com', site_id: 'aspire-tv/10760', name: 'ASPiRE TV', xmltv_id: '' }
]

assert.deepEqual(stationIdentity('3ABN Latino (KLFB-LD2) Salinas, CA'), { callsign: 'KLFB', subchannel: '2' })
assert.deepEqual(stationIdentity('Antenna TV (KDAF-DT2) Dallas, TX'), { callsign: 'KDAF', subchannel: '2' })
assert.deepEqual(stationIdentity('Antenna (KDAF2) Dallas, TX'), { callsign: 'KDAF', subchannel: '2' })
assert.equal(stationIdentity('A&E West'), null)
assert.equal(stationIdentity('[adult swim]East'), null)

assert.equal(findReplacement({ xmltv_id: 'AdultSwim.us@East', name: '[adult swim]East' }, passport).site_id, 'adult-swim--east-hd/7336')
assert.equal(findReplacement({ xmltv_id: 'AE.us@West', name: 'A&E West' }, passport).site_id, 'ae-us-hd--pacific-feed/13493')
assert.equal(findReplacement({ xmltv_id: 'KMTPTV501.us@HD', name: '(KMTP) San Francisco, CA' }, passport).site_id, 'kmtp-san-francisco-ca/7844')
assert.equal(findReplacement({ xmltv_id: 'KKPMCD284.us@SD', name: '(KKPM-CD4) Sacramento, CA' }, passport).site_id, 'moviesphere-gold-kkpm-cd4/1')
assert.equal(findReplacement({ xmltv_id: 'KLFBLD222.us@SD', name: '3ABN Latino (KLFB-LD2) Salinas, CA' }, passport).site_id, '3abn-latino-klfb-ld2/3')
assert.equal(findReplacement({ xmltv_id: 'KQMMCD291.us@SD', name: '3ABN Latino (KQMM-CD) Santa Maria, CA' }, passport), null)
assert.equal(findReplacement({ xmltv_id: 'KDAF332.us@SD', name: 'Antenna TV (KDAF-DT2) Dallas, TX' }, passport).site_id, 'antenna-kdaf2-dallas-tx/10563')
assert.equal(findReplacement({ xmltv_id: 'Aspire.us@SD', name: 'Aspire TV' }, passport).site_id, 'aspire-tv-hd/10761')
assert.equal(findReplacement({ xmltv_id: 'AE.us@West', name: 'A&E West' }, passport.filter(channel => /Adult Swim/.test(channel.name))), null)

const recovered = recoverPassportIds(passport, [
  { xmltv_id: 'AdultSwim.us@East', name: '[adult swim]East', site: 'tvtv.us' },
  { xmltv_id: 'AdultSwim.us@West', name: '[adult swim]West', site: 'tvtv.us' }
])
assert.equal(recovered.find(channel => channel.site_id === 'adult-swim--east-hd/7336').xmltv_id, 'AdultSwim.us@East')
assert.equal(recovered.find(channel => channel.site_id === 'adult-swim--west-hd/16799').xmltv_id, 'AdultSwim.us@West')

console.log('remap source tests passed')
