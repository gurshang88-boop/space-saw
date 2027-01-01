import { quantile } from '../stats.mjs'

/** Puts every input on the same scale: 0 is the average landfill it learned from, 1 is a normal step above it. */
const MIDDLE = 0.5
/** Nothing counts as more than this many steps away, so one odd number cannot run off with a guess. */
const MOST_STEPS = 3

const total = (values) => values.reduce((sum, v) => sum + v, 0)

export function weightedMean(values, weights) {
  return total(values.map((v, i) => v * weights[i])) / total(weights)
}

/** Learned from the training landfills only. A missing number gets the middle one. */
export function learnScale(rows, weights) {
  return rows[0].map((_, column) => {
    const known = rows.map((r) => r[column]).filter((v) => v !== null)
    const middle = known.length ? quantile(known, MIDDLE) : 0
    const values = rows.map((r) => r[column] ?? middle)
    const mean = weightedMean(values, weights)
    const step = Math.sqrt(weightedMean(values.map((v) => (v - mean) ** 2), weights))
    return { middle, mean, step: step || 1 }
  })
}

export const toSteps = (row, scale) => row.map((value, i) => {
  const { middle, mean, step } = scale[i]
  return Math.max(-MOST_STEPS, Math.min(MOST_STEPS, ((value ?? middle) - mean) / step))
})
