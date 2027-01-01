import test from 'node:test'
import assert from 'node:assert/strict'
import { dealPuffs, metresFrom, multiply, packPuffs, PARTS, windPush } from '../web/js/gas-math.js'

const METRES_PER_DEGREE = 111195.08
const isClose = (got, want, room = 0.01) => {
  assert.equal(got.length, want.length)
  got.forEach((value, i) => assert.ok(Math.abs(value - want[i]) <= room, `[${got}] should be [${want}]`))
}
const plume = (kg, cells) => ({ kg, step: 30, cells })
const middle = () => 0.5
const countBy = (puffs, name) => Object.fromEntries([...Map.groupBy(puffs, (p) => p.cell[name])].map(([key, all]) => [key, all.length]))

test('gas moves away from where the wind comes from', () => {
  isClose(windPush({ speed: 2, from: 0 }), [0, -52])
  isClose(windPush({ speed: 2, from: 270 }), [52, 0])
  isClose(windPush({ speed: 2, from: 180 }), [0, 52])
})
test('very light and very strong wind stay drawable', () => {
  isClose(windPush({ speed: 0, from: 270 }), [26, 0])
  isClose(windPush({ speed: 50, from: 270 }), [234, 0])
})
test('with no wind on record, falls back to a light one', () => {
  const usual = windPush({ speed: 2, from: 0 })
  ;[null, undefined, {}, { speed: null, from: null }, { speed: 5, from: null }].forEach((wind) => assert.deepEqual(windPush(wind), usual))
})

test('measures metres east and north, with degrees of longitude shrinking away from the equator', () => {
  isClose(metresFrom({ lon: 10, lat: 0 }, [11, 1]), [METRES_PER_DEGREE, METRES_PER_DEGREE])
  isClose(metresFrom({ lon: 10, lat: 60 }, [9, 59]), [-METRES_PER_DEGREE / 2, -METRES_PER_DEGREE])
  isClose(metresFrom({ lon: 10, lat: 60 }, [10, 60]), [0, 0])
})

test('a cell with twice the gas gets twice the puffs', () => {
  const puffs = dealPuffs([plume(100, [[1, 1, 1], [2, 2, 0.5]])], 300, middle)
  assert.deepEqual(countBy(puffs, 'lon'), { 1: 200, 2: 100 })
})
test('puffs are shared between plumes by their weight, not by how many cells they have', () => {
  const puffs = dealPuffs([plume(300, [[1, 1, 1]]), plume(100, [[2, 2, 1], [3, 3, 1], [4, 4, 1], [5, 5, 1]])], 400, middle)
  assert.deepEqual(countBy(puffs, 'lon'), { 1: 300, 2: 25, 3: 25, 4: 25, 5: 25 })
})
test('a plume with no amount still shows a little', () => {
  const puffs = dealPuffs([plume(null, [[1, 1, 1]]), plume(3, [[2, 2, 1]])], 400, middle)
  assert.deepEqual(countBy(puffs, 'lon'), { 1: 100, 2: 300 })
})
test('no gas means no puffs', () => {
  assert.deepEqual(dealPuffs([], 100), [])
  assert.deepEqual(dealPuffs([plume(500, [])], 100), [])
  assert.deepEqual(dealPuffs([plume(500, [[1, 1, 0]])], 100), [])
})
test('every puff gets a cell, even at the very top of the dice', () => {
  const puffs = dealPuffs([plume(1, [[1, 1, 0.1], [2, 2, 0.2], [3, 3, 0.7]])], 50, () => 0.9999999)
  assert.ok(puffs.every((p) => p.cell && p.jitter.every((j) => j <= 0.5)))
})

test('packs puffs as east, north, ground, phase, lane, order and strength', () => {
  const cell = { lon: 10, lat: 1, step: 30, strength: 0.25 }
  const packed = packPuffs([{ cell, jitter: [0.5, -0.5], phase: 0.1, lane: 0.2, order: 0.3 }], { lon: 10, lat: 0 }, () => 77)
  isClose([...packed], [15, METRES_PER_DEGREE - 15, 77, 0.1, 0.2, 0.3, 0.5])
})
test('asks for the height of the ground once per cell, however many puffs are in it', () => {
  const cell = { lon: 0, lat: 0, step: 30, strength: 1 }
  const puff = { cell, jitter: [0, 0], phase: 0, lane: 0, order: 0 }
  let asked = 0
  const packed = packPuffs([puff, puff, puff, { ...puff, cell: { ...cell } }], { lon: 0, lat: 0 }, () => (asked += 1))
  assert.equal(asked, 2)
  assert.equal(packed.length, 4 * PARTS)
  assert.deepEqual([0, 1, 2, 3].map((i) => packed[i * PARTS + 2]), [1, 1, 1, 2])
})

test('multiplies matrices column by column: the right one happens first', () => {
  const same = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const double = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1]
  const move = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1]
  assert.deepEqual(multiply(same, move), move)
  assert.deepEqual(multiply(double, move).slice(12), [10, 12, 14, 1])
  assert.deepEqual(multiply(move, double).slice(12), [5, 6, 7, 1])
})
