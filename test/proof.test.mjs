import test from 'node:test'
import assert from 'node:assert/strict'
import { knownBefore, laterCheck, listOn, rankOn } from '../finder/proof.mjs'

/** 876 tonnes a year is 100 kilograms an hour. The two sites are far apart. */
const PLACES = { 1: { lat: 44.7, lon: -123.23 }, 2: { lat: 33, lon: -84 } }
const TEN_TIMES_MORE = [{ year: 2022, tonnes: 876 }, { year: 2023, tonnes: 8760 }]
const STEADY = [{ year: 2022, tonnes: 876 }, { year: 2023, tonnes: 876 }]
const landfill = (id, reports = STEADY) => ({ id, name: `Site ${id}`, state: 'OR', ...PLACES[id], reports })
const plume = (site, date, kg, publishedAt = date) => ({ id: `tan${date.replaceAll('-', '')}t100000p000${site}-A`, date, publishedAt, ...PLACES[site], kg, sd: 0 })
const days = (site, month, kg, dates = [1, 2, 3, 4]) => dates.map((d) => plume(site, `${month}-0${d}`, kg))
const dataOf = (landfills, plumes) => ({ landfills, plumes, sources: [] })

test('knows only what was both measured and published before that day', () => {
  const plumes = [plume(1, '2024-01-01', 5, '2024-02-01'), plume(1, '2024-01-02', 5, '2024-02-02'), plume(1, '2024-01-03', 5, null)]
  const data = Object.freeze(dataOf([landfill(1)], Object.freeze(plumes)))
  assert.deepEqual(knownBefore(data, '2024-02-02').plumes.map((p) => p.date), ['2024-01-01'])
  assert.equal(data.plumes.length, 3)
})
test('judges by the 2022 report until the 2023 ones came out', () => {
  const data = dataOf([landfill(1, TEN_TIMES_MORE)], days(1, '2024-01', 1000))
  assert.deepEqual(rankOn(data, 1, '2024-10-31'), { day: '2024-10-31', judged: 1, rank: 1, times: 10, flagged: true })
  assert.deepEqual(rankOn(data, 1, '2024-11-01'), { day: '2024-11-01', judged: 1, rank: 1, times: 1, flagged: false })
})
test('puts the biggest gap first and leaves out landfills measured on too few days', () => {
  const plumes = [...days(1, '2024-01', 300), ...days(2, '2024-01', 900)]
  const both = [landfill(1), landfill(2)]
  assert.deepEqual(listOn(dataOf(both, plumes), '2024-06-01').map((g) => [g.id, g.times]), [[2, 9], [1, 3]])
  assert.deepEqual(listOn(dataOf(both, plumes.slice(1)), '2024-06-01').map((g) => g.id), [2])
})
test('the list grows as days go by, and a landfill can move down it', () => {
  const data = dataOf([landfill(1), landfill(2)], [...days(1, '2024-01', 600), ...days(2, '2024-03', 900)])
  assert.deepEqual(['2024-01-04', '2024-02-01', '2024-04-01'].map((day) => rankOn(data, 1, day).rank), [null, 1, 2])
})
test('a landfill nobody has heard of has no rank and no flag', () => {
  assert.deepEqual(rankOn(dataOf([], []), 99, '2024-06-01'), { day: '2024-06-01', judged: 0, rank: null, times: null, flagged: false })
})
test('the later check only uses readings from the split day on', () => {
  const data = dataOf([landfill(1)], [...days(1, '2024-01', 1000), ...days(1, '2025-07', 200, [1, 2])])
  assert.deepEqual(laterCheck(data, '2025-07-01'), [{ id: 1, name: 'Site 1', state: 'OR', before: 10, after: 2, daysAfter: 2 }])
})
test('the later check skips landfills never measured again, and ones that were not flagged', () => {
  const data = dataOf([landfill(1), landfill(2)], [...days(1, '2024-01', 1000), ...days(2, '2024-01', 200), ...days(2, '2025-07', 5000)])
  assert.deepEqual(laterCheck(data, '2025-07-01'), [])
})
test('a landfill found clean later on shows zero, not a missing row', () => {
  const data = { ...dataOf([landfill(1)], days(1, '2024-01', 1000)), sources: [{ ...PLACES[1], emptyLooks: ['tan20250702t100000p0001'] }] }
  const [row] = laterCheck(data, '2025-07-01')
  assert.deepEqual([row.after, row.daysAfter], [0, 1])
})
