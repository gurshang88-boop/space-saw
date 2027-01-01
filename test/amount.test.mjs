import assert from 'node:assert/strict'
import test from 'node:test'
import { LAST, NOW, costOf } from '../web/js/later-math.js'
import { NORMAL_PPM, airAt, extraPpm, plumeOver, timesNormal } from '../web/js/plume-math.js'
import { TAG_GAP, ballShape, easeTo, keepIn, postShape, stacked } from '../web/js/shape-math.js'
import { behind } from '../web/js/camera.js'
import { roomFor } from '../web/js/later-view.js'
import { airAtSchool } from '../web/js/amount-view.js'
import { sampleLandfill } from './help/sample.mjs'

const BREEZE = { kg: 1000, mph: 6, hour: 11 }

test('the gas adds up: what crosses a line downwind is what leaked', () => {
  // Add up the gas in the air over a slice 2 km away. It has to match what left the landfill.
  const [far, step, metresASecond] = [2000, 10, BREEZE.mph * 0.44704]
  const ground = Array.from({ length: 401 }, (_, n) => extraPpm(BREEZE, far, (n - 200) * step)).reduce((a, b) => a + b, 0) * step
  // In this kind of air the cloud's height on average is its spread times the square root of pi over 2.
  const tall = 0.12 * far * Math.sqrt(Math.PI / 2)
  const kgAnHour = (ground * 0.656 * tall * metresASecond * 3600) / 1e6
  assert.ok(Math.abs(kgAnHour - BREEZE.kg) < BREEZE.kg * 0.02, `${kgAnHour} kg came through`)
})
test('there is less gas farther away, to the side and in stronger wind, and none upwind', () => {
  assert.ok(extraPpm(BREEZE, 1000) > extraPpm(BREEZE, 3000))
  assert.ok(extraPpm(BREEZE, 2000, 0) > extraPpm(BREEZE, 2000, 400))
  assert.ok(extraPpm({ ...BREEZE, kg: 2000 }, 2000) > extraPpm(BREEZE, 2000))
  assert.equal(extraPpm(BREEZE, -100), 0)
  assert.equal(timesNormal(0), 1)
  assert.equal(timesNormal(NORMAL_PPM), 2)
})
test('still nights keep gas close, and sunny days stir it up', () => {
  assert.equal(airAt({ mph: 3, hour: 2 }), 'F')
  assert.equal(airAt({ mph: 6, hour: 2 }), 'E')
  assert.equal(airAt({ mph: 20, hour: 2 }), 'D')
  assert.equal(airAt({ mph: 1, hour: 12 }), 'A')
  assert.equal(airAt({ mph: 30, hour: 12 }), 'D')
})
test('the painted plume is strongest downwind and empty behind the landfill', () => {
  const across = 32
  const paint = plumeOver(BREEZE, [0, 1], { across, half: 3000, most: 50 })
  const row = (n) => paint.slice(n * across, (n + 1) * across)
  assert.ok(Math.max(...row(20)) > 0)
  assert.ok(row(8).every((amount) => amount === 0))
  assert.ok(paint.every((amount) => amount >= 0 && amount <= 1))
})
test('a school gets a number even if the wind never blew there last year', () => {
  const landfill = sampleLandfill()
  const school = { name: 'Hill School', lat: 44.72, lon: -123.23 }
  const never = airAtSchool(landfill, school, [])
  assert.equal(never.days, 0)
  assert.ok(never.times > 1 && Number.isFinite(never.times))
  const south = { from: 180, mph: 10, day: 5, hour: 10 }
  const blown = airAtSchool(landfill, school, [south])
  assert.equal(blown.days, 1)
  assert.equal(blown.air.mph, 10)
})

test('waiting costs nothing today, and grows by the same amount every year', () => {
  const [now, one, ten] = [NOW, NOW + 1, NOW + 10].map((year) => costOf(100, year))
  assert.deepEqual([now.tons, now.ballM, now.visits], [0, 0, 0])
  assert.equal(one.tons, 876)
  assert.ok(Math.abs(ten.tons - 8760) < 1e-6)
  assert.equal(costOf(100, NOW - 5).tons, 0)
  assert.ok(LAST > NOW)
})
test('the camera backs up more for the ball when there is little map to see', () => {
  const [laptop, phone] = [{ height: 580 }, { height: 230 }]
  assert.ok(roomFor(500, phone).metres > roomFor(500, laptop).metres * 1.5)
  assert.ok(roomFor(500, phone).tall > 0)
  assert.equal(roomFor(1, laptop).metres, roomFor(1, phone).metres, 'a tiny ball never pulls the camera into the ground')
})
test('aiming behind something in the air puts it in the middle', () => {
  const start = { lon: -84, lat: 34 }
  assert.deepEqual(behind(start, { bearing: 40, pitch: 60, tall: 0 }), start)
  const north = behind(start, { bearing: 0, pitch: 45, tall: 111_195 })
  assert.ok(Math.abs(north.lat - 35) < 1e-9 && Math.abs(north.lon + 84) < 1e-9)
  assert.ok(behind(start, { bearing: 90, pitch: 45, tall: 1000 }).lon > start.lon)
})
test('the ball really holds that much gas', () => {
  const { tons, ballM } = costOf(1794, LAST)
  const cubicMetres = (4 / 3) * Math.PI * ballM ** 3
  assert.ok(Math.abs((cubicMetres * 0.656) / 1000 - tons) < 1)
})

test('solid shapes are the size they say, and every corner faces out', () => {
  const corners = (shape) => Array.from({ length: shape.length / 6 }, (_, n) => shape.slice(n * 6, n * 6 + 6))
  corners(ballShape(12, 6)).forEach(([x, y, z, ...facing]) => {
    assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-5)
    assert.ok(Math.abs(Math.hypot(...facing) - 1) < 1e-5)
  })
  const post = corners(postShape(8))
  assert.equal(Math.max(...post.map(([, , z]) => z)), 1)
  assert.equal(Math.min(...post.map(([, , z]) => z)), 0)
  assert.equal(post.length % 3, 0)
})
test('sizes ease toward their goal and land on it', () => {
  assert.equal(easeTo(0, 100, 0.5), 50)
  assert.equal(easeTo(99.8, 100, 0.1), 100)
})
test('a name tag never hangs off the side of the screen', () => {
  assert.equal(keepIn(200, 100, 390), 200)
  assert.equal(keepIn(380, 100, 390), 390 - 50 - TAG_GAP)
  assert.equal(keepIn(-20, 100, 390), 50 + TAG_GAP)
})
test('name tags that would touch are stacked, and the rest stay where they are', () => {
  const tag = (x, y) => ({ x, y, wide: 100, tall: 40 })
  const placed = [tag(200, 300)]
  assert.deepEqual(stacked(tag(500, 300), placed), tag(500, 300))
  const up = stacked(tag(230, 290), placed)
  assert.ok(up.y <= 300 - 40 - TAG_GAP)
  const higher = stacked(tag(210, 295), [...placed, up])
  assert.ok(higher.y <= up.y - 40 - TAG_GAP)
})
