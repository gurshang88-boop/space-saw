import test from 'node:test'
import assert from 'node:assert/strict'
import { spotIn, tileAt, tilesAround } from '../scripts/around.mjs'
import { countUp, firstGases, gasesFor, keepAll, likelyLandfills, piecesFor, sayCount } from '../scripts/keep.mjs'

const HOME = { lat: 44.7, lon: -123.23 }
const landfill = (id, over = {}) => ({ id, list: 'none', ...HOME, days: [], ...over })
const PAST = { followed: 3 }

test('picks the first list, the ones to inspect first and the one the past test follows', () => {
  // Arrange
  const world = { summary: { inspect: [{ id: 2 }] }, dumps: [landfill(1, { list: 'first' }), landfill(2), landfill(3), landfill(4)] }
  // Act
  const picked = likelyLandfills(world, PAST)
  // Assert
  assert.deepEqual(picked.map((l) => l.id), [1, 2, 3])
})
test('asks for each map piece once, even for landfills next to each other', () => {
  const one = piecesFor('sharp', [landfill(1)])
  const two = piecesFor('sharp', [landfill(1), landfill(2)])
  assert.equal(new Set(one.map((t) => `${t.z}/${t.x}/${t.y}`)).size, one.length)
  assert.equal(two.length, one.length)
})
test('saves the whole Earth for photos and hills, and only the site for the rest', () => {
  const zooms = (kind) => new Set(piecesFor(kind, [landfill(1)]).map((t) => t.z))
  assert.ok(zooms('photo').has(0) && zooms('photo').has(16))
  assert.ok(zooms('ground').has(0) && zooms('ground').has(16) && !zooms('ground').has(17))
  assert.deepEqual([...zooms('buildings')], [14])
  assert.equal(Math.min(...zooms('sharp')), 13)
})
test('the piece a landfill sits in is always one of the saved ones', () => {
  const at = tileAt(HOME, 16)
  assert.ok(piecesFor('photo', [landfill(1)]).some((t) => t.z === 16 && t.x === at.x && t.y === at.y))
})
test('finds the gas readings behind each day that can be shown, and skips days with none', () => {
  const days = [{ date: '2024-01-01', by: 'x' }, { date: '2024-02-01' }, { date: '2024-03-01', by: 'x' }]
  assert.deepEqual(gasesFor([landfill(1, { days })], { '1/2024-01-01': { ids: ['a', 'b'] }, '1/2024-02-01': { ids: ['c'] } }), [['a', 'b']])
})
test('counts what was saved, what is only a spare and what was missed', () => {
  assert.deepEqual(countUp(['saved', 'spare', 'broken', 'saved']), { saved: 2, spare: 1, missed: 1, why: 'broken' })
  assert.deepEqual(countUp([]), { saved: 0, spare: 0, missed: 0, why: null })
})
test('says the count in plain words', () => {
  assert.equal(sayCount('photo', { saved: 2, spare: 1, missed: 1, why: 'broken' }), 'Photos: 2 saved, 1 softer spare ones instead, 1 missed. (broken)')
  assert.equal(sayCount('wind', { saved: 5, spare: 0, missed: 0, why: null }), 'Wind forecasts: 5 saved.')
})
test('one bad piece does not stop the others', async () => {
  const count = await keepAll([1, 2, 3], 1, async (n) => {
    if (n === 2) throw new Error('broken')
    return 'saved'
  })
  assert.deepEqual(count, { saved: 2, spare: 0, missed: 1, why: 'broken' })
})
test('a server that never answers costs little time, and copies on disk still count', async () => {
  // Arrange: ten that fail, one that hangs for ever, three that are already on disk
  const jobs = [...Array(10).fill(() => Promise.reject(new Error('blocked'))), () => new Promise(() => {}), ...Array(3).fill(async () => 'saved')]
  // Act
  const count = await keepAll(jobs, 1, (job) => job(), 20)
  // Assert
  assert.deepEqual(count, { saved: 3, spare: 0, missed: 11, why: 'blocked' })
})
test('a few hiccups spread out never count as a server being down', async () => {
  const slow = (n) => new Promise((done, stop) => setTimeout(() => (n % 2 ? done('saved') : stop(new Error('hiccup'))), 5))
  const count = await keepAll(Array.from({ length: 40 }, (_, i) => i), 1, slow, 1)
  assert.equal(count.saved, 20)
})
test('a spot inside a map piece leads back to the same piece', () => {
  const piece = { z: 14, ...tileAt(HOME, 14) }
  assert.deepEqual(tileAt(spotIn(piece, 0.5, 0.5), 14), { x: piece.x, y: piece.y })
  assert.ok(tilesAround(HOME, 1, 14).some((t) => t.x === piece.x && t.y === piece.y))
})

test('every landfill gets the one day of gas it shows first', () => {
  const days = [{ date: '2024-01-01', kg: 900, by: 'plane' }, { date: '2024-02-01', kg: 110, by: 'satellite' }, { date: '2024-03-01', kg: 0, by: null }]
  const place = { id: 5, days, seen: { kg: 100 } }
  const looks = { '5/2024-01-01': { ids: ['big'] }, '5/2024-02-01': { ids: ['usual', 'too'] } }
  assert.deepEqual(firstGases([place, { ...place, id: 6 }, { ...place, id: 7, days: [days[2]] }], looks), [['usual', 'too']])
})
