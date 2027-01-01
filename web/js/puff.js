/** One small puff of gas that can be carried along the wind. It is drawn the same way as the measured gas. */
const METRES_PER_DEGREE = 111_195
const SPOTS = 6
const SPREAD_M = 14
const FAST = 9
const inDegrees = (radians) => (radians * 180) / Math.PI

export function createPuff(layer, groundAt) {
  let start = 0
  return {
    /** Smoke trails behind the way it is heading. The layer names a wind by where it comes from, and the trail blows backward. */
    start(landfill, toward) {
      const wide = METRES_PER_DEGREE * Math.cos((landfill.lat * Math.PI) / 180)
      const cells = Array.from({ length: SPOTS }, (_, i) => [landfill.lon + (Math.cos(i) * SPREAD_M) / wide, landfill.lat + (Math.sin(i) * SPREAD_M) / METRES_PER_DEGREE, 1])
      start = groundAt(landfill)
      layer.setShare(1)
      layer.show([{ kg: 1, step: SPREAD_M, wind: { speed: FAST, from: inDegrees(Math.atan2(...toward)) }, cells }], landfill)
    },
    moveTo: ([east, north], up) => layer.moveTo([east, north, up - start]),
    stop: () => layer.clear(),
  }
}
