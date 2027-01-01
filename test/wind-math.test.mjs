import test from 'node:test'
import assert from 'node:assert/strict'
import { headingName, isInPath, nextToward, pathOf, START_WIDTH, TOO_LIGHT, towardOf } from '../web/js/wind-math.js'

const LANDFILL = { lat: 0, lon: 0 }
/** At the equator, a hundredth of a degree is about 1,112 metres either way. */
const NORTH = { lat: 0.01, lon: 0 }
const EAST = { lat: 0, lon: 0.01 }
const FROM_SOUTH = { mph: 8, from: 180 }
const FROM_WEST = { mph: 8, from: 270 }

test('names the way the wind is going, not where it comes from', () => {
  assert.deepEqual([0, 45, 90, 135, 180, 225, 270, 315, 360].map(headingName), ['south', 'southwest', 'west', 'northwest', 'north', 'northeast', 'east', 'southeast', 'south'])
})
test('names turn over halfway between two directions, and north works from both sides', () => {
  assert.deepEqual([157, 158, 202, 203].map(headingName), ['northwest', 'north', 'north', 'northeast'])
})
test('turns a direction into steps east and north', () => {
  const [east, north] = towardOf(270)
  assert.ok(Math.abs(east - 1) < 1e-9 && Math.abs(north) < 1e-9)
})

test('the path opens 22.5 degrees to each side, and starts a little wide', () => {
  const north = [0, 1]
  // 1,000 metres out it is 1,000 x tan(22.5) + 150 = 564 metres to each side.
  assert.equal(isInPath([563, 1000], north), true)
  assert.equal(isInPath([565, 1000], north), false)
  assert.equal(isInPath([-563, 1000], north), true)
  assert.equal(isInPath([START_WIDTH - 1, 1], north), true)
})
test('works for slanted wind too', () => {
  const northeast = towardOf(225)
  assert.equal(isInPath([700, 700], northeast), true)
  assert.deepEqual([[1000, 0], [0, 1000], [700, -700]].map((spot) => isInPath(spot, northeast)), [false, false, false])
})
test('nothing behind the landfill is in the path', () => {
  assert.equal(isInPath([0, -1], [0, 1]), false)
  assert.equal(isInPath([0, 0], [0, 1]), false)
})

test('counts the people and schools the air is heading toward', () => {
  const near = { blocks: [[0, 0.01, 30], [0.001, 0.02, 12], [0.01, 0, 500], [0, -0.01, 900]], schools: [{ name: 'North', ...NORTH }, { name: 'East', ...EAST }] }
  const path = pathOf(LANDFILL, near, FROM_SOUTH)
  assert.equal(path.people, 42)
  assert.deepEqual(path.schools.map((s) => s.name), ['North'])
})
test('says nothing when there is almost no wind', () => {
  const near = { blocks: [[0, 0.01, 30]], schools: [] }
  assert.equal(pathOf(LANDFILL, near, { mph: 0, from: 180 }), null)
  assert.equal(pathOf(LANDFILL, near, { mph: TOO_LIGHT - 0.1, from: 180 }), null)
  assert.equal(pathOf(LANDFILL, near, { mph: TOO_LIGHT, from: 180 }).people, 30)
})
test('an empty neighborhood counts as nobody', () => {
  assert.deepEqual(pathOf(LANDFILL, { blocks: [], schools: [] }, FROM_SOUTH), { people: 0, schools: [] })
})
test('finds the first hour with enough wind toward a place', () => {
  const hours = [FROM_SOUTH, { mph: 1, from: 270 }, FROM_WEST, FROM_WEST]
  assert.equal(nextToward(LANDFILL, EAST, hours), 2)
  assert.equal(nextToward(LANDFILL, EAST, [{ mph: TOO_LIGHT, from: 270 }]), 0)
  assert.equal(nextToward(LANDFILL, NORTH, hours), 0)
})
test('gives -1 when the wind never heads there', () => {
  assert.equal(nextToward(LANDFILL, { lat: -0.01, lon: 0 }, [FROM_SOUTH, FROM_WEST]), -1)
  assert.equal(nextToward(LANDFILL, NORTH, []), -1)
})
