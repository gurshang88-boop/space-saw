import { partOf } from './folds.mjs'
import { weightedMean } from './scale.mjs'

/** The guesses anyone could make without a computer that learns. The model is only worth keeping if it beats them. */

/** A straight line through the training landfills: guess = start + slope x value. */
function learnLine(values, { targets, weights }) {
  const [x, y] = [weightedMean(values, weights), weightedMean(targets, weights)]
  const spread = weightedMean(values.map((v) => (v - x) ** 2), weights)
  const slope = spread ? weightedMean(values.map((v, i) => (v - x) * (targets[i] - y)), weights) / spread : 0
  return (value) => y + slope * (value - x)
}

/** The measured gas is usually so many times the value. Learns how many. */
function learnTimes(values, { targets, weights }) {
  const times = weightedMean(targets.map((t, i) => t - values[i]), weights)
  return (value) => value + times
}

/**
 * Each one learns from the training landfills and gives back a way to guess.
 * reported and higher are logarithms of kilos an hour.
 */
export const PLAIN = {
  reported: { says: 'Same as reported', learn: () => ({ reported }) => reported },
  average: { says: 'Same as the average landfill', learn: ({ targets, weights }) => { const level = weightedMean(targets, weights); return () => level } },
  reportedTimes: { says: 'Reported times one number', learn: (data, known) => { const say = learnTimes(known.map((k) => k.reported), data); return ({ reported }) => say(reported) } },
  reportedLine: { says: 'A straight line on reported', learn: (data, known) => { const say = learnLine(known.map((k) => k.reported), data); return ({ reported }) => say(reported) } },
  higherTimes: { says: 'Higher of its two EPA answers, times one number', learn: (data, known) => { const say = learnTimes(known.map((k) => k.higher), data); return ({ higher }) => say(higher) } },
  madeTimes: { says: 'Gas its trash makes by EPA’s formula, times one number', learn: (data, known) => { const say = learnTimes(known.map((k) => k.made), data); return ({ made }) => say(made) } },
}

/** Guesses for the test landfills from every plain way, learned from the training landfills. */
export function plainGuesses(data, known, { train, test }) {
  const part = partOf(data, train)
  return Object.fromEntries(Object.entries(PLAIN).map(([name, { learn }]) => {
    const say = learn(part, train.map((i) => known[i]))
    return [name, test.map((i) => say(known[i]))]
  }))
}
