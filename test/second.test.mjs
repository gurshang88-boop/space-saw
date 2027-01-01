import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { distanceKm } from '../finder/geo.mjs'
import { alsoSeen } from '../finder/second.mjs'
import { randomFrom } from '../finder/stats.mjs'
import { EAST, SIDE, followed, followedAlone, plume, DEFAULTS } from '../scripts/second-satellite/measure.mjs'
import { chooseEmpty } from '../scripts/second-satellite/empty-spots.mjs'
import { isEmptySpot } from '../scripts/second-satellite/places.mjs'
import { isClear, resultOf } from '../scripts/second-satellite/result.mjs'
import { factLines, secondLine } from '../web/js/words.js'
import { sampleLandfill } from './help/sample.mjs'

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
const PASSES = 160
const LEVEL = 400

/** Made-up passes over one place: the wind turns, bright ground stays put, the reading is noisy, and there may be a leak. */
function madeUp(leakKg, seed = 5) {
  const random = randomFrom(seed)
  const noise = () => (random() + random() + random() - 1.5) * 12
  const ground = EAST.map(() => (random() - 0.5) * 8)
  return Array.from({ length: PASSES }, () => {
    const [turn, speed] = [2 * Math.PI * random(), 2 + 5 * random()]
    const wind = [speed * Math.cos(turn), speed * Math.sin(turn)]
    const shape = plume(wind, DEFAULTS)
    return { wind, gas: Float64Array.from({ length: SIDE * SIDE }, (_, i) => (random() < 0.2 ? 0 : LEVEL + ground[i] + noise() + (leakKg / 1000) * shape[i])) }
  })
}
const fit = (value, error) => ({ value, error })

test('finds a leak that was put there, and stays quiet when there is none', () => {
  const [leak, none] = [followed(madeUp(4000)), followed(madeUp(0))]
  assert.ok(Math.abs(leak.value - 4000) < 4 * leak.error, `${leak.value} give or take ${leak.error}`)
  assert.ok(leak.value > 3 * leak.error)
  assert.ok(Math.abs(none.value) < 3 * none.error, `${none.value} give or take ${none.error}`)
  const alone = followedAlone(madeUp(4000))
  assert.ok(Math.abs(alone.value - 4000) < 4 * alone.error)
})
test('says nothing when there are too few passes', () => {
  assert.equal(followed(madeUp(0).slice(0, 5)).value, null)
  assert.equal(followedAlone(madeUp(0).slice(0, 5)).value, null)
})
test('is only sure when both ways agree', () => {
  assert.equal(isClear({ followed: fit(900, 200), followedAlone: fit(800, 200) }), true)
  assert.equal(isClear({ followed: fit(900, 200), followedAlone: fit(500, 200) }), false)
  assert.equal(isClear({ followed: fit(null, null), followedAlone: fit(null, null) }), false)
})
test('counts how often it is right and how often it is fooled', () => {
  const sure = { followed: fit(900, 200), followedAlone: fit(800, 200) }
  const unsure = { followed: fit(9, 200), followedAlone: fit(8, 200) }
  const rows = [{ id: 1, ...sure }, { id: 2, ...unsure }, { id: 9_000_000, ...unsure }, { id: 9_000_001, ...sure }]
  const { counts, landfills } = resultOf(rows, { from: 'a', to: 'b', groups: { empty: isEmptySpot, measured: (id) => id === 1 } })
  assert.deepEqual([counts.empty.percent, counts.landfills.percent, counts.measured.percent], [50, 50, 100])
  assert.deepEqual(landfills, { 1: { kg: 800, give: 200, clear: true }, 2: { kg: 8, give: 200, clear: false } })
})
test('empty spots are far from every landfill, by both of the places EPA has', () => {
  const landfills = [{ id: 1, lat: 40, lon: -95, spots: [{ lat: 40, lon: -95 }, { lat: 40.5, lon: -95 }] }]
  const crowd = (spot) => Math.round(50_000 * Math.abs(Math.sin(spot.lat * 9) * Math.cos(spot.lon * 7)))
  const { chosen } = chooseEmpty(landfills, crowd, { spots: 40 })
  const wanted = crowd(landfills[0])
  assert.ok(chosen.every((s) => isEmptySpot(s.id) && landfills[0].spots.every((t) => distanceKm(s, t) >= 20)))
  assert.ok(chosen.every((s) => Math.max(s.people, wanted) <= 3000 || Math.max(s.people, wanted) / Math.min(s.people, wanted) <= 1.5), 'each has about as many people nearby as the landfill it copies')
  assert.deepEqual(chooseEmpty(landfills, crowd, { spots: 40 }).chosen, chosen)
})
test('the saved empty spots have about as many people nearby as real landfills', () => {
  const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
  const [empty, real] = [read('data/empty-spots.json').map((s) => s.people), read('data/features.json').rows.map((r) => r.people10km).filter((n) => n !== null)]
  assert.ok(empty.length >= 1000)
  assert.ok(middle(empty) / middle(real) > 0.7 && middle(empty) / middle(real) < 1.4)
})
test('the saved result passes the bar set before it was run: landfills stand out at least 5 times as often as empty spots', () => {
  const { counts, fooled } = read('data/second-satellite.json')
  assert.ok(counts.empty.spots > 700)
  assert.ok(counts.landfills.clear / counts.landfills.spots >= 5 * (counts.empty.clear / counts.empty.spots))
  assert.deepEqual(fooled, { spots: 1940, times: 4 }, 'both tests are added up, so the better one is never shown alone')
})
test('the page only mentions it where it is sure', () => {
  const [here, far, close] = [{ id: 1, lat: 40, lon: -80 }, { id: 2, lat: 41, lon: -80 }, { id: 3, lat: 40.1, lon: -80 }]
  const sure = { kg: 1905, give: 423, clear: true }
  assert.deepEqual(alsoSeen(sure, here, [here, far]), { alsoSeen: { kg: 1900, give: 420 } })
  assert.equal(alsoSeen(sure, here, [here, close]).alsoSeen.isShared, true)
  assert.deepEqual([alsoSeen({ ...sure, clear: false }, here, [here]), alsoSeen(undefined, here, [here])], [{}, {}])
  assert.equal(secondLine(sampleLandfill()), '')
  const { summary, dumps } = read('web/data/world.json')
  const said = factLines(dumps.find((l) => l.alsoSeen), summary).join(' ')
  assert.match(said, /Sentinel-5P.*give or take.*no landfill/)
})
