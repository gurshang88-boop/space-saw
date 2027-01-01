import { PLAIN } from './plain.mjs'
import { CHECKED, QUARTER, byLuck, foundBy, scoreOf } from './scores.mjs'

/** Turns many test runs into a few numbers with a spread. */
const MODEL = 'model'
const MEASURES = ['found', 'top', 'rank', 'miss']
const NAMES = { [MODEL]: 'Our model', ...Object.fromEntries(Object.entries(PLAIN).map(([name, { says }]) => [name, says])) }

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length
const spreadOf = (values) => ({ mean: mean(values), low: Math.min(...values), high: Math.max(...values) })

/** The average landfill has one guess for everybody, so its order is luck. */
const fairly = (name, score, landfills, count) => (name === 'average' ? { ...score, ...byLuck(landfills, count) } : score)

/** Every way of guessing, scored on every split: the average score, and the worst and best split. */
export function summarize(trials, truths) {
  return Object.keys(trials[0].guesses).map((name) => {
    const scores = trials.map((t) => fairly(name, scoreOf(t.guesses[name], truths), truths.length))
    return { name, says: NAMES[name], ...Object.fromEntries(MEASURES.map((m) => [m, spreadOf(scores.map((s) => s[m]))])) }
  })
}

/** The same scores for one list of landfills that was guessed once. The share that gets checked stays the same as in the main test. */
export function scoreOnce(guesses, truths, checked) {
  const rows = Object.entries(guesses).map(([name, list]) => ({ name, says: NAMES[name], ...fairly(name, scoreOf(list, truths, checked), truths.length, checked) }))
  return { landfills: truths.length, checked, quarter: Math.round(truths.length * QUARTER), rows, luck: byLuck(truths.length, checked), perfect: foundBy(truths, truths, checked) }
}

export const sameShare = (landfills, of) => Math.round((landfills * CHECKED) / of)
export const insideShare = (trials) => spreadOf(trials.map((t) => t.inside.filter(Boolean).length / t.inside.length))

/** Worth keeping only if it beats both plain guesses in every split, and the win in gas found is not just luck. */
export function isWorthKeeping(rows, win) {
  const [model, ...plain] = [MODEL, 'reported', 'average'].map((name) => rows.find((r) => r.name === name))
  return win.found.low > 0 && plain.every((p) => model.found.low > p.found.high && model.rank.low > p.rank.high && model.miss.high < p.miss.low)
}
