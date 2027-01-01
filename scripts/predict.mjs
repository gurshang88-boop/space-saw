import { readFile, writeFile } from 'node:fs/promises'
import { fairReport, kgPerHour } from '../finder/gap.mjs'
import { matchToLandfills } from '../finder/match.mjs'
import { sayName, sayTown } from '../finder/names.mjs'
import { quantile } from '../finder/stats.mjs'
import { chooseAndLearn, guessFrom, tryAll } from '../finder/learn/choose.mjs'
import { winOver } from '../finder/learn/compare.mjs'
import { INPUTS, SETS, addUpListed } from '../finder/learn/inputs.mjs'
import { canList, everyOther, guessAll, shortList } from '../finder/learn/next.mjs'
import { PLAIN } from '../finder/learn/plain.mjs'
import { STANDS_OUT } from '../finder/learn/reasons.mjs'
import { CHECKED, byLuck, foundBy, rankMatch } from '../finder/learn/scores.mjs'
import { readSheet } from '../finder/learn/sheet.mjs'
import { howTested, scoreWords, storyOf } from '../finder/learn/story.mjs'
import { insideShare, isWorthKeeping, sameShare, scoreOnce, summarize } from '../finder/learn/summary.mjs'
import { joinAll, learningData, marksAt } from '../finder/learn/table.mjs'
import { runTrial } from '../finder/learn/trial.mjs'
import { load, loadIfThere, loadRaw, save } from './files.mjs'

/**
 * Learns from the landfills that were measured, tests itself on ones it has not seen, and guesses the rest.
 * Everything is learned again on each run, from the saved data, with no internet. The same data always gives the same numbers.
 */
const SPLITS = 10
const FINAL_SEED = 7
const MIDDLE = 0.5
const DIGITS = 4
const ENOUGH_TO_TEST = 20
const SHORTHAND = /\b[A-Z]{4,}\b/

const tidy = (value) => (typeof value === 'number' ? Number(value.toPrecision(DIGITS)) : value)
const tidyAll = (value) => (Array.isArray(value) ? value.map(tidyAll) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, tidyAll(v)])) : tidy(value))
/** One landfill per line keeps the file small and easy to compare. */
const lines = (list) => `[\n${list.map((item) => JSON.stringify(item)).join(',\n')}\n]`

async function loadAll() {
  const list = new URL('../data/more/lmop-landfills.xlsx', import.meta.url)
  const [raw, world, features, sites, pipes, names, bytes, people, nasa, second] = await Promise.all([
    loadRaw(), load('web/data/world.json'), load('data/features.json'), load('data/more/epa-landfills.json'), load('data/more/epa-gas-systems.json'),
    load('data/names.json'), readFile(list), loadIfThere('data/near-others.json'), load('data/more/emit-plumes.json'), load('data/second-satellite.json'),
  ])
  return { raw, dumps: world.dumps, features: features.rows, sites, pipes, names, listed: addUpListed(readSheet(bytes, 'LMOP Database')), people: people?.landfills ?? {}, nasa, second: second.landfills }
}

/**
 * Landfills whose gas was missed at first, because the gas reports put them at the wrong spot. The model was finished before
 * anyone knew about these, so they make a second test: learn without them, then guess them.
 */
function missedOnes({ raw, dumps }) {
  const onlyReports = raw.landfills.map(({ spots, ...l }) => ({ ...l, lat: spots[0].lat, lon: spots[0].lon }))
  const found = new Set(matchToLandfills({ ...raw, landfills: onlyReports }).map((m) => m.landfill.id))
  const moved = new Map(raw.landfills.filter((l) => l.movedKm).map((l) => [l.id, l.movedKm]))
  return dumps.filter((d) => moved.has(d.id) && !found.has(d.id)).map((d) => ({ ...d, movedKm: moved.get(d.id) }))
}

const asMeasured = (d) => ({ id: d.id, state: d.state, kg: d.seen.kg, reportedKg: d.reported.kg, days: d.daysChecked })

/** The second test: learn from the others only, then guess the ones that were missed. */
function testOnMissed(missed, table, others) {
  if (missed.length < ENOUGH_TO_TEST) return null
  const first = learningData(others.map(asMeasured), table)
  const learned = chooseAndLearn(first.data, SETS, FINAL_SEED)
  const { data, known } = learningData(missed.map(asMeasured), table)
  const plain = Object.fromEntries(Object.entries(PLAIN).map(([name, { learn }]) => [name, known.map(learn(first.data, first.known))]))
  const model = data.rows.map((row) => guessFrom(learned, row))
  const isInside = data.targets.map((t, i) => t - model[i] >= learned.range.low && t - model[i] <= learned.range.high)
  const checked = sameShare(missed.length, first.data.rows.length)
  const wins = Object.fromEntries(['reported', 'higherTimes'].map((name) => [name, winOver([model], [plain[name]], data.targets, data.states, { checked })]))
  return { ...scoreOnce({ model, ...plain }, data.targets, checked), learnedFrom: others.length, inside: isInside.filter(Boolean).length, wins }
}

/**
 * Measured from space by GHGSat in 2023 and 2024, in a study NASA lists (ntrs.nasa.gov/citations/20240015756).
 * Our gas readings do not include that company, so places like this have to be taken off by hand.
 */
const MEASURED_ELSEWHERE = new Set([1002683])

/** How the landfills it learned from differ from the rest, input by input. */
function compareInputs(table, learnedIds) {
  const middle = (rows, i) => quantile(rows.map(({ row }) => row[i]).filter((v) => v !== null), MIDDLE)
  const [measured, others] = [table.filter((t) => learnedIds.has(t.id)), table.filter((t) => !learnedIds.has(t.id))]
  return INPUTS.map(({ name, says }, i) => ({ name, says, measured: middle(measured, i), others: middle(others, i) }))
}

const describeModel = ({ model, set, range }) => ({
  inputs: set.name, hold: model.hold, level: model.level, range,
  pulls: set.places.map((p, i) => ({ name: INPUTS[p].name, says: INPUTS[p].says, pull: model.pulls[i], ...model.scale[i] })),
})

const all = await loadAll()
const table = joinAll({ ...all, landfills: all.raw.landfills })
const { data, known } = learningData(all.dumps.map(asMeasured), table)
const truths = data.targets

const trials = Array.from({ length: SPLITS }, (_, seed) => runTrial(data, known, SETS, seed))
const rows = summarize(trials, truths)
const listsOf = (name) => trials.map((t) => t.guesses[name])
const wins = Object.fromEntries(['reported', 'reportedTimes', 'higherTimes', 'madeTimes'].map((name) => [name, winOver(listsOf('model'), listsOf(name), truths, data.states)]))
const inside = insideShare(trials)

const learned = chooseAndLearn(data, SETS, FINAL_SEED)
const missed = missedOnes(all)
const missedIds = new Set(missed.map((d) => d.id))
const blind = testOnMissed(missed, table, all.dumps.filter((d) => !missedIds.has(d.id)))
const learnedIds = new Set(all.dumps.map((d) => d.id))
const readings = [...all.raw.plumes, ...all.raw.sources, ...all.nasa]
const guesses = guessAll(learned, table.filter((t) => !learnedIds.has(t.id) && !MEASURED_ELSEWHERE.has(t.id)), data.rows, { readings, typical: marksAt(table, MIDDLE), marks: marksAt(table, STANDS_OUT) })
const neverMeasured = guesses.filter((g) => !g.isMeasured)

/**
 * A check nobody could have tuned for: landfills with no public measurement, looked at by a separate satellite.
 * How many times the average gas it sees at our first picks, and at the first ones going by the reports.
 */
function checkWithSecond(listed) {
  const known = listed.filter((g) => all.second[g.id]).map((g) => ({ guess: g.kg, reported: kgPerHour(fairReport(g.landfill).tonnes), seen: all.second[g.id].kg }))
  const average = (list) => list.reduce((sum, g) => sum + g.seen, 0) / list.length
  const times = (by) => average([...known].sort((a, b) => b[by] - a[by]).slice(0, CHECKED)) / average(known)
  const match = (by) => rankMatch(known.map((g) => g[by]), known.map((g) => g.seen))
  return { landfills: known.length, guess: times('guess'), reported: times('reported'), guessRank: match('guess'), reportedRank: match('reported') }
}

const facts = {
  second: checkWithSecond(neverMeasured.filter(canList)),
  learned: data.rows.length, states: new Set(data.states).size, splits: SPLITS, checked: CHECKED, rows, inside, blind,
  luck: byLuck(data.rows.length), perfect: foundBy(truths, truths), leftOut: neverMeasured.filter((g) => !canList(g)).length,
}
/** EPA's landfill list names a few places in capital shorthand nobody could say out loud. Those keep the name they report under. */
const nameOf = (l) => (SHORTHAND.test(sayName(l, all.names)) ? sayName(l) : sayName(l, all.names))
const describe = (l) => ({ name: nameOf(l), city: sayTown(l.city), state: l.state, reported: Math.round(kgPerHour(fairReport(l).tonnes)) })
const score = { ...scoreWords(facts), checked: CHECKED, rows, luck: facts.luck, perfect: facts.perfect, inside, blind }
const next = {
  story: storyOf(facts), howTested: howTested(facts), score: tidyAll(score), learnedFrom: facts.learned,
  tested: { states: facts.states, splits: SPLITS, neverSeen: blind?.landfills ?? 0 }, neverMeasured: neverMeasured.length, landfills: shortList(guesses, describe, all.people, all.second, all.raw.landfills),
}
const model = {
  ...tidyAll({ learnedFrom: facts.learned, second: facts.second, model: describeModel(learned), rows, wins, inside, blind, tries: tryAll(data, SETS, FINAL_SEED).map(({ set, hold, missed: off }) => ({ inputs: set.name, hold, missed: off })), picked: trials.map((t) => t.picked.map((p) => `${p.set} ${p.hold}`)), inputs: compareInputs(table, learnedIds) }),
  missed: missed.map((d) => ({ id: d.id, name: d.name, state: d.state, movedKm: tidy(d.movedKm), measured: d.seen.kg, reported: d.reported.kg, days: d.daysChecked })),
}
const asLines = guesses.map((g) => ({ id: g.id, guess: Math.round(g.kg), low: Math.round(g.low), high: Math.round(g.high), isMeasured: g.isMeasured, isUnlike: g.isUnlike }))
await writeFile(new URL('../data/model.json', import.meta.url), `${JSON.stringify(model, null, 1).slice(0, -2)},\n "guesses": ${lines(asLines)}\n}\n`)

const show = ({ says, found, top, rank, miss }) => `${says.padEnd(50)} found ${found.mean.toFixed(3)} (${found.low.toFixed(3)} to ${found.high.toFixed(3)})  top ${top.mean.toFixed(1)}  rank ${rank.mean.toFixed(2)} (${rank.low.toFixed(2)} to ${rank.high.toFixed(2)})  miss ${miss.mean.toFixed(2)}`
process.stdout.write(`${rows.map(show).join('\n')}\n${next.howTested.join('\n')}\n`)
if (isWorthKeeping(rows, wins.reported)) {
  await save('web/data/next.json', next)
  await writeFile(new URL('../web/data/others.json', import.meta.url), `${lines(everyOther(guesses, describe, all.people, all.second, all.raw.landfills))}\n`)
  process.stdout.write(`${next.landfills.length} landfills to measure next, out of ${neverMeasured.length} with no public measurement\n`)
} else {
  process.stderr.write('The model does not clearly beat the plain guesses, so web/data/next.json was not written.\n')
  process.exitCode = 1
}
