import { quantile } from '../stats.mjs'
import { partOf, sidesOf, splitByState } from './folds.mjs'
import { finish, guess, learn, prepare } from './ridge.mjs'

/** Picks which inputs to use and how strongly to hold the model back, by testing inside the training landfills only. */
export const HOLDS = [10, 30, 60, 100, 200, 400]
const GROUPS_INSIDE = 6
const ROUNDS_INSIDE = 2
/** The real number should land between the low and the high end 8 times out of 10. */
export const INSIDE = 0.8
const LOW_END = (1 - INSIDE) / 2

const withInputs = (data, places) => ({ ...data, rows: data.rows.map((row) => places.map((p) => row[p])) })

/** A guess for every landfill, each one from a model that never saw its state. One list for each way of holding back. */
export function heldOutGuesses(data, groupOf, holds) {
  const found = holds.map(() => new Array(data.rows.length))
  for (const group of new Set(groupOf)) {
    const { train, test } = sidesOf(groupOf, group)
    const { rows, targets, weights } = partOf(data, train)
    const ready = prepare(rows, targets, weights)
    holds.forEach((hold, h) => {
      const model = finish(ready, hold)
      test.forEach((i) => { found[h][i] = guess(model, data.rows[i]) })
    })
  }
  return found
}

const squaredMiss = (guesses, { targets, weights }) => guesses.reduce((sum, g, i) => sum + weights[i] * (g - targets[i]) ** 2, 0)

/** Every mix of inputs and holding back, with how far off it was on landfills it had not seen. Closest first. */
export function tryAll(data, sets, seed) {
  const splits = Array.from({ length: ROUNDS_INSIDE }, (_, round) => splitByState(data.states, GROUPS_INSIDE, seed + round))
  return sets.flatMap((set) => {
    const part = withInputs(data, set.places)
    const rounds = splits.map((groupOf) => heldOutGuesses(part, groupOf, HOLDS))
    return HOLDS.map((hold, h) => ({
      set, hold,
      missed: rounds.reduce((sum, round) => sum + squaredMiss(round[h], data), 0),
      errors: rounds.flatMap((round) => round[h].map((g, i) => data.targets[i] - g)),
    }))
  }).sort((a, b) => a.missed - b.missed)
}

/** The low and high ends come from how far off the held-out guesses were. */
export const rangeOf = (errors) => ({ low: quantile(errors, LOW_END), high: quantile(errors, 1 - LOW_END) })

/** Picks the best mix, then learns it from every landfill it was given. */
export function chooseAndLearn(data, sets, seed) {
  const [best] = tryAll(data, sets, seed)
  const model = learn(withInputs(data, best.set.places), best.hold)
  return { model, set: best.set, range: rangeOf(best.errors) }
}

const pick = (row, places) => places.map((p) => row[p])
export const guessFrom = ({ model, set }, row) => guess(model, pick(row, set.places))
