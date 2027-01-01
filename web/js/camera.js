import { spotBetween, zoomThatFits } from './aim.js'
import { LEAN } from './cut-math.js'
import { cardOnly, demoRoom, roomTaken, WIDE_SCREEN } from './room.js'

/** Moves the camera: trips between places, then a slow drift once it arrives. */
/** Looking down at the US, tipped back enough to see the curve of the Earth. */
const US = [-96, 38]
const HOME = { pitch: 38, bearing: 0 }
const BALL = { wide: 1.9, narrow: 2.3 }
const TOWN = { zoom: 11.4, pitch: 48, bearing: -20, duration: 4200 }
const CLOSE = { zoom: 14.9, pitch: 64, duration: 6000 }
const WIDE = { zoom: 12.35, pitch: 48, duration: 2800 }
/** The 3 miles around a landfill, a bit less because the circle may touch the edges. */
const NEIGHBORHOOD_M = 4300
/** Low enough that things look tall. */
const AROUND = { pitch: 62 }
const CLOSEST = 16.6
const FROM_ABOVE = { pitch: 0, bearing: 0, duration: 1500 }
const ABOVE_ZOOM = 15.1
const HOME_MS = 3200
const LEAN_IN = 0.45
const TURN_PER_SECOND = 1.6
const SWAY_DEGREES = 8
const SWAY_SECONDS = 22
const SETTLE_MS = 1800
const MOST_BACK = 1.4
const FIT_SPEED = 5
/** How fast the picture slides over to the gas. Slow, so it feels like part of the drift. */
const AIM_SPEED = 1.6
const LEAN_SPEED = 6
const WORLD_PIXELS = 512
const ZOOM_STEP = 0.8
const ZOOM_MS = 450
const METRES_PER_DEGREE = 111_195
/** At a school: stand this far behind it and this high, and look past it toward the landfill, a little zoomed in. */
const SCHOOL = { behind: 190, up: 120, ahead: 1000, duration: 5200, view: 27 }
export const NORMAL_VIEW = 36.87
/** Buildings this close to where we stand would fill the whole picture, so they are left out. */
const CLEAR_M = 420
const NEAR_ENOUGH_M = 4
/** The inside of a landfill is seen from low enough to look into the cut, swaying gently from side to side. */
const CUT = { pitch: LEAN, duration: 2600 }
const CUT_SWAY = { degrees: 6, seconds: 3.4 }
const LEND_MS = 2600

/** The zoom that makes the whole Earth this many pixels across. */
export const zoomForBall = (pixels, lat) => Math.log2((pixels * Math.PI * Math.cos((lat * Math.PI) / 180)) / WORLD_PIXELS)

/** The US on the curve of the Earth: beside the words on wide screens, above them on phones. */
export function homeView({ innerWidth: width, innerHeight: height }) {
  const isWide = width > WIDE_SCREEN
  return {
    ...HOME, center: US, zoom: zoomForBall(isWide ? height * BALL.wide : width * BALL.narrow, US[1]),
    padding: demoRoom() ?? { top: isWide ? Math.round(height * 0.12) : 0, right: 0, left: isWide ? Math.round(width * 0.39) : 0, bottom: isWide ? 0 : Math.round(height * 0.5) },
  }
}
/** Narrow screens step back a little, so the whole cloud still fits. */
const stepBack = () => Math.min(MOST_BACK, Math.max(0, Math.log2(WIDE_SCREEN / window.innerWidth))) * 0.75

/** How much of the screen is left for the picture. */
const freeRoom = () => {
  const { top, left, bottom } = roomTaken()
  return { width: Math.max(1, window.innerWidth - left), height: Math.max(1, window.innerHeight - top - bottom) }
}
/** Where to look at a landfill, and from how close, so all of its gas fits. Until the gas is known, that is the landfill itself. */
function viewOf(landfill, gas, { zoom, pitch, lean = 0 }) {
  const usual = zoom - stepBack()
  if (!gas) return { lon: landfill.lon, lat: landfill.lat, zoom: usual }
  return { ...spotBetween(landfill, gas), zoom: Math.min(usual, zoomThatFits(gas, freeRoom(), pitch) - lean) }
}
/** How close the whole neighborhood is seen from, so its circle fits next to the words. */
const wideZoom = ({ lat }, pitch) => Math.min(WIDE.zoom - stepBack(), zoomThatFits({ lat, metres: NEIGHBORHOOD_M }, freeRoom(), pitch))
const CLOSE_VIEW = { zoom: CLOSE.zoom, pitch: CLOSE.pitch, lean: LEAN_IN }
const TOP_VIEW = { zoom: ABOVE_ZOOM, pitch: 0 }

/** Where the slow drift has got to. The Earth sways so the US never turns out of sight. */
const swayAt = (seconds) => ({ center: US, bearing: HOME.bearing + SWAY_DEGREES * Math.sin(seconds / SWAY_SECONDS * 2) })

/** The point some metres from one place toward another. Negative goes the other way. */
export function stepToward(from, to, metres) {
  const wide = METRES_PER_DEGREE * Math.cos((from.lat * Math.PI) / 180)
  const [east, north] = [(to.lon - from.lon) * wide, (to.lat - from.lat) * METRES_PER_DEGREE]
  const far = Math.hypot(east, north) || 1
  return { lon: from.lon + ((east / far) * metres) / wide, lat: from.lat + ((north / far) * metres) / METRES_PER_DEGREE }
}
/** The spot on the ground right behind something in the air, so aiming there puts that thing in the middle of the picture. */
export function behind({ lon, lat }, { bearing, pitch, tall }) {
  const [back, turn] = [Math.tan((pitch * Math.PI) / 180) * tall, (bearing * Math.PI) / 180]
  return { lon: lon + (Math.sin(turn) * back) / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)), lat: lat + (Math.cos(turn) * back) / METRES_PER_DEGREE }
}

/** One small step from the space the words take now toward the space they will take. */
export const closer = (now, goal, share) => Object.fromEntries(Object.entries(goal).map(([side, size]) => [side, (now[side] ?? 0) + (size - (now[side] ?? 0)) * share]))

/** Keeps the picture moving a little, until someone takes hold of the map. */
function createDrift(map, isStill) {
  let [kind, started, before, lean, room, ground, goal, facing] = [null, 0, 0, 0, null, null, null, 0]
  /** One small step from where we look now toward where we should look. */
  function slide(passed) {
    const { lng, lat } = map.getCenter()
    const share = Math.min(1, passed * AIM_SPEED)
    return { center: [lng + (goal.lon - lng) * share, lat + (goal.lat - lat) * share], zoom: map.getZoom() + (goal.zoom + LEAN_IN * lean - map.getZoom()) * Math.min(1, passed * LEAN_SPEED) }
  }
  const height = (passed) => (ground === null ? {} : { elevation: map.getCenterElevation() + (ground - map.getCenterElevation()) * Math.min(1, passed * FIT_SPEED) })
  const padding = (passed) => (room ? { padding: closer(map.getPadding(), room, Math.min(1, passed * FIT_SPEED)) } : {})
  function turn(now) {
    const passed = Math.min(100, now - before) / 1000
    before = now
    if (kind === 'earth') map.jumpTo(swayAt((now - started) / 1000))
    if (kind === 'landfill') map.jumpTo({ bearing: map.getBearing() + TURN_PER_SECOND * passed, ...slide(passed), ...padding(passed), ...height(passed) })
    if (kind === 'wide') map.jumpTo({ bearing: map.getBearing() + TURN_PER_SECOND * 0.6 * passed, ...padding(passed), ...height(passed) })
    if (kind === 'cut') map.jumpTo({ bearing: facing + CUT_SWAY.degrees * Math.sin((now - started) / 1000 / CUT_SWAY.seconds), ...padding(passed), ...height(passed) })
    requestAnimationFrame(turn)
  }
  requestAnimationFrame(turn)
  return {
    start(next) {
      if (isStill) return
      kind = next
      facing = map.getBearing()
      started = performance.now()
    },
    stop() {
      kind = null
      ground = null
    },
    riseTo(metres) {
      ground = metres
      if (isStill || !kind) map.setCenterElevation(metres)
    },
    fitInto(next) {
      room = next
      if (isStill) map.jumpTo({ padding: next })
    },
    leanTo: (amount) => { lean = amount },
    /** Where the drift at a landfill should end up looking, and how close. */
    aimAt: (next) => { goal = next },
    lean: () => lean,
  }
}

export function createCamera(map, { isStill }) {
  const drift = createDrift(map, isStill)
  let trip = 0
  /** Where we are standing at a school, or null anywhere else. */
  let standing = null
  /** False once someone has taken hold of the map. */
  let isOurs = true
  /** The landfill we are close up at, or null anywhere else. */
  let close = null
  /** True while a ride moves the camera itself, frame by frame. */
  let isLent = false
  /** Where each landfill's gas is, once it has loaded. */
  let gas = { id: null, spread: null }
  const lookAt = (landfill, how = CLOSE_VIEW) => viewOf(landfill, gas.id === landfill.id ? gas.spread : null, how)
  const at = ({ lon, lat }) => [lon, lat]
  /** Hides the buildings right in front of the eye. Null brings them all back. */
  const clearAround = (eye) => { if (map.getLayer('buildings')) map.setFilter('buildings', eye && ['>', ['distance', { type: 'Point', coordinates: at(eye) }], CLEAR_M]) }
  const settle = () => Promise.race([map.once('idle'), new Promise((done) => setTimeout(done, SETTLE_MS))])

  /** Flies somewhere. Resolves false if a newer trip took over. */
  async function fly(target, how = 'flyTo') {
    const mine = ++trip
    ;[standing, isOurs, close, isLent] = [null, true, null, false]
    drift.stop()
    clearAround(target.stand ?? null)
    map.setVerticalFieldOfView(target.view ?? NORMAL_VIEW)
    if (isStill) map.jumpTo(target)
    else {
      map[how]({ curve: 1.5, essential: true, ...target })
      await map.once('moveend')
    }
    return mine === trip
  }
  // The moment someone takes hold of the map, it is theirs.
  ;['mousedown', 'touchstart', 'wheel'].forEach((kind) => map.on(kind, () => {
    drift.stop()
    ;[standing, isOurs, close, isLent] = [null, false, null, false]
  }))

  /** The gas loaded, or the words changed size, so look at the right spot again. */
  function lookAgain() {
    if (!close) return
    const { lon, lat, zoom } = lookAt(close)
    if (!isStill) return drift.aimAt({ lon, lat, zoom })
    const now = map.getCenter()
    if (now.lng !== lon || now.lat !== lat || map.getZoom() !== zoom) map.jumpTo({ center: [lon, lat], zoom })
  }
  function stayAt(landfill) {
    close = landfill
    lookAgain()
    drift.start('landfill')
  }

  return {
    async home() {
      if (await fly({ ...homeView(window), duration: HOME_MS })) drift.start('earth')
    },
    /** Turns the Earth so one place faces us. */
    face: ({ lon, bearing }) => fly({ ...homeView(window), center: [lon, US[1]], bearing, duration: HOME_MS }, 'easeTo'),
    toTown: (town) => fly({ ...TOWN, center: at(town), padding: roomTaken() }),
    async toLandfill(landfill) {
      const mine = trip + 1
      drift.leanTo(0)
      if (!(await fly({ ...CLOSE, zoom: lookAt(landfill).zoom, bearing: 25, center: at(lookAt(landfill)), padding: roomTaken() }))) return false
      await settle()
      if (mine !== trip) return false
      stayAt(landfill)
      return true
    },
    async back(landfill) {
      const view = lookAt(landfill)
      if (await fly({ ...CLOSE, zoom: view.zoom + LEAN_IN * drift.lean(), duration: WIDE.duration, bearing: map.getBearing(), center: at(view), padding: roomTaken() })) stayAt(landfill)
    },
    async wide(landfill) {
      if (await fly({ ...WIDE, zoom: wideZoom(landfill, WIDE.pitch), bearing: map.getBearing(), center: at(landfill), padding: roomTaken() })) drift.start('wide')
    },
    /** Fits a circle of ground this many metres wide each way. A high pitch looks across it, and 0 looks straight down. */
    async around(place, metres, { pitch = AROUND.pitch, bearing = map.getBearing(), duration = WIDE.duration, tall = 0 } = {}) {
      const isThere = await fly({ pitch, bearing, duration, zoom: Math.min(CLOSEST, zoomThatFits({ lat: place.lat, metres }, freeRoom(), pitch)), center: at(behind(place, { bearing, pitch, tall })), padding: roomTaken() }, 'easeTo')
      if (isThere && pitch) drift.start('wide')
      return isThere
    },
    /** Faces the cut in the ground from the side where the most shows. */
    async toCut({ bearing, zoom, center }) {
      if (await fly({ ...CUT, zoom, bearing, center, padding: roomTaken() }, 'easeTo')) drift.start('cut')
    },
    /** Flies to a first spot, then hands the camera over. look() does nothing once someone else has it. */
    async lend(first) {
      const optionsFor = ({ eye, up, target, targetUp }) => ({ ...map.calculateCameraOptionsFromTo(at(eye), up, at(target), targetUp), padding: cardOnly() })
      if (!(await fly({ ...optionsFor(first), duration: LEND_MS }, 'easeTo'))) return null
      const mine = trip
      isLent = isOurs
      return { look: (next) => { if (isLent && mine === trip) map.jumpTo(optionsFor(next)) } }
    },
    room: freeRoom,
    /** Straight down, north up, like a map. */
    above(place, isWide) {
      const view = isWide ? { ...place, zoom: wideZoom(place, 0) } : lookAt(place, TOP_VIEW)
      return fly({ ...FROM_ABOVE, zoom: view.zoom, center: at(view), padding: roomTaken() }, 'easeTo')
    },
    /** Tells the camera where a landfill's gas is, so it all stays in the picture. */
    aimAt(landfill, spread) {
      gas = { id: landfill.id, spread }
      lookAgain()
    },
    /** Drops to a school and looks at the landfill from there. */
    async toSchool(school, landfill) {
      const [eye, target] = [stepToward(school, landfill, -SCHOOL.behind), stepToward(school, landfill, SCHOOL.ahead)]
      const ground = (place) => map.queryTerrainElevation(at(place)) ?? 0
      const height = () => Math.max(ground(eye), ground(school)) + SCHOOL.up
      async function stand(duration) {
        const up = height()
        const isThere = await fly({ ...map.calculateCameraOptionsFromTo(at(eye), up, at(target), ground(target)), padding: cardOnly(), duration, view: SCHOOL.view, stand: eye })
        if (isThere) standing = { up, height, again: () => stand(WIDE.duration) }
        return isThere
      }
      return stand(SCHOOL.duration)
    },
    /** Hills can load after we land. This lifts us back above them, unless someone has taken hold of the map. */
    fitGround() {
      if (isLent) return
      if (!standing && isOurs) {
        const ground = map.queryTerrainElevation(map.getCenter()) ?? 0
        if (Math.abs(ground - map.getCenterElevation()) > NEAR_ENOUGH_M) drift.riseTo(ground)
      }
      if (!standing || Math.abs(standing.height() - standing.up) < NEAR_ENOUGH_M) return
      const { again } = standing
      standing = null
      again()
    },
    zoomBy(steps) {
      drift.stop()
      isLent = false
      map.easeTo({ zoom: map.getZoom() + steps * ZOOM_STEP, duration: isStill ? 0 : ZOOM_MS })
    },
    /** The words changed size, so slide the picture to stay in the middle of what is left. */
    fit() {
      drift.fitInto(roomTaken())
      lookAgain()
    },
    /** 0 is where it landed, 1 is leaning all the way in. */
    leanIn: (amount) => drift.leanTo(amount),
  }
}
