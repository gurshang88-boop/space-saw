import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { matchToLandfills } from '../finder/match.mjs'
import { rightSpot, withSpots } from '../finder/spots.mjs'

const HERE = { id: 1, lat: 40, lon: -80 }
const FAR = { lat: 40.1, lon: -80 }
const gasAt = (spot) => ({ id: 'tan20240101t100000p0000-A', ...spot })
const ownersOf = (landfills, plumes) => matchToLandfills({ landfills, plumes, sources: [] }).map((m) => m.landfill.id)

test('moves a landfill to its listed spot only when the two are far apart', () => {
  assert.equal(rightSpot(HERE, [{ lat: 40.01, lon: -80 }]), HERE)
  assert.equal(rightSpot(HERE), HERE)
  const moved = rightSpot(HERE, [{ lat: 45, lon: -80 }, FAR])
  assert.equal(moved.lat, FAR.lat)
  assert.ok(Math.abs(moved.movedKm - 11.1) < 0.1)
})
test('gas close to either spot belongs to the landfill', () => {
  const landfill = withSpots(HERE, [FAR])
  assert.deepEqual(ownersOf([landfill], [gasAt({ lat: 40.101, lon: -80 })]), [1])
  assert.deepEqual(ownersOf([landfill], [gasAt({ lat: 40.001, lon: -80 })]), [1])
  assert.deepEqual(ownersOf([landfill], [gasAt({ lat: 40.05, lon: -80 })]), [])
})
test('gas goes to the closest landfill, even when the other one is close by its second spot', () => {
  const other = withSpots({ id: 2, lat: 41, lon: -80 }, [{ lat: 40.11, lon: -80 }])
  assert.deepEqual(ownersOf([withSpots(HERE, [FAR]), other], [gasAt({ lat: 40.111, lon: -80 })]), [2])
})
test('a landfill with one spot works the same as before', () => {
  assert.deepEqual(ownersOf([HERE], [gasAt({ lat: 40.001, lon: -80 })]), [1])
  assert.deepEqual(withSpots(HERE).spots, [{ lat: 40, lon: -80 }])
})
test('the landfills that were missed are on the map, and the first one on the list has not moved', () => {
  const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))
  const byId = new Map(dumps.map((d) => [d.id, d]))
  ;[1007897, 1007699, 1007816, 1007857].forEach((id) => assert.ok(byId.get(id)?.near, `${id} should be on the map with its neighbors counted`))
  assert.equal(dumps.filter((d) => d.list === 'first')[0].id, 1007054)
})
