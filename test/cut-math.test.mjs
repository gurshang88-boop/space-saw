import assert from 'node:assert/strict'
import test from 'node:test'
import { ACROSS, DEEP, bestBearing, eyeOf, fitToward, frameCut, gridShape, measureCut, pipeSpots, sizeFor, turned } from '../web/js/cut-math.js'
import { nudge } from '../web/js/cut-layer.js'

const WIDE = { width: 1440, height: 580 }
const TALL = { width: 390, height: 420 }
const flat = () => 100
/** A hill that rises toward the east. */
const eastHill = ([east]) => 100 + east * 0.3
const near = (a, b, off = 1e-6) => assert.ok(Math.abs(a - b) < off, `${a} is not close to ${b}`)

test('facing north, right is east. Facing east, right is south', () => {
  const [east, north] = turned(0, [10, 0])
  near(east, 10); near(north, 0)
  const [east2, north2] = turned(90, [10, 0])
  near(east2, 0); near(north2, -10)
})
test('a phone gets a narrower cut than a laptop', () => {
  assert.ok(sizeFor(TALL).half < sizeFor(WIDE).half)
})
test('faces uphill, so the most inside shows', () => {
  assert.equal(bestBearing(eastHill, sizeFor(WIDE)), 90)
})
test('on flat ground it does not matter which way it faces, so it stays north', () => {
  assert.equal(bestBearing(flat, sizeFor(WIDE)), 0)
})
test('measures every corner of the grid, front row first, and puts the floor well under the ground', () => {
  const { heights, floor } = measureCut(eastHill, sizeFor(WIDE), 90)
  assert.equal(heights.length, (ACROSS + 1) * (DEEP + 1))
  assert.ok(heights[0] < heights.at(-1), 'the front should be lower than the back')
  assert.ok(floor < Math.min(...heights))
})
test('cuts farther toward us on flat ground than on a hill, because less of the wall shows', () => {
  const size = sizeFor(WIDE)
  assert.ok(fitToward(flat, size, 0).toward > fitToward(eastHill, size, 90).toward)
})
test('the cut fits on a laptop and on a phone, with the ground spot to look at behind the middle on flat ground', () => {
  for (const room of [WIDE, TALL]) {
    const size = fitToward(flat, sizeFor(room), 0)
    const { zoom, center } = frameCut({ lat: 44 }, flat, size, 0, room)
    const pixelsPerMetre = (2 ** zoom * 512) / (40_075_017 * Math.cos((44 * Math.PI) / 180))
    assert.ok(2 * size.half * pixelsPerMetre <= room.width, 'too wide')
    assert.ok(center[1] > 0, 'room for the gas on top')
  }
})
test('two triangles for every square, all inside the grid', () => {
  const shape = gridShape()
  assert.equal(shape.length, ACROSS * DEEP * 6 * 2)
  assert.ok(shape.every((step) => step >= 0 && step <= 1))
})
test('a few pipes stand in for hundreds, spread evenly, and a landfill with none gets none', () => {
  assert.deepEqual(pipeSpots(0), [])
  assert.deepEqual(pipeSpots(null), [])
  assert.equal(pipeSpots(16).length, 3)
  assert.equal(pipeSpots(395).length, 6)
  assert.equal(pipeSpots(395, true).length, 4)
  near(pipeSpots(395)[0], -pipeSpots(395).at(-1))
})
test('finds the camera again from the matrix it draws with', () => {
  // A camera at (3, -5, 7) looking down the z axis, column by column.
  const [x, y, z] = [3, -5, 7]
  const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, -x, -y, z - 1, z]
  eyeOf(matrix).forEach((value, at) => near(value, [x, y, z][at]))
})
test('every value moves one step at a time and never goes past where it should be', () => {
  assert.deepEqual(nudge({ open: 0, gas: 1 }, { open: 1, gas: 0 }, 0.25), { open: 0.25, gas: 0.75 })
  assert.deepEqual(nudge({ open: 0.9 }, { open: 1 }, 0.25), { open: 1 })
})
