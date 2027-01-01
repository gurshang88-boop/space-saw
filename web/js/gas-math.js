/** The numbers behind the gas. No drawing here, so it can be tested. */
export const PARTS = 7
const EARTH_M = 6371008.8
const WIND_PUSH = 26
const DEFAULT_WIND = { speed: 2, from: 0 }

/** The wind is named for where it comes from, so gas moves the opposite way. Metres east and north over one life. */
export function windPush(wind) {
  const { speed, from } = Number.isFinite(wind?.speed) && Number.isFinite(wind?.from) ? wind : DEFAULT_WIND
  const toward = ((from + 180) * Math.PI) / 180
  const push = WIND_PUSH * Math.min(Math.max(speed, 1), 9)
  return [Math.sin(toward) * push, Math.cos(toward) * push]
}

export const metresFrom = (origin, [lon, lat]) => [
  ((lon - origin.lon) * Math.PI * EARTH_M * Math.cos((origin.lat * Math.PI) / 180)) / 180,
  ((lat - origin.lat) * Math.PI * EARTH_M) / 180,
]

/** Deals puffs out to measured cells. A cell with twice the gas gets twice the puffs. */
export function dealPuffs(plumes, count, random = Math.random) {
  const cells = plumes.flatMap((plume) => {
    const total = plume.cells.reduce((sum, cell) => sum + cell[2], 0) || 1
    const weight = Math.max(plume.kg ?? 0, 1)
    return plume.cells.map(([lon, lat, amount]) => ({ lon, lat, step: plume.step, strength: amount, weight: (amount / total) * weight }))
  })
  const all = cells.reduce((sum, c) => sum + c.weight, 0)
  if (!all) return []
  let passed = 0
  const ends = cells.map((c) => (passed += c.weight / all))
  const cellAt = (roll) => {
    let [low, high] = [0, ends.length - 1]
    while (low < high) {
      const middle = (low + high) >> 1
      if (ends[middle] < roll) low = middle + 1
      else high = middle
    }
    return cells[low]
  }
  return Array.from({ length: count }, (_, i) => ({ cell: cellAt((i + random()) / count), jitter: [random() - 0.5, random() - 0.5], phase: random(), lane: random(), order: random() }))
}

/** Packs puffs for the graphics card: east, north, ground height, phase, lane, order, strength. */
export function packPuffs(puffs, origin, groundAt) {
  const heights = new Map()
  const packed = new Float32Array(puffs.length * PARTS)
  puffs.forEach(({ cell, jitter, phase, lane, order }, i) => {
    if (!heights.has(cell)) heights.set(cell, groundAt(cell))
    const [east, north] = metresFrom(origin, [cell.lon, cell.lat])
    packed.set([east + jitter[0] * cell.step, north + jitter[1] * cell.step, heights.get(cell), phase, lane, order, Math.sqrt(cell.strength)], i * PARTS)
  })
  return packed
}

/** 4x4 matrix times 4x4 matrix, column by column, in full precision. */
export function multiply(a, b) {
  return Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[k * 4 + (i % 4)] * b[Math.floor(i / 4) * 4 + k], 0))
}
