import assert from 'node:assert/strict'
import test from 'node:test'
import { loadFaster, paintCrisp, paintSize } from '../web/js/crisp.js'
import { addLayers, nightPaint, styleFor } from '../web/js/world-style.js'

/** The kinds of layer the map paints onto the ground. Everything else is drawn on top of it. */
const ON_THE_GROUND = new Set(['background', 'fill', 'line', 'raster', 'hillshade', 'color-relief'])
const LAPTOP = { devicePixelRatio: 2, innerWidth: 1440, memory: 8 }

function fakeMap({ size = 2, freed = [] } = {}) {
  class Store {
    constructor(painter, terrain) { Object.assign(this, { size: terrain.qualityFactor, isGone: false }) }
    destruct() { this.isGone = true }
  }
  const terrain = { qualityFactor: size, tileManager: { freeRtt: () => freed.push('all') } }
  const map = { terrain, painter: {} }
  map.painter.renderToTexture = new Store(map.painter, terrain)
  return map
}

test('a sharp laptop screen gets bigger painting, and phones and small computers keep the normal size', () => {
  assert.equal(paintSize(LAPTOP), 3)
  assert.equal(paintSize({ ...LAPTOP, innerWidth: 390 }), 2)
  assert.equal(paintSize({ ...LAPTOP, memory: 2 }), 2)
  assert.equal(paintSize({ ...LAPTOP, devicePixelRatio: 1 }), 2)
  assert.equal(paintSize({ devicePixelRatio: 2, innerWidth: 1440 }), 3)
})
test('swaps in the bigger store, throws the old one away, and forgets what was painted in it', () => {
  const freed = []
  const map = fakeMap({ freed })
  const old = map.painter.renderToTexture
  assert.equal(paintCrisp(map, 3), true)
  assert.deepEqual([map.painter.renderToTexture.size, old.isGone, freed.length], [3, true, 1])
})
test('does nothing when the size is already right, the hills are off, or the library changed inside', () => {
  assert.equal(paintCrisp(fakeMap({ size: 3 }), 3), false)
  assert.equal(paintCrisp({ terrain: null, painter: {} }, 3), false)
  assert.equal(paintCrisp({ terrain: {}, painter: { renderToTexture: {} } }, 3), false)
})
test('asks for more pieces at once', () => {
  let most = 0
  loadFaster({ setMaxParallelImageRequests: (count) => { most = count } })
  assert.ok(most > 16)
})
test('everything painted on the ground comes before anything drawn on top, or the map repaints it all every frame', () => {
  const order = styleFor('http://localhost').layers.map(({ id, type }) => ({ id, type }))
  const map = {
    addSource: () => {},
    addLayer({ id, type }, before) {
      const at = before ? order.findIndex((layer) => layer.id === before) : order.length
      assert.ok(at >= 0, `${before} is not on the map`)
      order.splice(at, 0, { id, type })
    },
  }
  const own = Object.fromEntries(['lights', 'paint', 'wind', 'cut', 'shapes', 'gas', 'puff'].map((id) => [id, { id, type: 'custom' }]))
  addLayers(map, [], own)
  const firstOnTop = order.findIndex(({ type }) => !ON_THE_GROUND.has(type))
  assert.deepEqual(order.slice(firstOnTop).filter(({ type }) => ON_THE_GROUND.has(type)), [])
  assert.ok(order.some(({ id }) => id === 'ring') && order.some(({ id }) => id === 'route'))
})
test('daylight looks the same before and after a night view', () => {
  const { paint } = styleFor('http://localhost').layers.find(({ id }) => id === 'sharp')
  const { photo } = nightPaint(0)
  assert.deepEqual([photo['raster-contrast'], photo['raster-saturation'], photo['raster-brightness-max']], [paint['raster-contrast'], paint['raster-saturation'], 1])
})
