import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { freshCache } from './help/cache-folder.mjs'
import { noWaiting } from './help/clock.mjs'
import { fakeNet, json, offline, refused } from './help/net.mjs'

const FOLDER = freshCache()
const { shapeWind, windFor } = await import('../server/wind.mjs')

const HOUR = 3600
const HALF_HOUR_MS = 30 * 60_000
/** 7:30 in the morning in London is 11:30 the night before in Oregon. */
const CHRISTMAS = Date.parse('2026-12-25T07:30:00Z')
const OREGON = -8 * HOUR
const hoursFrom = (first, many) => Array.from({ length: many }, (_, i) => new Date(Date.parse(`${first}:00Z`) + i * HOUR * 1000).toISOString().slice(0, 16))
const forecast = (first = '2026-12-24T00:00', many = 96, offset = OREGON) => {
  const time = hoursFrom(first, many)
  return { utc_offset_seconds: offset, hourly: { time, wind_speed_10m: time.map((_, i) => i), wind_direction_10m: time.map(() => 270) } }
}
const place = (id) => ({ id, lat: 44.69812345, lon: -123.22987654 })

test('starts at the hour it is now at the landfill, even when that is still yesterday', () => {
  const hours = shapeWind(forecast(), CHRISTMAS)
  assert.deepEqual(hours.slice(0, 2), [{ at: '2026-12-24T23:00', mph: 23, from: 270 }, { at: '2026-12-25T00:00', mph: 24, from: 270 }])
  assert.equal(hours.length, 48)
  assert.equal(hours.at(-1).at, '2026-12-26T22:00')
})
test('gives what is left when the forecast is about to run out, and nothing when it has', () => {
  assert.equal(shapeWind(forecast('2026-12-24T00:00', 25), CHRISTMAS).length, 2)
  assert.deepEqual(shapeWind(forecast('2026-12-20T00:00', 24), CHRISTMAS), [])
  assert.deepEqual(shapeWind({ utc_offset_seconds: 0, hourly: { time: [], wind_speed_10m: [], wind_direction_10m: [] } }, CHRISTMAS), [])
})
test('skips hours with a missing speed or direction, but keeps a dead calm', () => {
  const raw = { utc_offset_seconds: 0, hourly: { time: hoursFrom('2026-12-25T07:00', 4), wind_speed_10m: [null, 5, 0, 8], wind_direction_10m: [90, null, 90, 0] } }
  assert.deepEqual(shapeWind(raw, CHRISTMAS), [{ at: '2026-12-25T09:00', mph: 0, from: 90 }, { at: '2026-12-25T10:00', mph: 8, from: 0 }])
})

test('asks for miles an hour at the landfill, once per half hour', async (t) => {
  const asked = fakeNet(t, () => json(forecast()))
  const first = await windFor(place(1), CHRISTMAS)
  await windFor(place(1), CHRISTMAS + HALF_HOUR_MS - 1)
  assert.equal(asked.length, 1)
  const query = new URL(asked[0]).searchParams
  assert.deepEqual(['latitude', 'longitude', 'wind_speed_unit'].map((name) => query.get(name)), ['44.6981', '-123.2299', 'mph'])
  assert.equal(first.isOld, false)
  assert.equal(first.hours[0].at, '2026-12-24T23:00')
  await windFor(place(1), CHRISTMAS + HALF_HOUR_MS)
  assert.equal(asked.length, 2)
})
test('without internet, gives the last forecast and says it is old', async (t) => {
  fakeNet(t, () => json(forecast()))
  const fresh = await windFor(place(2), CHRISTMAS)
  offline(t)
  noWaiting(t)
  const old = await windFor(place(2), CHRISTMAS + 2 * HALF_HOUR_MS)
  assert.equal(old.isOld, true)
  assert.deepEqual(old.hours.slice(-40), fresh.hours.slice(-40))
})
test('without internet and with nothing saved, fails out loud', async (t) => {
  offline(t)
  noWaiting(t)
  await assert.rejects(windFor(place(3), CHRISTMAS), /Could not load .*open-meteo/)
})
test('one landfill never gets the saved wind of another', async (t) => {
  fakeNet(t, () => json(forecast()))
  await windFor(place(4), CHRISTMAS)
  fakeNet(t, () => refused(400))
  await assert.rejects(windFor(place(5), CHRISTMAS), { status: 400 })
})
test('a broken saved forecast falls back to the last whole one', async (t) => {
  fakeNet(t, () => json(forecast()))
  const { hours } = await windFor(place(6), CHRISTMAS)
  writeFileSync(join(FOLDER, `wind/6-${Math.floor(CHRISTMAS / HALF_HOUR_MS)}.json`), '[{"at":')
  assert.deepEqual((await windFor(place(6), CHRISTMAS)).hours, hours)
})
