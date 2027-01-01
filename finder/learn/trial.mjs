import { chooseAndLearn, guessFrom } from './choose.mjs'
import { partOf, sidesOf, splitByState } from './folds.mjs'
import { plainGuesses } from './plain.mjs'

/**
 * The honest test. Whole states are hidden, everything is chosen and learned from the rest,
 * and only then are the hidden landfills guessed. Then the next states are hidden.
 */
export const GROUPS = 8
/** Keeps the seeds for choosing away from the seeds for testing. */
const CHOOSING = 1000

const place = (list, spots, values) => values.reduce((all, value, i) => all.with(spots[i], value), list)

export function runTrial(data, known, sets, seed) {
  const groupOf = splitByState(data.states, GROUPS, seed)
  const empty = new Array(data.rows.length).fill(null)
  return Array.from({ length: GROUPS }, (_, group) => sidesOf(groupOf, group)).reduce((so, sides) => {
    const learned = chooseAndLearn(partOf(data, sides.train), sets, CHOOSING * (seed + 1))
    const mine = sides.test.map((i) => guessFrom(learned, data.rows[i]))
    const isInside = sides.test.map((i, n) => data.targets[i] - mine[n] >= learned.range.low && data.targets[i] - mine[n] <= learned.range.high)
    const plain = plainGuesses(data, known, sides)
    return {
      guesses: { model: place(so.guesses.model ?? empty, sides.test, mine), ...Object.fromEntries(Object.entries(plain).map(([name, list]) => [name, place(so.guesses[name] ?? empty, sides.test, list)])) },
      inside: place(so.inside, sides.test, isInside),
      picked: [...so.picked, { set: learned.set.name, hold: learned.model.hold }],
    }
  }, { guesses: {}, inside: empty, picked: [] })
}
