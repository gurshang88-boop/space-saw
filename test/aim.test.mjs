import test from 'node:test'
import assert from 'node:assert/strict'
import { spotBetween, spreadOf, zoomThatFits } from '../web/js/aim.js'

const isNear = (got, want, room = 1e-6) => assert.ok(Math.abs(got - want) < room, `${got} should be ${want}`)
const SCREEN = { width: 390, height: 200 }

test('finds the middle of the gas, leaning toward where it is thickest', () => {
  const spread = spreadOf([{ cells: [[-80, 40, 1]] }, { cells: [[-80, 41, 3]] }])
  isNear(spread.lat, 40.75)
  isNear(spread.lon, -80)
})
test('measures how far the gas reaches, without counting one stray speck', () => {
  const close = Array.from({ length: 19 }, (_, i) => [-80, 40 + (i % 2 ? 0.001 : -0.001), 1])
  const { metres } = spreadOf([{ cells: [...close, [-80, 40.05, 0.01]] }])
  assert.ok(metres > 90 && metres < 180, `${metres}`)
})
test('no gas means nowhere to aim', () => {
  assert.equal(spreadOf([]), null)
  assert.equal(spreadOf([{ cells: [] }]), null)
})
test('looks closer to the gas than to the landfill, and never past the gas', () => {
  const { lon, lat } = spotBetween({ lon: 0, lat: 0 }, { lon: 1, lat: 2 })
  assert.ok(lon > 0.5 && lon < 1)
  isNear(lat / lon, 2)
})
test('gas that reaches twice as far is seen from one zoom level farther out', () => {
  isNear(zoomThatFits({ lat: 40, metres: 300 }, SCREEN, 60) - zoomThatFits({ lat: 40, metres: 600 }, SCREEN, 60), 1)
})
test('looking straight down needs more room than looking across', () => {
  assert.ok(zoomThatFits({ lat: 40, metres: 300 }, SCREEN, 0) < zoomThatFits({ lat: 40, metres: 300 }, SCREEN, 60))
})
test('the zoom it picks really fits: the gas is no wider than the screen', () => {
  const [lat, metres] = [40, 500]
  const zoom = zoomThatFits({ lat, metres }, { width: 400, height: 4000 }, 0)
  const pixelsPerMetre = (512 * 2 ** zoom) / (40_075_017 * Math.cos((lat * Math.PI) / 180))
  assert.ok(2 * metres * pixelsPerMetre <= 400 && 2 * metres * pixelsPerMetre > 300)
})
