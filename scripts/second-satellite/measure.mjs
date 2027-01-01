/** Finds the leak that best explains how methane moves with the wind over thousands of satellite passes. Two ways, each with how unsure it is. */
export const SIDE = 17
const CELLS = SIDE * SIDE
const CELL_KM = 5
const HEAD = 16
export const RECORD = HEAD + CELLS * 2
const MID = (SIDE - 1) / 2
export const EAST = Float64Array.from({ length: CELLS }, (_, i) => ((i % SIDE) - MID) * CELL_KM)
export const NORTH = Float64Array.from({ length: CELLS }, (_, i) => (MID - Math.floor(i / SIDE)) * CELL_KM)
/** One kilo of methane per square meter, spread through all the air above it, in parts per billion. */
const PPB_PER_KG = (28.96 / 16.04 / 10_330) * 1e9
const SECONDS = 3600

/** Wind in meters a second, distances in km, noise and ground in ppb. */
export const DEFAULTS = { fitWind: 1.5, blur: 3, widen: 0.25, longest: 42, noise: 12, ground: 4, clip: 50 }

const bell = (z) => Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI)
const under = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const p = bell(z) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p }

/** What a steady 1,000 kg an hour would add to each cell with this wind, in ppb. */
export function plume([u, v], { blur, widen, longest }) {
  const speed = Math.hypot(u, v)
  return EAST.map((e, i) => {
    const along = (e * u + NORTH[i] * v) / speed
    const side = (NORTH[i] * u - e * v) / speed
    const wide = Math.hypot(blur, widen * Math.max(0, along))
    const reach = under(along / blur) * under((longest - along) / blur)
    return (1000 / SECONDS / speed) * (bell(side / wide) / (wide * 1000)) * reach * PPB_PER_KG
  })
}

const cellsWhere = (test) => Array.from({ length: CELLS }, (_, i) => i).filter(test)
function choleskySolve(m, size, sides) {
  for (let j = 0; j < size; j += 1) {
    for (let k = 0; k < j; k += 1) { const f = m[j * size + k]; if (f) for (let i = j; i < size; i += 1) m[i * size + j] -= m[i * size + k] * f }
    const d = Math.sqrt(m[j * size + j])
    for (let i = j; i < size; i += 1) m[i * size + j] /= d
  }
  return sides.map((side) => {
    const x = Float64Array.from(side)
    for (let i = 0; i < size; i += 1) { for (let k = 0; k < i; k += 1) x[i] -= m[i * size + k] * x[k]; x[i] /= m[i * size + i] }
    for (let i = size - 1; i >= 0; i -= 1) { for (let k = i + 1; k < size; k += 1) x[i] -= m[k * size + i] * x[k]; x[i] /= m[i * size + i] }
    return x
  })
}

/** Takes a flat tilted sheet (level, east slope, north slope) out of the known cells. */
function flatten(at) {
  const n = at.length
  const base = [at.map(() => 1), at.map((i) => EAST[i] / 40), at.map((i) => NORTH[i] / 40)]
  const made = []
  for (const b of base) {
    const x = Float64Array.from(b)
    for (const q of made) { let d = 0; for (let i = 0; i < n; i += 1) d += q[i] * x[i]; for (let i = 0; i < n; i += 1) x[i] -= d * q[i] }
    let s = 0; for (let i = 0; i < n; i += 1) s += x[i] * x[i]
    s = Math.sqrt(s)
    if (s > 1e-6) made.push(x.map((v) => v / s))
  }
  return { sheets: made, clean: (values) => { const x = Float64Array.from(values); for (const q of made) { let d = 0; for (let i = 0; i < n; i += 1) d += q[i] * x[i]; for (let i = 0; i < n; i += 1) x[i] -= d * q[i] } return x } }
}

/** The leak that best explains how the methane moves when the wind turns. In kg an hour. */
export function followed(passes, p = DEFAULTS) {
  const used = passes.filter(({ wind }) => wind && Math.hypot(...wind) >= p.fitWind)
  if (used.length < 20) return { value: null, error: null, days: used.length }
  const square = new Float64Array(CELLS * CELLS)
  const [sideGas, sidePlume] = [new Float64Array(CELLS), new Float64Array(CELLS)]
  const cleaned = used.map(({ gas, wind }) => {
    const at = cellsWhere((i) => gas[i] > 0)
    const { sheets, clean } = flatten(at)
    const shape = plume(wind, p)
    const y = clean(clean(at.map((i) => gas[i])).map((v) => Math.max(-p.clip, Math.min(p.clip, v))))
    const k = clean(at.map((i) => shape[i]))
    at.forEach((i, a) => {
      square[i * CELLS + i] += 1
      sideGas[i] += y[a]; sidePlume[i] += k[a]
      const row = i * CELLS
      for (const q of sheets) { const f = q[a]; for (let b = 0; b <= a; b += 1) square[row + at[b]] -= f * q[b] }
    })
    return { at, clean, y, k }
  })
  const hold = (p.noise / p.ground) ** 2
  for (let i = 0; i < CELLS; i += 1) square[i * CELLS + i] += hold
  const [ground, still] = choleskySolve(square, CELLS, [sideGas, sidePlume])
  const parts = cleaned.map(({ at, clean, y, k }) => {
    const [g, s] = [clean(at.map((i) => ground[i])), clean(at.map((i) => still[i]))]
    let [top, low, size] = [0, 0, 0]
    /** Left side uses the plume with the ground taken out. That is what a ridge fit of both together works out to. */
    for (let a = 0; a < at.length; a += 1) { top += k[a] * (y[a] - g[a]); low += k[a] * (k[a] - s[a]); size += 1 }
    return { y, k, g, s, top, low, size }
  })
  const [top, low] = [parts.reduce((a, q) => a + q.top, 0), parts.reduce((a, q) => a + q.low, 0)]
  const value = top / low
  const spread = parts.reduce((all, { y, k, g, s }) => { let e = 0; for (let a = 0; a < y.length; a += 1) e += (k[a] - s[a]) * (y[a] - g[a] - value * (k[a] - s[a])); return all + e * e }, 0)
  return { value: value * 1000, error: (Math.sqrt(spread) / low) * 1000, days: used.length }
}

/** Same as followed, but a wide smooth source around the landfill gets its own amount, so a town or gas field is not counted as the landfill's. */
export function followedAlone(passes, p = DEFAULTS, townBlur = 15) {
  const used = passes.filter(({ wind }) => wind && Math.hypot(...wind) >= p.fitWind)
  if (used.length < 20) return { value: null, error: null, days: used.length }
  const square = new Float64Array(CELLS * CELLS)
  const sides = [0, 1, 2].map(() => new Float64Array(CELLS))
  const cleaned = used.map(({ gas, wind }) => {
    const at = cellsWhere((i) => gas[i] > 0)
    const { sheets, clean } = flatten(at)
    const [point, town] = [plume(wind, p), plume(wind, { ...p, blur: townBlur, longest: 60 })]
    const lists = [clean(clean(at.map((i) => gas[i])).map((v) => Math.max(-p.clip, Math.min(p.clip, v)))), clean(at.map((i) => point[i])), clean(at.map((i) => town[i]))]
    at.forEach((i, a) => {
      square[i * CELLS + i] += 1
      lists.forEach((l, n) => { sides[n][i] += l[a] })
      const row = i * CELLS
      for (const q of sheets) { const f = q[a]; for (let b = 0; b <= a; b += 1) square[row + at[b]] -= f * q[b] }
    })
    return { at, clean, lists }
  })
  const hold = (p.noise / p.ground) ** 2
  for (let i = 0; i < CELLS; i += 1) square[i * CELLS + i] += hold
  const maps = choleskySolve(square, CELLS, sides)
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]; return s }
  const parts = cleaned.map(({ at, clean, lists }) => {
    const free = lists.map((l, n) => { const g = clean(at.map((i) => maps[n][i])); return l.map((v, a) => v - g[a]) })
    return { lists, free, kk: [dot(lists[1], free[1]), dot(lists[1], free[2]), dot(lists[2], free[2])], ky: [dot(lists[1], free[0]), dot(lists[2], free[0])] }
  })
  const add = (f) => parts.reduce((s, q) => s + f(q), 0)
  const [a, b, d] = [0, 1, 2].map((n) => add((q) => q.kk[n]))
  const [y1, y2] = [0, 1].map((n) => add((q) => q.ky[n]))
  const det = a * d - b * b
  const [value, town] = [(d * y1 - b * y2) / det, (a * y2 - b * y1) / det]
  const spread = parts.reduce((s, { free }) => {
    const rest = free[0].map((v, i) => v - value * free[1][i] - town * free[2][i])
    return s + ((d * dot(free[1], rest) - b * dot(free[2], rest)) / det) ** 2
  }, 0)
  return { value: value * 1000, error: Math.sqrt(spread) * 1000, days: used.length, town: town * 1000 }
}
