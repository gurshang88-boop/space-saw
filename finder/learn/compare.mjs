import { quantile, randomFrom } from '../stats.mjs'
import { CHECKED, scoreOf } from './scores.mjs'

/** Checks that a win was not just luck: score both lists again on many reshuffled sets of states. */
const RESHUFFLES = 2000
const SEED = 20261225
const [LOW, MIDDLE, HIGH] = [0.05, 0.5, 0.95]

const at = (list, places) => places.map((i) => list[i])
const share = (values) => values.filter((v) => v > 0).length / values.length

/**
 * How much better the first guesses are than the second. mine and theirs hold one list per split.
 * Above zero is always good: more gas found, a better order, a smaller miss.
 */
export function winOver(mine, theirs, truths, states, { checked = CHECKED, reshuffles = RESHUFFLES, seed = SEED } = {}) {
  const random = randomFrom(seed)
  const byState = [...Map.groupBy(states.map((_, i) => i), (i) => states[i]).values()]
  const wins = Array.from({ length: reshuffles }, (_, n) => {
    const places = byState.flatMap(() => byState[Math.floor(random() * byState.length)])
    const count = Math.round((places.length * checked) / truths.length)
    const [a, b] = [mine, theirs].map((lists) => scoreOf(at(lists[n % lists.length], places), at(truths, places), count))
    return { found: a.found - b.found, rank: a.rank - b.rank, miss: b.miss - a.miss }
  })
  return Object.fromEntries(['found', 'rank', 'miss'].map((name) => {
    const values = wins.map((w) => w[name])
    return [name, { low: quantile(values, LOW), middle: quantile(values, MIDDLE), high: quantile(values, HIGH), better: share(values) }]
  }))
}
