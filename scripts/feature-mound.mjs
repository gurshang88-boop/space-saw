import { mean, quantile } from '../finder/stats.mjs'

/** Finds the hill of trash by comparing the ground at two times. Hills made by nature do not grow, landfills do. */
export const HALF_KM = 2.5
export const ACROSS = 168
export const STEP_M = (2 * HALF_KM * 1000) / ACROSS
const KM_PER_DEGREE = 111.32
const M2_PER_HA = 10_000
const MILLION = 1e6
/** Ground has to be up at least this much to count, and at least twice as much as the two maps usually disagree farther out. */
const RISEN_M = 4
const OUTSIDE_M = 1800
const MOST_OUTSIDE = 0.85
const TIMES_USUAL = 2
/** The reported point is often the front gate, so the hill can be this far away. */
const REACH_M = 2000
const NEAR_M = 1000
const RING_M = [1500, 2400]
const NEAR_TOP = 0.95
const TOP = 0.98
const MIDDLE = 0.5
const LEAST_KNOWN = 0.9
/** Two maps this alike were drawn from the same survey, so they cannot say what changed in between. */
const SAME_M = 0.3
const SAME_SHARE = 0.95
const rad = (deg) => (deg * Math.PI) / 180

/** A square of spots 30 meters apart with the landfill's reported point in the middle, row by row from the north. */
export function spotsAround({ lat, lon }) {
  const [tall, wide] = [HALF_KM / KM_PER_DEGREE, HALF_KM / (KM_PER_DEGREE * Math.cos(rad(lat)))]
  const part = (i) => (2 * (i + 0.5)) / ACROSS - 1
  return Array.from({ length: ACROSS * ACROSS }, (_, i) => ({ lat: lat - tall * part(Math.floor(i / ACROSS)), lon: lon + wide * part(i % ACROSS) }))
}

/** How many meters each spot is from the middle. */
const FROM_MIDDLE = Array.from({ length: ACROSS * ACROSS }, (_, i) => STEP_M * Math.hypot(Math.floor(i / ACROSS) - (ACROSS - 1) / 2, (i % ACROSS) - (ACROSS - 1) / 2))
const pick = (values, isWanted) => values.filter((v, i) => Number.isFinite(v) && isWanted(FROM_MIDDLE[i]))
const inRing = (m) => m > RING_M[0] && m < RING_M[1]

const besides = (i) => [i % ACROSS ? i - 1 : -1, (i + 1) % ACROSS ? i + 1 : -1, i - ACROSS, i + ACROSS < ACROSS * ACROSS ? i + ACROSS : -1].filter((n) => n >= 0)
export const shrink = (mask) => mask.map((on, i) => on && besides(i).every((n) => mask[n]))
export const grow = (mask) => mask.map((on, i) => on || besides(i).some((n) => mask[n]))

/** Splits a mask into connected patches, each a list of spots. */
export function patchesOf(mask) {
  const seen = new Set()
  return mask.flatMap((on, start) => {
    if (!on || seen.has(start)) return []
    seen.add(start)
    const patch = [start]
    for (let at = 0; at < patch.length; at += 1) {
      const fresh = besides(patch[at]).filter((n) => mask[n] && !seen.has(n))
      fresh.forEach((n) => seen.add(n))
      patch.push(...fresh)
    }
    return [patch]
  })
}

const NOTHING = { patch: [], size: 0 }
/** The patch with the most in it, out of those that come close enough to the landfill. */
export const biggest = (patches, sizeOf, reach = REACH_M) => patches.filter((patch) => patch.some((i) => FROM_MIDDLE[i] <= reach))
  .map((patch) => ({ patch, size: sizeOf(patch) })).reduce((a, b) => (b.size > a.size ? b : a), NOTHING)

export const hectares = (patch) => (patch.length * STEP_M ** 2) / M2_PER_HA

/** Compares two ground maps, meters above sea level in both. In between landfills they agree to within a meter or so. */
export function risenGround(later, earlier) {
  const risen = later.map((height, i) => height - earlier[i])
  const known = risen.filter(Number.isFinite)
  const isSameSurvey = known.filter((m) => Math.abs(m) < SAME_M).length >= SAME_SHARE * known.length
  if (known.length < LEAST_KNOWN * risen.length || isSameSurvey) return null
  const usual = quantile(pick(risen, (m) => m > OUTSIDE_M), MOST_OUTSIDE)
  const mask = grow(shrink(risen.map((m) => m > Math.max(RISEN_M, TIMES_USUAL * usual))))
  const metersIn = (patch) => patch.reduce((sum, i) => sum + (Number.isFinite(risen[i]) ? risen[i] : 0), 0)
  const { patch, size } = biggest(patchesOf(mask), metersIn)
  return { hectares: hectares(patch), volume: (size * STEP_M ** 2) / MILLION, height: patch.length ? quantile(patch.map((i) => risen[i]).filter(Number.isFinite), NEAR_TOP) : 0 }
}

/** How high the top stands over the land around it, and how hilly that land is by itself. */
export function standing(heights) {
  const [near, ring] = [pick(heights, (m) => m <= NEAR_M), pick(heights, inRing)]
  if (!near.length || !ring.length) return { standsM: null, hillyM: null }
  const average = mean(ring)
  return { standsM: quantile(near, TOP) - quantile(ring, MIDDLE), hillyM: Math.sqrt(mean(ring.map((h) => (h - average) ** 2))) }
}

/** The biggest piece of bare ground by the landfill, and how bare the land farther out is, since deserts are bare everywhere. */
export function bareGround(kinds, bareKind) {
  if (kinds.filter((k) => k > 0).length < LEAST_KNOWN * kinds.length) return { bareHa: null, bareAround: null }
  const joined = shrink(grow(kinds.map((k) => k === bareKind)))
  const ring = pick(kinds, inRing)
  return { bareHa: hectares(biggest(patchesOf(joined), (p) => p.length, RING_M[0]).patch), bareAround: ring.filter((k) => k === bareKind).length / ring.length }
}
