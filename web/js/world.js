import { createCamera, homeView } from './camera.js'
import { loadFaster, paintCrisp, paintSize } from './crisp.js'
import { createCutLayer } from './cut-layer.js'
import { createEarly, isCareful } from './early.js'
import { createFader } from './fader.js'
import { createGasLayer } from './gas-layer.js'
import { tidyLabels } from './labels.js'
import { createLightsLayer } from './lights-layer.js'
import { createPaintLayer } from './paint-layer.js'
import { createPuff } from './puff.js'
import { createShapesLayer } from './shapes-layer.js'
import { createWindLayer } from './wind-layer.js'
import { towardOf } from './wind-math.js'
import { NOTHING, addLayers, guessPoints, nightPaint, only, ringAround, styleFor } from './world-style.js'

const HILLS = 1.5
const KM_PER_MILE = 1.609344
const MOST_PIXELS = 2
const FAR_AWAY = 1.1
const FARTHEST_ZOOM = 0.2
const STEEPEST = 85
const NAMED_SCHOOLS = 10
const DOT = '#ff6a00'
/** While the guesses are up, the measured ones step back. */
const QUIET_DOT = '#8a5a35'
/** How far out the ground is checked, in degrees. */
const HEIGHT_CHECKS = [0.012, 0.035]
const GROUND_CHECK_MS = 400
/** The flight waits this long at most for the ground it will land on. Most of the time it is already here. */
const HOLD_FLIGHT_MS = 700
/** One puff needs far fewer dots than a whole cloud. */
const PUFF = { id: 'puff', puffs: { big: 420, small: 300 }, big: 0.4 }
const MAP_PROBLEM = 'Part of the map could not load. The first visit to a place needs the internet.'

function createMap(container) {
  const { Map: WorldMap, AttributionControl } = window.maplibregl
  loadFaster(window.maplibregl)
  const { center, zoom } = homeView(window)
  const map = new WorldMap({
    container, style: styleFor(window.location.origin), center, zoom: Math.max(FARTHEST_ZOOM, zoom - FAR_AWAY), maxPitch: STEEPEST, minZoom: FARTHEST_ZOOM, attributionControl: false,
    pixelRatio: Math.min(window.devicePixelRatio, MOST_PIXELS), canvasContextAttributes: { antialias: true }, centerClampedToGround: false,
  })
  map.addControl(new AttributionControl({ compact: true, customAttribution: 'Gas: Carbon Mapper' }), 'top-right')
  // Credits start folded behind the "i" button, so they never sit on top of the words.
  map.once('load', () => map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
  return map
}

/** Names a dot when pointed at, and picks it when clicked. */
function listenToDots(map, pick, onPick) {
  const name = new window.maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'dot-name', offset: 14 })
  map.on('mousemove', 'near-dots', ({ features: [dot] }) => {
    map.getCanvas().style.cursor = 'pointer'
    pick(dot.properties.id)
    name.setLngLat(dot.geometry.coordinates).setText(dot.properties.name).addTo(map)
  })
  map.on('mouseleave', 'near-dots', () => {
    map.getCanvas().style.cursor = ''
    pick(null)
    name.remove()
  })
  map.on('click', 'near-dots', ({ features: [dot] }) => {
    name.remove()
    onPick(dot.properties.id)
  })
}

function schoolMarker(school, at, onSchool) {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'school'
  element.setAttribute('aria-label', `View from ${school.name}`)
  element.append(Object.assign(document.createElement('span'), { textContent: at < NAMED_SCHOOLS ? school.name : '' }))
  element.addEventListener('click', () => onSchool(school))
  return new window.maplibregl.Marker({ element, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat([school.lon, school.lat])
}

/** School pins, the ring, and which schools the wind is heading for. */
function createNeighborhood(map, lights) {
  let pins = []
  const tidy = () => { if (pins.length) tidyLabels(pins.map(({ pin }) => pin.getElement()), [...document.querySelectorAll('.view button, .dock, .names, .search')]) }
  map.on('move', tidy)
  map.on('idle', tidy)
  return {
    clear() {
      pins.forEach(({ pin }) => pin.remove())
      pins = []
      map.getSource('ring').setData(NOTHING)
      lights.hide()
    },
    show(landfill, near, onSchool) {
      map.getSource('ring').setData(ringAround(landfill, near.miles * KM_PER_MILE))
      lights.show(landfill, near)
      if (!pins.length) pins = near.schools.map((school, at) => ({ school, pin: schoolMarker(school, at, onSchool).addTo(map) }))
      tidy()
    },
    mark(inPath) {
      const hit = new Set(inPath.map((s) => s.name))
      pins.forEach(({ school, pin }) => pin.getElement().classList.toggle('hit', hit.has(school.name)))
    },
  }
}

/** A few ground heights around a place, as one short text. It changes when better hills load. */
function heightsAround(map, { lon, lat }) {
  const spots = [[0, 0], ...HEIGHT_CHECKS.flatMap((far) => [[far, 0], [-far, 0], [0, far], [0, -far]])]
  return spots.map(([east, north]) => Math.round(map.queryTerrainElevation([lon + east, lat + north]) ?? 0)).join()
}

/** The 3D world: globe, real ground, camera, gas, wind and lights. */
export function createWorld({ container, landfills, isStill, onPick, onProblem }) {
  const map = createMap(container)
  const layers = { lights: createLightsLayer({ isStill }), wind: createWindLayer({ isStill }), cut: createCutLayer({ isStill }), paint: createPaintLayer({ isStill }), shapes: createShapesLayer({ isStill }), gas: createGasLayer({ isStill }), puff: createGasLayer({ isStill, ...PUFF }) }
  const camera = createCamera(map, { isStill })
  const crispness = paintSize({ devicePixelRatio: window.devicePixelRatio, innerWidth: window.innerWidth, memory: navigator.deviceMemory })
  const neighborhood = createNeighborhood(map, layers.lights)
  const early = createEarly()
  const canLoadAhead = !isCareful(navigator.connection)
  /** Rings one landfill's dot in white. Null clears it. */
  const pick = (id) => ['picked', 'picked-guess'].forEach((layer) => { if (map.getLayer(layer)) map.setFilter(layer, only(id)) })
  /** Shows landfills nobody has measured, and hides the measured ones. An empty list puts things back. */
  function showGuesses(list) {
    map.getSource('guesses').setData(list.length ? guessPoints(list) : NOTHING)
    map.setPaintProperty('dots', 'circle-color', list.length ? QUIET_DOT : DOT)
  }
  const ready = new Promise((done) => {
    map.once('style.load', () => {
      addLayers(map, landfills, layers)
      listenToDots(map, pick, onPick)
      done()
    })
  })
  map.once('error', () => onProblem(MAP_PROBLEM))
  let [here, ground] = [null, '']
  // Hills load a moment after the camera lands. Everything that stands on them is lifted once, each time they change.
  setInterval(() => {
    if (!here || !map.getTerrain() || map.isMoving()) return
    camera.fitGround()
    const now = heightsAround(map, here)
    if (now === ground) return
    ground = now
    ;[layers.gas, layers.wind, layers.lights, layers.cut, layers.paint, layers.shapes].forEach((layer) => layer.fitGround())
  }, GROUND_CHECK_MS)

  /** 0 is daylight, 1 is night. */
  const paintNight = (dark) => Object.entries(nightPaint(dark)).forEach(([layer, paint]) => Object.entries(paint).forEach(([name, value]) => map.setPaintProperty(layer, name, value)))
  const setNight = createFader(paintNight, { isStill }).to
  function reveal(dark, lean) {
    setNight(dark)
    camera.leanIn(lean)
  }
  /** A dotted line on the ground between two places. An empty list takes it away. */
  const route = (places) => map.getSource('route').setData(places.length ? { type: 'Feature', geometry: { type: 'LineString', coordinates: places.map(({ lon, lat }) => [lon, lat]) }, properties: {} } : NOTHING)
  const groundAt = ({ lon, lat }) => map.queryTerrainElevation([lon, lat]) ?? 0
  const puff = createPuff(layers.puff, groundAt)
  function clear() {
    layers.gas.clear()
    layers.cut.stop()
    layers.paint.hide()
    layers.shapes.clear()
    puff.stop()
    route([])
    layers.wind.hide()
    layers.lights.pointWind(null)
    neighborhood.clear()
    showGuesses([])
    reveal(0, 0)
  }

  return {
    ready, map, camera, gas: layers.gas, cut: layers.cut, paint: layers.paint, shapes: layers.shapes, puff, route, groundAt, pick, showGuesses, reveal, setNight, clear, neighborhood,
    home() {
      here = null
      clear()
      map.setTerrain(null)
      return camera.home()
    },
    /** Turns the whole Earth toward one place. */
    face(place) {
      here = null
      clear()
      map.setTerrain(null)
      return camera.face(place)
    },
    /** Someone may go here next, so the ground there starts loading now. */
    maybe: (landfill) => { if (canLoadAhead) early.maybe(landfill) },
    surely: early.surely,
    async toLandfill(landfill) {
      const mine = here = landfill
      ground = ''
      early.surely(landfill)
      map.setTerrain({ source: 'ground', exaggeration: HILLS })
      paintCrisp(map, crispness)
      await early.ready(landfill, isStill ? 0 : HOLD_FLIGHT_MS)
      return mine === here && camera.toLandfill(landfill)
    },
    /** Shows the wind for one hour, and who is in its path. Null turns it off. */
    blow(landfill, hour, path = null) {
      if (!hour) layers.wind.hide()
      else layers.wind.show(landfill, hour)
      layers.lights.pointWind(path ? towardOf(hour.from) : null)
      neighborhood.mark(path?.schools ?? [])
    },
  }
}
