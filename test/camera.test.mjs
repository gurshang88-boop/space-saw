import test from 'node:test'
import assert from 'node:assert/strict'
import { createCamera, homeView, NORMAL_VIEW, stepToward, zoomForBall } from '../web/js/camera.js'
import { fakeClock, settle } from './help/clock.mjs'
import { fakePage } from './help/page.mjs'

const METRES_PER_DEGREE = 111195
const SITE = { lon: -123.23, lat: 44.7 }
const OTHER = { lon: -84, lat: 33 }
const PLACE = { ...SITE, id: 1 }
/** How many pixels across the Earth is at a zoom, seen from the middle of the US. */
const ballAt = (zoom) => (512 * 2 ** zoom) / (Math.PI * Math.cos((38 * Math.PI) / 180))
const isBetween = (got, low, high) => assert.ok(got > low && got < high, `${got} should be between ${low} and ${high}`)
const isNear = (got, want, room = 1e-6) => assert.ok(Math.abs(got - want) < room, `${got} should be ${want}`)

/** The school stands on a hill of 300 metres, with a dip right behind it. The landfill and beyond are at 100. */
const SCHOOL = { lon: SITE.lon, lat: SITE.lat + 0.02 }
const groundAt = ([, lat]) => (lat > SCHOOL.lat + 0.001 ? 50 : lat > SITE.lat + 0.01 ? 300 : 100)

/** Stands in for the map: remembers every move, and arrives only when told to. */
function fakeMap() {
  let [view, waiting, listeners] = [{ bearing: 0, zoom: 10, center: [SITE.lon, SITE.lat] }, [], []]
  const [moves, filters] = [[], []]
  const move = (how) => (target) => {
    moves.push({ how, ...target })
    view = { ...view, ...target }
  }
  return {
    moves, last: () => moves.at(-1), view: () => view,
    jumpTo: move('jumpTo'), flyTo: move('flyTo'), easeTo: move('easeTo'),
    getBearing: () => view.bearing, getZoom: () => view.zoom,
    setVerticalFieldOfView: (angle) => { view = { ...view, angle } },
    queryTerrainElevation: (place) => groundAt(Array.isArray(place) ? place : [place.lng, place.lat]), getLayer: () => true, setFilter: (layer, filter) => { filters.push(filter) }, filters, getPadding: () => ({}), getCenter: () => ({ lng: view.center[0], lat: view.center[1] }), getCenterElevation: () => view.elevation ?? 0, setCenterElevation: (elevation) => { view = { ...view, elevation } },
    calculateCameraOptionsFromTo: (eye, height, target, ground) => ({ eye, height, target, ground }),
    on: (kind, listener) => { listeners = [...listeners, { kind, listener }] },
    once: (kind) => new Promise((done) => { waiting = [...waiting, { kind, done }] }),
    /** Something happened on the map: it arrived, went quiet, or was touched. */
    async happen(kind) {
      const due = waiting.filter((w) => w.kind === kind)
      waiting = waiting.filter((w) => w.kind !== kind)
      due.forEach(({ done }) => done())
      listeners.filter((l) => l.kind === kind).forEach(({ listener }) => listener())
      await settle()
    },
  }
}
function setUp(t, { isStill = false, page = {} } = {}) {
  fakePage(t, { heights: { '.top': 60, '.dock': 200, '.names': 70 }, widths: { '.dock': 400 }, edge: 20, ...page })
  const [map, clock] = [fakeMap(), fakeClock(t)]
  const camera = createCamera(map, { isStill })
  /** Flies to a landfill and waits until it is there. */
  async function land() {
    const trip = camera.toLandfill(PLACE)
    await map.happen('moveend')
    await map.happen('idle')
    return trip
  }
  return { map, clock, camera, land }
}

test('works out the zoom that makes the Earth a given size', () => {
  isNear(zoomForBall(512 / Math.PI, 0), 0)
  isNear(zoomForBall((512 * 8) / Math.PI, 0), 3)
  isNear(zoomForBall((512 * 8) / Math.PI, 60), 2)
})
test('the Earth sits beside the words on a wide screen, and above them on a phone', () => {
  const [desk, phone] = [homeView({ innerWidth: 1440, innerHeight: 900 }), homeView({ innerWidth: 390, innerHeight: 844 })]
  isBetween(desk.padding.left / 1440, 0.25, 0.6)
  isBetween(phone.padding.bottom / 844, 0.35, 0.65)
  assert.ok(desk.padding.top < 200 && desk.padding.bottom === 0 && phone.padding.left === 0)
})
test('the Earth fills the screen it is on, without filling it so much that the curve is lost', () => {
  isBetween(ballAt(homeView({ innerWidth: 1440, innerHeight: 900 }).zoom) / 900, 1, 3)
  isBetween(ballAt(homeView({ innerWidth: 390, innerHeight: 844 }).zoom) / 390, 1, 3)
})
test('steps some metres from one place toward another, or away from it', () => {
  const [here, north, east] = [{ lat: 60, lon: 10 }, { lat: 61, lon: 10 }, { lat: 60, lon: 11 }]
  isNear(stepToward(here, north, 1000).lat, 60 + 1000 / METRES_PER_DEGREE)
  isNear(stepToward(here, north, -1000).lat, 60 - 1000 / METRES_PER_DEGREE)
  isNear(stepToward(here, east, 1000).lon, 10 + 2000 / METRES_PER_DEGREE)
  const slanted = stepToward(here, { lat: 60.5, lon: 11 }, 1000 * Math.SQRT2)
  isNear(slanted.lat, 60 + 1000 / METRES_PER_DEGREE)
  isNear(slanted.lon, 10 + 2000 / METRES_PER_DEGREE)
  assert.deepEqual(stepToward(here, here, 1000), here)
})

test('flies to a landfill, keeps it clear of the bars, then turns slowly', async (t) => {
  const { map, clock, land } = setUp(t)
  assert.equal(await land(), true)
  const flight = map.moves[0]
  assert.deepEqual([flight.how, flight.center, flight.padding], ['flyTo', [SITE.lon, SITE.lat], { top: 60, left: 440, right: 0, bottom: 90 }])
  await clock.pass(1000, 50)
  isNear(map.getBearing(), flight.bearing + 1.6)
})
test('does not jump ahead after the page was out of sight for a minute', async (t) => {
  const { map, clock, land } = setUp(t)
  await land()
  const before = map.getBearing()
  await clock.pass(60_000, 60_000)
  isBetween(map.getBearing() - before, 0, 0.5)
})
test('leaves room for the words even before they are on the page', async (t) => {
  const { map, land } = setUp(t, { page: { heights: {}, widths: {}, height: 1000 } })
  await land()
  assert.deepEqual(map.moves[0].padding, { top: 0, left: 432, right: 0, bottom: 0 })
})
test('does not wait forever for a map that never goes quiet', async (t) => {
  const { map, clock, camera } = setUp(t)
  const trip = camera.toLandfill(SITE)
  await map.happen('moveend')
  await clock.pass(2000)
  assert.equal(await trip, true)
})
test('a newer trip wins over an older one, in the air or just landed', async (t) => {
  const { map, camera } = setUp(t)
  const first = camera.toLandfill(SITE)
  const second = camera.toLandfill(OTHER)
  await map.happen('moveend')
  const third = camera.toTown(OTHER)
  await map.happen('idle')
  await map.happen('moveend')
  assert.deepEqual(await Promise.all([first, second, third]), [false, false, true])
})
test('the moment someone touches the map, it stops moving by itself', async (t) => {
  const { map, clock, land } = setUp(t)
  const touches = ['mousedown', 'touchstart', 'wheel']
  for (const touch of touches) {
    await land()
    await map.happen(touch)
    const many = map.moves.length
    await clock.pass(1000)
    assert.equal(map.moves.length, many, touch)
  }
})
test('leaning in moves closer, and coming back remembers it', async (t) => {
  const { map, clock, camera, land } = setUp(t)
  await land()
  const start = map.getZoom()
  camera.leanIn(1)
  await clock.pass(50, 50)
  isBetween(map.getZoom(), start, start + 0.3)
  await clock.pass(3000)
  isNear(map.getZoom(), start + 0.45, 0.01)
  camera.leanIn(0.5)
  const back = camera.back(SITE)
  isNear(map.last().zoom, start + 0.225)
  await map.happen('moveend')
  await back
  await clock.pass(500)
  isNear(map.getZoom(), start + 0.225, 0.01)
})
test('slides over to the gas once it has loaded, and backs up when it does not fit', async (t) => {
  const { map, clock, camera, land } = setUp(t)
  await land()
  const start = map.getZoom()
  camera.aimAt(PLACE, { lon: SITE.lon + 0.01, lat: SITE.lat, metres: 100 })
  await clock.pass(6000, 50)
  isNear(map.getCenter().lng, SITE.lon + 0.007, 0.0002)
  isNear(map.getZoom(), start, 0.01)
  camera.aimAt(PLACE, { lon: SITE.lon + 0.01, lat: SITE.lat, metres: 5000 })
  await clock.pass(6000, 50)
  assert.ok(map.getZoom() < start - 0.5)
})
test('gas from another landfill does not move the camera, and neither does any gas once someone holds the map', async (t) => {
  const { map, clock, camera, land } = setUp(t)
  await land()
  camera.aimAt({ ...OTHER, id: 2 }, { ...OTHER, metres: 9000 })
  await clock.pass(1000)
  isNear(map.getCenter().lng, SITE.lon)
  await map.happen('mousedown')
  const many = map.moves.length
  camera.aimAt(PLACE, { lon: SITE.lon + 0.01, lat: SITE.lat, metres: 100 })
  await clock.pass(1000)
  assert.equal(map.moves.length, many)
})
test('for people who want less motion, it looks at the gas right away', async (t) => {
  const { map, camera, land } = setUp(t, { isStill: true })
  await land()
  camera.aimAt(PLACE, { lon: SITE.lon + 0.01, lat: SITE.lat, metres: 100 })
  isNear(map.getCenter().lng, SITE.lon + 0.007)
})
test('coming back and the top view both look at the gas', async (t) => {
  const { map, camera, land } = setUp(t)
  await land()
  camera.aimAt(PLACE, { lon: SITE.lon + 0.01, lat: SITE.lat, metres: 100 })
  camera.back(PLACE)
  isNear(map.last().center[0], SITE.lon + 0.007)
  camera.above(PLACE, false)
  isNear(map.last().center[0], SITE.lon + 0.007)
  camera.above(PLACE, true)
  isNear(map.last().center[0], SITE.lon)
})
test('at home the Earth sways a little and never turns the US away', async (t) => {
  const { map, clock, camera } = setUp(t)
  const trip = camera.home()
  await map.happen('moveend')
  await trip
  await clock.pass(120_000, 500)
  const sways = map.moves.slice(1).map((m) => m.bearing)
  assert.ok(Math.max(...sways) > 7 && Math.min(...sways) < -7)
  assert.ok(sways.every((bearing) => Math.abs(bearing) <= 8))
  assert.ok(sways.slice(1).every((bearing, i) => Math.abs(bearing - sways[i]) < 1), 'should be slow')
  assert.deepEqual(map.last().center, map.moves[0].center)
})
test('the wide view is farther out and turns slower', async (t) => {
  const { map, clock, camera, land } = setUp(t)
  await land()
  const [close, bearing] = [map.getZoom(), map.getBearing()]
  const trip = camera.wide(SITE)
  await map.happen('moveend')
  await trip
  await clock.pass(1000)
  assert.ok(map.getZoom() < close)
  isNear(map.getBearing(), bearing + 0.96)
})
test('top view looks straight down with north up, and stays still', async (t) => {
  const { map, clock, camera } = setUp(t)
  const close = camera.above(SITE, false)
  await map.happen('moveend')
  await close
  const zoom = map.getZoom()
  await clock.pass(1000)
  assert.deepEqual([map.moves.length, map.last().pitch, map.last().bearing], [1, 0, 0])
  camera.above(SITE, true)
  assert.ok(map.getZoom() < zoom)
})
test('at a school, stands behind it, above the higher ground, and looks past it at the landfill', async (t) => {
  const { map, camera } = setUp(t)
  const trip = camera.toSchool(SCHOOL, SITE)
  const { eye, height, target, ground } = map.last()
  isNear(eye[1], SCHOOL.lat + 190 / METRES_PER_DEGREE)
  isNear(target[1], SCHOOL.lat - 1000 / METRES_PER_DEGREE)
  assert.deepEqual([height, ground], [420, 300])
  assert.ok(map.view().angle < NORMAL_VIEW)
  await map.happen('moveend')
  assert.equal(await trip, true)
  camera.toTown(OTHER)
  assert.equal(map.view().angle, NORMAL_VIEW)
})
test('at a school, buildings right in front of the eye are hidden, and come back after', async (t) => {
  const { map, camera } = setUp(t)
  camera.toSchool(SCHOOL, SITE)
  assert.equal(map.filters.at(-1)[0], '>')
  camera.toTown(OTHER)
  assert.equal(map.filters.at(-1), null)
})
test('at a school, goes higher when the hills load after it lands', async (t) => {
  const { map, camera } = setUp(t)
  const real = map.queryTerrainElevation
  map.queryTerrainElevation = () => null
  camera.toSchool(SCHOOL, SITE)
  assert.equal(map.last().height, 120)
  await map.happen('moveend')
  camera.fitGround()
  assert.equal(map.moves.length, 1, 'stays put while nothing has changed')
  map.queryTerrainElevation = real
  camera.fitGround()
  assert.equal(map.last().height, 420)
})
test('when the hills load late, the view rises with them, but not once someone has taken hold', async (t) => {
  const { map, camera, clock, land } = setUp(t)
  await land()
  camera.fitGround()
  await clock.pass(3000)
  isBetween(map.getCenterElevation(), 90, 101)
  await map.happen('mousedown')
  map.setCenterElevation(0)
  camera.fitGround()
  await clock.pass(3000)
  assert.equal(map.getCenterElevation(), 0)
})
test('plus and minus step the zoom and stop the slow turn', async (t) => {
  const { map, clock, camera, land } = setUp(t)
  await land()
  const zoom = map.getZoom()
  camera.zoomBy(1)
  isNear(map.getZoom(), zoom + 0.8)
  camera.zoomBy(-2)
  isNear(map.getZoom(), zoom - 0.8)
  const many = map.moves.length
  await clock.pass(1000)
  assert.equal(map.moves.length, many)
})
test('turns the Earth to face a place', (t) => {
  const { map, camera } = setUp(t)
  camera.face({ lon: -120, bearing: 12 })
  assert.deepEqual([map.last().center[0], map.last().bearing], [-120, 12])
})
test('with less motion turned on, it jumps there and then holds still', async (t) => {
  const { map, clock, camera } = setUp(t, { isStill: true })
  const trip = camera.toLandfill(SITE)
  await settle()
  await map.happen('idle')
  assert.equal(await trip, true)
  await camera.home()
  camera.zoomBy(1)
  await clock.pass(3000)
  assert.deepEqual(map.moves.map((m) => m.how), ['jumpTo', 'jumpTo', 'easeTo'])
  assert.equal(map.last().duration, 0)
})

for (const [name, width, left] of [['a laptop', 1080, 440], ['a phone', 390, 0]]) {
  test(`the whole 3 miles around a landfill fits in what is left of ${name}`, async (t) => {
    const { map, camera } = setUp(t, { isStill: true, page: { width } })
    await camera.wide(PLACE)
    const across = (2 * 4300 * 512 * 2 ** map.getZoom()) / (40_075_017 * Math.cos((PLACE.lat * Math.PI) / 180))
    assert.ok(across > 0 && across <= width - left, `${Math.round(across)} of ${width - left}`)
  })
}
