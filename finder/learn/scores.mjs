import { quantile } from '../stats.mjs'

/** How good a list of guesses is. Guesses and truths are both logarithms of kilos an hour. */
const MIDDLE = 0.5
export const QUARTER = 0.25
/** About as many landfills as a season of flights could check. */
export const CHECKED = 50

/** 2 means half the guesses are within two times of the truth, and half are farther off. */
export const typicalMiss = (guesses, truths) => Math.exp(quantile(guesses.map((g, i) => Math.abs(g - truths[i])), MIDDLE))

/** Places in line, 1 for the smallest. Ties share the middle of their places. */
export function ranksOf(values) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b])
  const ranks = new Array(values.length)
  for (let from = 0; from < order.length;) {
    let to = from
    while (to + 1 < order.length && values[order[to + 1]] === values[order[from]]) to++
    for (let i = from; i <= to; i++) ranks[order[i]] = (from + to) / 2 + 1
    from = to + 1
  }
  return ranks
}

/** 1 means both lists are in the same order, 0 means the order has nothing in common. */
export function rankMatch(guesses, truths) {
  const [a, b] = [ranksOf(guesses), ranksOf(truths)]
  const middle = (a.length + 1) / 2
  const sum = (left, right) => left.reduce((all, v, i) => all + (v - middle) * (right[i] - middle), 0)
  const size = Math.sqrt(sum(a, a) * sum(b, b))
  return size ? sum(a, b) / size : 0
}

/** Places of the highest values, highest first. */
export const topOf = (values, count) => values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b).slice(0, count)

/** Of the landfills guessed to be in the top quarter, how many really are. */
export function topQuarterRight(guesses, truths) {
  const count = Math.round(truths.length * QUARTER)
  const truly = new Set(topOf(truths, count))
  return topOf(guesses, count).filter((i) => truly.has(i)).length
}

/** The share of all the measured gas that sits at the landfills this list says to check first. */
export function foundBy(guesses, truths, count = CHECKED) {
  const kilos = truths.map(Math.exp)
  const all = kilos.reduce((a, b) => a + b, 0)
  return topOf(guesses, count).reduce((sum, i) => sum + kilos[i], 0) / all
}

export const scoreOf = (guesses, truths, count = CHECKED) => ({
  miss: typicalMiss(guesses, truths), rank: rankMatch(guesses, truths), top: topQuarterRight(guesses, truths), found: foundBy(guesses, truths, count),
})

/** What a list in random order scores on average. */
export const byLuck = (landfills, count = CHECKED) => ({ rank: 0, top: Math.round(landfills * QUARTER) * QUARTER, found: count / landfills })
