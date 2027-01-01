import test from 'node:test'
import assert from 'node:assert/strict'
import { shapeLandfills, shapePlume, shapeSource, tidyName, twoAnswers } from '../scripts/shape.mjs'
import { mapLimit } from '../scripts/http.mjs'

const RAW = { plume_id: 'tan20240101t100000p0000-A', scene_timestamp: '2024-01-01T10:00:00Z', published_at: '2024-02-01T00:00:00Z', geometry_json: { coordinates: [-123, 44] }, emission_auto: 500, emission_uncertainty_auto: 50, platform: 'Tanager' }

test('keeps the fields we trust from a plume', () => {
  assert.deepEqual(shapePlume(RAW), { id: RAW.plume_id, date: '2024-01-01', publishedAt: '2024-02-01', lat: 44, lon: -123, kg: 500, sd: 50, platform: 'Tanager' })
})
test('keeps a plume with a withheld amount, but with no number', () => {
  assert.equal(shapePlume({ ...RAW, hide_emission: true }).kg, null)
  assert.equal(shapePlume({ ...RAW, emission_auto: null }).kg, null)
})
test('drops plumes with no place', () => {
  assert.equal(shapePlume({ ...RAW, geometry_json: null }), null)
  assert.equal(shapePlume(null), null)
})
test('drops sources with no place and keeps empty looks', () => {
  assert.equal(shapeSource({}), null)
  assert.deepEqual(shapeSource({ geometry: { coordinates: [-1, 2] }, properties: { null_detect_scene_names: ['a'] } }), { lat: 2, lon: -1, emptyLooks: ['a'] })
})
test('joins landfills to their methane reports and drops ones with none', () => {
  const place = { facility_name: 'BIG DUMP LLC', city: 'TOWN', state: 'OR', latitude: '44', longitude: '-123', parent_company: 'BIG CO (100%)' }
  const reports = [{ facility_id: 1, reporting_year: 2023, ghg_name: 'METHANE', ghg_quantity: '10' }, { facility_id: 1, reporting_year: 2022, ghg_name: 'METHANE', ghg_quantity: '9' }, { facility_id: 1, reporting_year: 2023, ghg_name: 'CARBON DIOXIDE', ghg_quantity: '99' }]
  const shaped = shapeLandfills([{ facility_id: 1, ...place }, { facility_id: 2, ...place }, { facility_id: 1, ...place, latitude: null }], reports)
  assert.equal(shaped.length, 1)
  assert.equal(shaped[0].name, 'Big Dump LLC')
  assert.equal(shaped[0].owner, 'Big Co')
  assert.deepEqual(shaped[0].reports, [{ year: 2022, tonnes: 9 }, { year: 2023, tonnes: 10 }])
})
const SYSTEM = { equation_hh6_result: '2162', equation_hh8_result: '91.6', ch4_gen_input_to_equation_hh6: '3000', annual_qty_recoverd_ch4_eq_hh4: '800' }
test('finds the answer a dump chose and the one it did not', () => {
  assert.deepEqual(twoAnswers([SYSTEM], 91.6), { chosen: 91.6, other: 2162 })
  assert.deepEqual(twoAnswers([SYSTEM], 2162), { chosen: 2162, other: 91.6 })
})
test('says nothing about a choice when the rule left none, or it is unclear', () => {
  assert.equal(twoAnswers([{ ...SYSTEM, ch4_gen_input_to_equation_hh6: '800' }], 91.6), null)
  assert.equal(twoAnswers([SYSTEM], 500), null)
  assert.equal(twoAnswers([SYSTEM, SYSTEM], 91.6), null)
  assert.equal(twoAnswers([], 91.6), null)
})
test('tidies shouting names', () => assert.equal(tidyName('CITY OF ST. PAUL/EAST LANDFILL'), 'City of St. Paul/East Landfill'))
test('spells out names EPA cut short', () => {
  assert.equal(tidyName('ARDEN LDFL'), 'Arden Landfill')
  assert.equal(tidyName('BROWN STATION ROA'), 'Brown Station Road')
  assert.equal(tidyName('SENECA LANDFILL, INCORPORATED'), 'Seneca Landfill')
})
test('mapLimit keeps the order of results', async () => {
  assert.deepEqual(await mapLimit([1, 2, 3], 2, async (n) => n * 2), [2, 4, 6])
})
