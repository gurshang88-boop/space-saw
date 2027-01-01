/** The numbers behind the cut in the ground. No drawing here, so it can be tested. */
export const ACROSS = 64
export const DEEP = 24
const CORNERS = 4
/** How far the cut reaches, in metres: half its width, half its length toward us, and how deep the floor is at the least. */
const SIZE = { wide: { half: 330, toward: 130 }, tall: { half: 175, toward: 130 } }
const TOWARD = { least: 80, most: 190 }
const FLOOR = { under: 40, wall: 165 }
/** The camera leans this far. Straight down is 0. */
export const LEAN = 62
/** Room over the ground for the gas that gets out. */
const HEADROOM_M = 75
const TURNS = 24
/** How much of the free screen the cut may fill, side to side and up and down. */
const FILLS = { across: 0.94, up: 0.96 }
const LOOK_STEPS = 120
const EARTH_AROUND_M = 40_075_017
const WORLD_PIXELS = 512
const PIPES = { few: 3, many: { wide: 6, tall: 4 }, perWell: 70 }
const PIPE_EDGE = 0.78
const MIDDLE = 0.5
const rad = (degrees) => (degrees * Math.PI) / 180

export const sizeFor = ({ width, height }) => (width > height ? SIZE.wide : SIZE.tall)

/** Steps right and away from us, turned into metres east and north, for someone facing this way. */
export const turned = (bearing, [right, away]) => {
  const [sin, cos] = [Math.sin(rad(bearing)), Math.cos(rad(bearing))]
  return [right * cos + away * sin, away * cos - right * sin]
}

/** Which way to face so the ground behind the cut is highest over the ground in front. Then the most inside shows. */
export function bestBearing(heightAt, size) {
  const rows = [-0.8, 0, 0.8].map((share) => share * size.half)
  const rise = (bearing) => rows.reduce((sum, right) => sum + heightAt(turned(bearing, [right, size.toward])) - heightAt(turned(bearing, [right, -size.toward])), 0)
  return Array.from({ length: TURNS }, (_, i) => (i * 360) / TURNS).reduce((best, bearing) => (rise(bearing) > rise(best) + 1 ? bearing : best), 0)
}

/** Ground heights over the cut, front row first, and where its floor is. */
export function measureCut(heightAt, size, bearing) {
  const heights = Float32Array.from({ length: (ACROSS + 1) * (DEEP + 1) }, (_, i) => {
    const [column, row] = [i % (ACROSS + 1), Math.floor(i / (ACROSS + 1))]
    return heightAt(turned(bearing, [(column / ACROSS - MIDDLE) * 2 * size.half, (row / DEEP - MIDDLE) * 2 * size.toward]))
  })
  const back = heights.slice(-(ACROSS + 1))
  const behind = back.reduce((sum, height) => sum + height, 0) / back.length
  return { heights, floor: Math.min(heights.reduce((a, b) => Math.min(a, b)) - FLOOR.under, behind - FLOOR.wall) }
}

/** Cuts just far enough toward us that the whole wall shows, floor and all, and no farther. */
export function fitToward(heightAt, size, bearing) {
  const { heights, floor } = measureCut(heightAt, size, bearing)
  const mean = (list) => list.reduce((sum, height) => sum + height, 0) / list.length
  const [front, back] = [mean(heights.slice(0, ACROSS + 1)), mean(heights.slice(-(ACROSS + 1)))]
  const hidden = back - floor - Math.max(0, back - front)
  return { ...size, toward: Math.min(TOWARD.most, Math.max(TOWARD.least, (hidden * Math.tan(rad(LEAN))) / 2)) }
}

/** Where to look and how close, so all of the cut fits with room over it for the gas. */
export function frameCut({ lat }, heightAt, size, bearing, { width, height }) {
  const { heights } = measureCut(heightAt, size, bearing)
  const [flat, tall] = [Math.cos(rad(LEAN)), Math.sin(rad(LEAN))]
  const up = (away, ground) => away * flat + ground * tall
  const [low, high] = [up(-size.toward, heights.slice(0, ACROSS + 1).reduce((a, b) => Math.min(a, b))), up(size.toward, heights.slice(-(ACROSS + 1)).reduce((a, b) => Math.max(a, b)) + HEADROOM_M)]
  const pixelsPerMetre = Math.min((FILLS.across * width) / (2 * size.half), (FILLS.up * height) / (high - low))
  const off = (away) => Math.abs(up(away, heightAt(turned(bearing, [0, away]))) - (low + high) / 2)
  const spots = Array.from({ length: LOOK_STEPS }, (_, i) => (i / LOOK_STEPS - MIDDLE) * 6 * size.toward)
  return { zoom: Math.log2((pixelsPerMetre * EARTH_AROUND_M * Math.cos(rad(lat))) / WORLD_PIXELS), center: turned(bearing, [0, spots.reduce((best, away) => (off(away) < off(best) ? away : best))]) }
}

/** Two triangles for every square of the grid, as steps from 0 to 1 across and away. */
export function gridShape() {
  const corners = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]
  return Float32Array.from(Array.from({ length: ACROSS * DEEP }, (_, i) => [i % ACROSS, Math.floor(i / ACROSS)]).flatMap(([column, row]) => corners.flatMap(([x, y]) => [(column + x) / ACROSS, (row + y) / DEEP])))
}

/** Where to draw pipes, as shares of the width from -1 to 1. A few stand in for all of them. None when there are none. */
export function pipeSpots(wells, isTall = false) {
  if (!wells) return []
  const shown = Math.min(isTall ? PIPES.many.tall : PIPES.many.wide, Math.max(PIPES.few, Math.round(wells / PIPES.perWell)))
  return Array.from({ length: shown }, (_, i) => -PIPE_EDGE + (2 * PIPE_EDGE * i) / (shown - 1))
}

/** Where the camera is, worked out from the matrix it draws with: the one spot that lands nowhere on screen. */
export function eyeOf(m) {
  const rows = [0, 1, 3].map((row) => [m[row], m[CORNERS + row], m[2 * CORNERS + row], -m[3 * CORNERS + row]])
  const det = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  const swap = (at) => rows.map((row) => row.slice(0, 3).map((value, i) => (i === at ? row[3] : value)))
  const whole = det(...rows)
  return [0, 1, 2].map((at) => det(...swap(at)) / whole)
}
