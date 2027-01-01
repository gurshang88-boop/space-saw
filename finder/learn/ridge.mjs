import { learnScale, toSteps, weightedMean } from './scale.mjs'

/**
 * The model: a weighted sum of the inputs, held back so no single input gets a big say ("ridge regression").
 * It works on the logarithm of the gas, so being off by two times counts the same at a small landfill and a big one.
 */

/** Finds x in "matrix times x = side", for the kind of matrix made below (Cholesky's way). */
export function solve(matrix, side) {
  const size = side.length
  const lower = matrix.map(() => new Float64Array(size))
  for (let i = 0; i < size; i++) {
    for (let j = 0; j <= i; j++) {
      let left = matrix[i][j]
      for (let k = 0; k < j; k++) left -= lower[i][k] * lower[j][k]
      if (i === j && left <= 0) throw new Error('These inputs cannot be solved. Hold the model back more.')
      lower[i][j] = i === j ? Math.sqrt(left) : left / lower[j][j]
    }
  }
  const half = new Float64Array(size)
  for (let i = 0; i < size; i++) {
    let left = side[i]
    for (let k = 0; k < i; k++) left -= lower[i][k] * half[k]
    half[i] = left / lower[i][i]
  }
  const found = new Float64Array(size)
  for (let i = size - 1; i >= 0; i--) {
    let left = half[i]
    for (let k = i + 1; k < size; k++) left -= lower[k][i] * found[k]
    found[i] = left / lower[i][i]
  }
  return [...found]
}

/** Everything that stays the same however much the model is held back, so it is only worked out once. */
export function prepare(rows, targets, weights) {
  const scale = learnScale(rows, weights)
  const level = weightedMean(targets, weights)
  const steps = rows.map((row) => toSteps(row, scale))
  const add = (i, j) => steps.reduce((sum, s, n) => sum + weights[n] * s[i] * s[j], 0)
  const square = scale.map((_, i) => scale.map((__, j) => (j <= i ? add(i, j) : 0)))
  const side = scale.map((_, i) => steps.reduce((sum, s, n) => sum + weights[n] * s[i] * (targets[n] - level), 0))
  return { scale, level, square, side }
}

/** hold is how strongly the model is held back. Higher means closer to guessing the average every time. */
export function finish({ scale, level, square, side }, hold) {
  const held = square.map((line, i) => line.map((value, j) => (i === j ? value + hold : value)))
  return { scale, level, hold, pulls: solve(held, side) }
}

export const learn = ({ rows, targets, weights }, hold) => finish(prepare(rows, targets, weights), hold)

/** How far each input moved this guess up or down from the average landfill. */
export const pushesOf = (model, row) => toSteps(row, model.scale).map((step, i) => step * model.pulls[i])
export const guess = (model, row) => pushesOf(model, row).reduce((sum, push) => sum + push, model.level)
