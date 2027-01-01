import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FEWEST_DAYS, leakSpot, startsByDay, testOnNext } from '../finder/leaks.mjs'

const METRE = 1 / 111_195
/** A day whose gas started this many metres east and north of 0, 0. */
const day = (date, ...spots) => ({ date, starts: spots.map(([east, north]) => ({ lon: east * METRE, lat: north * METRE, kg: 100 })) })

test('the pin lands where most days agree, not in the middle of everything', () => {
  const spot = leakSpot([day('a', [0, 0]), day('b', [20, 10]), day('c', [10, -20]), day('d', [900, 900])])
  assert.equal(spot.days, 3)
  assert.equal(spot.of, 4)
  assert.ok(Math.hypot(spot.lon / METRE - 10, spot.lat / METRE + 3.3) < 5)
})

test('two plumes on one day only count as one day', () => {
  const spot = leakSpot([day('a', [0, 0], [10, 0], [0, 10]), day('b', [500, 0]), day('c', [510, 0]), day('d', [505, 5])])
  assert.equal(spot.days, 3)
  assert.ok(spot.lon / METRE > 400)
})

test('too few days means no pin', () => {
  assert.equal(leakSpot(Array.from({ length: FEWEST_DAYS - 1 }, (_, i) => day(String(i), [0, 0]))), null)
})

test('days that never agree mean no pin', () => {
  assert.equal(leakSpot([day('a', [0, 0]), day('b', [1000, 0]), day('c', [0, 1000]), day('d', [1000, 1000])]), null)
})

test('finds where each day started, and skips days with no picture', () => {
  const landfill = { id: 7, days: [{ date: '2025-01-01', by: 'plane' }, { date: '2025-01-02', by: null }, { date: '2025-01-03', by: 'plane' }] }
  const plumes = new Map([['p', { lon: 1, lat: 2, kg: 5 }], ['q', { lon: 3, lat: 4, kg: null }]])
  assert.deepEqual(startsByDay(landfill, { '7/2025-01-01': { ids: ['p', 'q', 'gone'] } }, plumes), [{ date: '2025-01-01', starts: [{ lon: 1, lat: 2, kg: 5 }, { lon: 3, lat: 4, kg: null }] }])
})

test('a spot most days miss is not worth a pin', () => {
  const agree = ['a', 'b', 'c'].map((name) => day(name, [0, 0]))
  const others = Array.from({ length: 7 }, (_, i) => day(`o${i}`, [1000 * (i + 1), 0]))
  assert.equal(leakSpot([...agree, ...others]), null)
})

test('the test on the next day only uses days before it', () => {
  const results = testOnNext([day('a', [0, 0]), day('b', [0, 10]), day('c', [10, 0]), day('d', [5, 5]), day('e', [900, 0])], { lon: 900 * METRE, lat: 0 })
  assert.deepEqual(results.map(({ date, isHit, isOtherHit }) => [date, isHit, isOtherHit]), [['d', true, false], ['e', false, true]])
})
