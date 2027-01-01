import { RESHUFFLES, LOW_QUANTILE, HIGH_QUANTILE, SEED } from './constants.mjs'

export const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length

export function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (sorted.length - 1) * q
  const below = Math.floor(at)
  const above = Math.min(below + 1, sorted.length - 1)
  return sorted[below] + (sorted[above] - sorted[below]) * (at - below)
}

/** A small repeatable random source (mulberry32), so the same data always gives the same answer. */
export function randomFrom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const bell = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())

/**
 * The average, plus how low and high it could be. Each reshuffle picks days at random
 * and nudges each one by its own measuring error.
 */
export function averageWithRange(days, { reshuffles = RESHUFFLES, seed = SEED } = {}) {
  const random = randomFrom(seed)
  const averages = Array.from({ length: reshuffles }, () =>
    mean(days.map(() => {
      const day = days[Math.floor(random() * days.length)]
      return Math.max(0, day.kg + day.sd * bell(random))
    })))
  return { mean: mean(days.map((d) => d.kg)), low: quantile(averages, LOW_QUANTILE), high: quantile(averages, HIGH_QUANTILE) }
}
