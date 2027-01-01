import { quantile } from '../stats.mjs'
import { toSteps } from './scale.mjs'

/** Finds landfills that look like nothing the model learned from. A guess for one of those should not be leaned on. */
const CLOSEST = 5
/** Farther out than this share of the landfills it learned from is too far. */
const USUAL = 0.95

const apart = (a, b) => Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length)
const farFrom = (steps, others) => {
  const nearest = others.map((other) => apart(steps, other)).sort((a, b) => a - b).slice(0, CLOSEST)
  return nearest.reduce((sum, v) => sum + v, 0) / nearest.length
}

/** Learns how far apart measured landfills usually are, and gives back a check for any other one. */
export function learnUsual(rows, scale) {
  const known = rows.map((row) => toSteps(row, scale))
  const limit = quantile(known.map((steps, i) => farFrom(steps, known.filter((_, j) => j !== i))), USUAL)
  return { limit, isUnlike: (row) => farFrom(toSteps(row, scale), known) > limit }
}
