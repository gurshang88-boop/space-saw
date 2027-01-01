import test from 'node:test'
import assert from 'node:assert/strict'
import { recordFor, SAME_NAME_KM, SAME_PLACE_KM, wordsOf } from '../finder/records.mjs'

const HOME = { lat: 44.7, lon: -123.23 }
const landfill = (over = {}) => ({ name: 'Coffin Butte Landfill', registryId: '110', ...HOME, ...over })
const record = (over = {}) => ({ id: 'a', name: 'COFFIN BUTTE LANDFILL', registryId: null, isLandfill: true, checks: 1, ...HOME, ...over })
/** One degree north is about 111 km. */
const north = (km) => ({ lat: HOME.lat + km / 111.195, lon: HOME.lon })

test('keeps only the words that tell one landfill from another', () => {
  assert.deepEqual(wordsOf('Coffin Butte Sanitary Landfill, Inc.'), ['coffin', 'butte'])
  assert.deepEqual(wordsOf('CITY OF ST. PAUL/EAST LANDFILL'), ['paul'])
  assert.deepEqual(wordsOf('Ada County Landfill No 2'), ['ada'])
  assert.deepEqual(wordsOf('County Landfill'), [])
})
test('no records at all means no match', () => assert.equal(recordFor(landfill(), []), null))

test('the same EPA number wins over a closer record with the same name', () => {
  const records = [record({ id: 'near' }), record({ id: 'numbered', registryId: '110', name: 'VALLEY CO', ...north(9) })]
  const found = recordFor(landfill(), records)
  assert.equal(found.id, 'numbered')
  assert.equal(found.matchedBy, 'number')
})
test('two records with the same number: the landfill first, then the one checked most', () => {
  const records = [
    record({ id: 'office', registryId: '110', isLandfill: false, checks: 90 }),
    record({ id: 'few', registryId: '110', checks: 2 }),
    record({ id: 'many', registryId: '110', checks: 5 }),
  ]
  assert.equal(recordFor(landfill(), records).id, 'many')
})
test('the same number is not enough when it is a different kind of place with a different name', () => {
  const quarry = record({ registryId: '110', isLandfill: false, name: 'KNIFE RIVER QUARRY' })
  assert.equal(recordFor(landfill(), [quarry]), null)
  assert.equal(recordFor(landfill(), [{ ...quarry, name: 'BUTTE HAULING' }]).matchedBy, 'number')
})
test('two missing numbers do not count as the same number', () => {
  const found = recordFor(landfill({ registryId: null }), [record({ registryId: null, name: 'SOMEWHERE ELSE', ...north(5) })])
  assert.equal(found, null)
})
test('never uses the record of a plant that burns landfill gas for power', () => {
  const plants = ['COFFIN BUTTE ENERGY', 'COFFIN BUTTE LFG', 'COFFIN BUTTE GAS PLANT', 'Coffin Butte Power Station'].map((name) => record({ name, registryId: '110' }))
  assert.equal(recordFor(landfill(), plants), null)
})

test('matches by name to the closest one, and says how far it is', () => {
  const found = recordFor(landfill(), [record({ id: 'far', ...north(8) }), record({ id: 'close', ...north(3) })])
  assert.deepEqual([found.id, found.matchedBy, Math.round(found.km)], ['close', 'name', 3])
})
test('the same name too far away is another landfill', () => {
  assert.equal(recordFor(landfill(), [record(north(SAME_NAME_KM + 0.2))]), null)
  assert.equal(recordFor(landfill(), [record(north(SAME_NAME_KM - 0.2))]).matchedBy, 'name')
})

test('a landfill in the same place under another name counts, if it is the only one', () => {
  const owner = record({ id: 'owner', name: 'VALLEY LANDFILLS', ...north(0.3) })
  assert.equal(recordFor(landfill(), [owner]).matchedBy, 'place')
  assert.equal(recordFor(landfill(), [owner, record({ id: 'other', name: 'HILLSIDE', ...north(1) })]), null)
  assert.equal(recordFor(landfill(), [{ ...owner, isLandfill: false }]), null)
  assert.equal(recordFor(landfill(), [{ ...owner, ...north(SAME_PLACE_KM + 0.2) }]), null)
})
test('leaves the list it was given alone', () => {
  const records = Object.freeze([record({ id: 'far', ...north(8) }), record({ id: 'close', ...north(3) })].map(Object.freeze))
  recordFor(landfill(), records)
  assert.deepEqual(records.map((r) => [r.id, 'matchedBy' in r]), [['far', false], ['close', false]])
})
