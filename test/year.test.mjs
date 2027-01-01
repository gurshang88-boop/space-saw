import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packYear, isWholeYear } from '../finder/year.mjs'
import { STEPS, unpackYear } from '../web/js/year-math.js'

const hourly = {
  time: ['2025-01-01T00:00', '2025-01-01T01:00', '2025-01-01T02:00', '2025-01-01T03:00'],
  wind_speed_10m: [4.4, 80, 1.2, null],
  wind_direction_10m: [270, 359.9, 90, 45],
}

test('packs a year of wind into two short texts and gets it back', () => {
  const packed = packYear(hourly, 2025)
  const hours = unpackYear(packed)
  assert.equal(packed.from.length, 4)
  assert.equal(packed.mph.length, 4)
  assert.equal(hours.length, 4)
  assert.ok(Math.abs(hours[0].from - 270) <= 360 / STEPS / 2)
  assert.equal(hours[0].mph, 4)
})

test('wind from almost due north wraps around to north', () => {
  assert.equal(unpackYear(packYear(hourly, 2025))[1].from, 0)
})

test('very strong wind is kept at the top of the scale', () => {
  assert.equal(unpackYear(packYear(hourly, 2025))[1].mph, STEPS - 1)
})

test('an hour with no reading counts as no wind', () => {
  assert.equal(unpackYear(packYear(hourly, 2025))[3].mph, 0)
})

test('every hour knows its own month, day and hour', () => {
  const [first, second] = unpackYear(packYear(hourly, 2025))
  assert.deepEqual([first.day, first.hour, second.hour], [0, 0, 1])
})

test('only a year with all its hours is whole', () => {
  assert.equal(isWholeYear(hourly, 2025), false)
  const time = Array.from({ length: 8760 }, () => '')
  assert.equal(isWholeYear({ time, wind_speed_10m: time, wind_direction_10m: time }, 2025), true)
  assert.equal(isWholeYear({ time, wind_speed_10m: time, wind_direction_10m: time }, 2024), false)
})

test('every landfill on the map has its year of wind', async () => {
  const { existsSync, readFileSync } = await import('node:fs')
  const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))
  const missing = dumps.filter(({ id }) => !existsSync(new URL(`../web/data/year/${id}.json`, import.meta.url)))
  assert.deepEqual(missing.map(({ name }) => name), [])
})
