import test from 'node:test'
import assert from 'node:assert/strict'
import { freshCache } from './help/cache-folder.mjs'
import { gasFile } from './help/gas-file.mjs'
import { bytes, fakeNet, json } from './help/net.mjs'

freshCache()
const { gasFor, toCells } = await import('../server/gas.mjs')
const { readGasTiff } = await import('../server/tiff.mjs')
const { utmToLonLat } = await import('../server/utm.mjs')

/** Worked out with the PROJ library, which mapmakers use: a spot in Oregon, one in Toronto, and the Sydney Opera House. */
const KNOWN_PLACES = [
  [[481800, 4949500, 10, false], [-123.2297187, 44.6986429]],
  [[630084, 4833438, 17, false], [-79.3871429, 43.6425618]],
  [[334900, 6252300, 56, true], [151.215296, -33.8566985]],
  [[800000, 3500000, 14, false], [-95.8384111, 31.5960357]],
]
const isClose = (got, want, room = 1e-6) => got.forEach((value, i) => assert.ok(Math.abs(value - want[i]) < room, `${got} should be ${want}`))
const grid = (rows, over = {}) => ({ width: rows[0].length, height: rows.length, values: Float32Array.from(rows.flat()), left: 480000, top: 4950000, step: 30, zone: 10, south: false, ...over })
const square = (side, value = 1) => Array.from({ length: side }, () => Array(side).fill(value))
const ROWS = [[1.5, -9999, NaN], [0, 2.25, 8]]
const CLEANED = [1.5, 0, 0, 0, 2.25, 8]

test('turns map metres into longitude and latitude', () => {
  KNOWN_PLACES.forEach(([metres, lonLat]) => isClose(utmToLonLat(...metres), lonLat))
  isClose(utmToLonLat(500000, 0, 31), [3, 0])
  isClose(utmToLonLat(500000, 10000000, 31, true), [3, 0])
})

test('puts each pixel in its place, with its share of the thickest one', () => {
  const { step, cells } = toCells(grid([[4, 2], [1, 0]]))
  assert.equal(step, 30)
  assert.deepEqual(cells, [[-123.252268, 44.702962, 1], [-123.251889, 44.702962, 0.5], [-123.252266, 44.702691, 0.25]])
})
test('leaves out pixels too faint to matter', () => {
  assert.deepEqual(toCells(grid([[100, 3, 4]])).cells.map((c) => c[2]), [1, 0.04])
})
test('a picture with no gas in it gives no cells', () => {
  assert.deepEqual(toCells(grid([[0, 0], [0, 0]])), { step: 30, cells: [] })
})
test('joins pixels four to one once there are too many, and keeps the middle in the right place', () => {
  const { step, cells } = toCells(grid(square(100)))
  assert.equal(step, 60)
  assert.equal(cells.length, 2500)
  assert.deepEqual(cells[0], [-123.252078, 44.702827, 1])
})
test('joining starts right after 2,600 pixels, and half-full edges are thinner', () => {
  const most = Array.from({ length: 52 }, () => Array(50).fill(1))
  assert.equal(toCells(grid(most)).cells.length, 2600)
  const { cells } = toCells(grid(square(51)))
  assert.equal(cells.length, 26 * 26)
  assert.deepEqual([...new Set(cells.map((c) => c[2]))], [1, 0.5, 0.25])
})

test('reads a gas file and turns blanks into zero', () => {
  const read = readGasTiff(gasFile(ROWS))
  assert.deepEqual({ ...read, values: [...read.values] }, { width: 3, height: 2, values: CLEANED, left: 480000, top: 4950000, step: 30, zone: 10, south: false })
})
test('reads the same numbers however the file was packed', () => {
  const rows = Array.from({ length: 5 }, (_, y) => Array.from({ length: 7 }, (_, x) => y * 10 + x + 0.5))
  const layouts = [{ isZipped: true }, { stripRows: 2 }, { stripRows: 2, predictor: 2, isZipped: true }, { tile: [4, 4] }, { tile: [4, 3], predictor: 2, isZipped: true }, { tile: [16, 16], isZipped: true }]
  layouts.forEach((layout) => assert.deepEqual([...readGasTiff(gasFile(rows, layout)).values], rows.flat(), JSON.stringify(layout)))
})
test('knows which side of the equator it is on', () => {
  const { zone, south } = readGasTiff(gasFile(ROWS, { place: 'WGS 84 / UTM zone 56S|' }))
  assert.deepEqual([zone, south], [56, true])
})
test('refuses files it was not made for instead of guessing', () => {
  assert.throws(() => readGasTiff(Buffer.from('<html>Link expired</html>')), /Not a TIFF/)
  assert.throws(() => readGasTiff(Buffer.from([0x49, 0x49, 43, 0, 8, 0, 0, 0])), /Not a TIFF/)
  assert.throws(() => readGasTiff(gasFile(ROWS, { place: 'WGS 84|' })), /Unexpected gas file/)
  assert.throws(() => readGasTiff(gasFile(ROWS, { bits: 16 })), /Unexpected number file/)
  assert.throws(() => readGasTiff(gasFile(ROWS, { sampleFormat: 1 })), /Unexpected number file/)
  assert.throws(() => readGasTiff(gasFile([Array(4001).fill(1)])), /Unexpected number file/)
})

const FILE = 'https://files.example/gas.tif'
const plume = (id, over = {}) => ({ plume_id: id, con_tif: FILE, emission_auto: 500, wind_speed_avg_auto: 3, wind_direction_avg_auto: 90, ...over })
const catalog = (t, items) => fakeNet(t, (address) => (address === FILE ? bytes(gasFile([[4, 2]])) : json({ items })))

test('loads the gas of every plume asked for, and nothing else', async (t) => {
  const asked = catalog(t, [plume('one-A'), plume('one-B', { emission_auto: null, wind_speed_avg_auto: null, wind_direction_avg_auto: null }), plume('stranger-A'), plume('one-C', { con_tif: null })])
  const [first, second, ...rest] = await gasFor(['one-A', 'one-B', 'one-C'])
  assert.deepEqual([first.id, first.kg, first.wind, first.step], ['one-A', 500, { speed: 3, from: 90 }, 30])
  assert.deepEqual(first.cells.map((c) => c[2]), [1, 0.5])
  assert.deepEqual([second.id, second.kg, second.wind], ['one-B', null, { speed: null, from: null }])
  assert.equal(rest.length, 0)
  assert.deepEqual(new URL(asked[0]).searchParams.getAll('plume_names'), ['one-A', 'one-B', 'one-C'])
})
test('the same plumes in another order come from the saved copy, and new ones do not', async (t) => {
  const asked = catalog(t, [plume('two-A'), plume('two-B'), plume('two-C')])
  const first = await gasFor(['two-A', 'two-B'])
  const many = asked.length
  assert.deepEqual(await gasFor(['two-B', 'two-A']), first)
  assert.equal(asked.length, many)
  assert.equal((await gasFor(['two-A', 'two-B', 'two-C'])).length, 3)
})
test('says so when there is no gas file, and does not save that', async (t) => {
  catalog(t, [])
  await assert.rejects(gasFor(['three-A']), /No gas file for three-A/)
  catalog(t, [plume('three-A')])
  assert.equal((await gasFor(['three-A'])).length, 1)
})
