import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { distanceKm } from '../finder/geo.mjs'
import { randomFrom } from '../finder/stats.mjs'
import { HOLDS, chooseAndLearn, guessFrom, rangeOf, tryAll } from '../finder/learn/choose.mjs'
import { winOver } from '../finder/learn/compare.mjs'
import { partOf, sidesOf, splitByState } from '../finder/learn/folds.mjs'
import { INPUTS, SETS, addUpListed, numbersOf } from '../finder/learn/inputs.mjs'
import { NOBODY_KM, canList, guessAll, shortList } from '../finder/learn/next.mjs'
import { plainGuesses } from '../finder/learn/plain.mjs'
import { isNearAny } from '../finder/learn/points.mjs'
import { reasonsFor } from '../finder/learn/reasons.mjs'
import { guess, learn, pushesOf, solve } from '../finder/learn/ridge.mjs'
import { learnScale, toSteps, weightedMean } from '../finder/learn/scale.mjs'
import { byLuck, foundBy, rankMatch, ranksOf, topQuarterRight, typicalMiss } from '../finder/learn/scores.mjs'
import { readSheet } from '../finder/learn/sheet.mjs'
import { howTested, scoreWords, storyOf } from '../finder/learn/story.mjs'
import { insideShare, isWorthKeeping, scoreOnce, summarize } from '../finder/learn/summary.mjs'
import { withSpots } from '../finder/spots.mjs'
import { joinAll, learningData, marksAt, weightOf } from '../finder/learn/table.mjs'
import { GROUPS, runTrial } from '../finder/learn/trial.mjs'
import { learnUsual } from '../finder/learn/unlike.mjs'
import { load } from '../scripts/files.mjs'

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not close to ${b}`)
const STATES = ['OR', 'WA', 'CA', 'TX', 'FL', 'GA', 'NY', 'PA', 'OH', 'IL']
const SMALL = [{ name: 'one', places: [0] }, { name: 'both', places: [0, 1] }]

/** Made-up landfills whose gas really does follow the first input, plus some noise. */
function madeUp(count = 80, seed = 3) {
  const random = randomFrom(seed)
  const rows = Array.from({ length: count }, () => [random() * 4, random() * 4])
  return {
    data: { rows, targets: rows.map(([a]) => 5 + a + (random() - 0.5)), weights: rows.map(() => 1), states: rows.map((_, i) => STATES[i % STATES.length]) },
    known: rows.map(([a, b]) => ({ reported: b, higher: a })),
  }
}

/** A tiny zip folder, the way Excel makes them. */
function zip(files) {
  const packed = Object.entries(files).map(([name, text], i) => ({ name: Buffer.from(name), body: i % 2 ? Buffer.from(text) : deflateRawSync(text), isPacked: i % 2 === 0 }))
  const local = packed.map(({ name, body }) => { const head = Buffer.alloc(30); head.writeUInt16LE(name.length, 26); return Buffer.concat([head, name, body]) })
  const starts = local.map((_, i) => local.slice(0, i).reduce((sum, part) => sum + part.length, 0))
  const list = packed.map(({ name, body, isPacked }, i) => {
    const head = Buffer.alloc(46)
    head.writeUInt16LE(isPacked ? 8 : 0, 10); head.writeUInt32LE(body.length, 20); head.writeUInt16LE(name.length, 28); head.writeUInt32LE(starts[i], 42)
    return Buffer.concat([head, name])
  })
  const end = Buffer.alloc(22)
  end.set([0x50, 0x4b, 5, 6]); end.writeUInt16LE(list.length, 10); end.writeUInt32LE(Buffer.concat(local).length, 16)
  return Buffer.concat([...local, ...list, end])
}
const book = (rows) => zip({
  'xl/workbook.xml': '<sheets><sheet name="Notes" r:id="rId1"/><sheet name="List" sheetId="2" r:id="rId2"/></sheets>',
  'xl/_rels/workbook.xml.rels': '<Relationship Id="rId1" Target="worksheets/a.xml"/><Relationship Id="rId2" Type="x" Target="worksheets/b.xml"/>',
  'xl/sharedStrings.xml': '<sst><si><t>Name</t></si><si><t>Tons</t></si><si><r><t>Smith </t></r><r><t xml:space="preserve">&amp; Sons</t></r></si></sst>',
  'xl/worksheets/b.xml': `<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="AB1" t="s"><v>1</v></c></row>${rows}</sheetData>`,
})

test('reads names and numbers from an Excel sheet, and skips empty cells', () => {
  const bytes = book('<row r="2"><c r="A2" s="1" t="s"><v>2</v></c><c r="B2"/><c r="AB2"><v>12.5</v></c></row><row r="3"><c r="A3" t="str"><v>A &lt; B</v></c></row>')
  assert.deepEqual(readSheet(bytes, 'List'), [{ Name: 'Smith & Sons', Tons: 12.5 }, { Name: 'A < B' }])
})
test('says so when the file or the sheet is not there', () => {
  assert.throws(() => readSheet(Buffer.from('hello'), 'List'), /not an Excel file/)
  assert.throws(() => readSheet(book(''), 'Prices'), /no sheet called Prices/)
})

test('adds up the parts of one landfill from EPA’s list and keeps their spots', () => {
  const part = (id, tons, held) => ({ 'GHGRP ID': id, 'Annual Waste Acceptance Rate (tons per year)': tons, 'Waste in Place (tons)': held, Latitude: 40, Longitude: -80 })
  const listed = addUpListed([part(1, 100, undefined), part(1, 50, undefined), part(2, undefined, 9), { 'Landfill Name': 'Not reporting' }])
  assert.equal(listed.size, 2)
  assert.deepEqual([listed.get(1).trashPerYear, listed.get(1).trashHeld, listed.get(1).spots.length], [150, null, 2])
  assert.equal(listed.get(2).trashHeld, 9)
})

const site = (over = {}) => ({ facility_id: 1, annual_modeled_ch4_generation: 8760, lndfil_surface_containing_wste: 1000, is_landfill_open: 'Y', first_yr_lndfil_accepted_waste: 1900, landfill_capacity: 10, ...over })
const own = (over = {}) => ({ id: 1, reportedKg: 100, averageKg: 90, higherKg: 300, rainInches: 40, tempF: 60, people60km: 1000, peopleClosest: 10, trend: 5, jumps: 0.1, publicOwner: 1, landfillsNear: 2, ...over })
const at = (name) => INPUTS.findIndex((i) => i.name === name)

test('turns a landfill into one number for each input, and leaves a gap where nothing is known', () => {
  const row = numbersOf({ own: own({ tempF: null }), site: site(), pipes: undefined, listed: undefined })
  assert.equal(row.length, INPUTS.length)
  near(row[at('made')], Math.log1p(1000))
  near(row[at('madeLessSoil')], Math.log1p(900))
  assert.deepEqual([row[at('caught')], row[at('wells')], row[at('heat')], row[at('trashPerYear')]], [0, 0, null, null])
  assert.deepEqual([row[at('trend')], row[at('opened')]], [1, 1930])
})
test('takes the gas the wells catch off the gas the trash makes, and never goes under zero', () => {
  const pipes = (caught) => ({ annual_qty_recoverd_ch4_eq_hh4: caught, equation_hh5_result: 876, number_of_wells: 3, annual_landfill_gas_flow: 5 })
  const row = (caught) => numbersOf({ own: own(), site: site(), pipes: pipes(caught) })
  near(row(4380)[at('notCaught')], Math.log1p(500))
  near(row(4380)[at('madeLessSoil')], Math.log1p(100))
  assert.equal(row(99999)[at('notCaught')], 0)
})
test('each set of inputs holds everything in the one before it', () => {
  SETS.slice(1).forEach((set, i) => assert.ok(SETS[i].places.every((p) => set.places.includes(p))))
  assert.equal(SETS.at(-1).places.length, INPUTS.length)
})

test('puts inputs on one scale, fills gaps with the middle, and caps odd numbers', () => {
  const scale = learnScale([[1, 7], [3, 7], [null, 7], [2, 7]], [1, 1, 1, 1])
  near(scale[0].mean, 2)
  assert.deepEqual(toSteps([null, 7], scale), [0, 0])
  assert.deepEqual(toSteps([1e9, -1e9], scale), [3, -3])
  assert.equal(learnScale([[null], [null]], [1, 1])[0].middle, 0)
  assert.equal(weightedMean([1, 3], [3, 1]), 1.5)
})
test('solves a small set of equations, and says so when it cannot', () => {
  const [x, y] = solve([[4, 1], [1, 3]], [1, 2])
  near(x, 1 / 11)
  near(y, 7 / 11)
  assert.throws(() => solve([[0]], [1]), /cannot be solved/)
})
test('learns what drives the gas, and goes back to the average when it is held back hard', () => {
  const { data } = madeUp()
  const [free, held] = [learn(data, 0.01), learn(data, 1e9)]
  assert.ok(free.pulls[0] > 1 && Math.abs(free.pulls[1]) < 0.1)
  near(guess(held, [4, 4]), held.level, 1e-3)
})
test('the pushes of a guess add up to the guess', () => {
  const model = learn(madeUp().data, 10)
  near(pushesOf(model, [3, 1]).reduce((a, b) => a + b, model.level), guess(model, [3, 1]))
})

test('keeps every state in one group, in even groups, the same way every time', () => {
  const states = madeUp().data.states
  const groups = splitByState(states, 5, 1)
  STATES.forEach((state) => assert.equal(new Set(groups.filter((_, i) => states[i] === state)).size, 1))
  assert.deepEqual([0, 1, 2, 3, 4].map((g) => groups.filter((x) => x === g).length), [16, 16, 16, 16, 16])
  assert.deepEqual(splitByState(states, 5, 1), groups)
  assert.notDeepEqual(splitByState(states, 5, 2), groups)
})
test('no state is on both sides of a test', () => {
  const { data } = madeUp()
  const { train, test: hidden } = sidesOf(splitByState(data.states, 4, 9), 2)
  const seen = new Set(partOf(data, train).states)
  assert.equal(train.length + hidden.length, data.states.length)
  assert.ok(partOf(data, hidden).states.every((s) => !seen.has(s)))
})

test('scores a list of guesses', () => {
  const truths = [1, 2, 3, 4, 5, 6, 7, 8].map((kg) => Math.log(kg))
  const backwards = [...truths].reverse()
  near(typicalMiss(truths.map((t) => t + Math.log(2)), truths), 2)
  near(rankMatch(truths, truths), 1)
  near(rankMatch(backwards, truths), -1)
  assert.equal(rankMatch(truths.map(() => 1), truths), 0)
  assert.deepEqual([topQuarterRight(truths, truths), topQuarterRight(backwards, truths)], [2, 0])
  near(foundBy(truths, truths, 2), 15 / 36)
})
test('ties share a place, and luck finds as much gas as the share it checks', () => {
  assert.deepEqual(ranksOf([5, 1, 5, 9]), [2.5, 1, 2.5, 4])
  assert.equal(byLuck(200, 50).found, 0.25)
})

test('picks the input that matters and learns a fair range', () => {
  const { data } = madeUp()
  const learned = chooseAndLearn(data, SMALL, 1)
  near(guessFrom(learned, [2, 0]), 7, 0.3)
  assert.ok(learned.range.low < 0 && learned.range.high > 0)
  assert.equal(tryAll(data, SMALL, 1).length, SMALL.length * HOLDS.length)
  const { low, high } = rangeOf(Array.from({ length: 101 }, (_, i) => i))
  near(low, 10)
  near(high, 90)
})
test('the same data always gives the same model', () => {
  assert.deepEqual(chooseAndLearn(madeUp().data, SMALL, 1), chooseAndLearn(madeUp().data, SMALL, 1))
})
test('the answers of a hidden state never reach its own guesses', () => {
  const { data, known } = madeUp()
  const inState = data.states.map((s) => s === 'TX')
  const twisted = { ...data, targets: data.targets.map((t, i) => (inState[i] ? t + 50 : t)) }
  const [before, after] = [data, twisted].map((d) => runTrial(d, known, SMALL, 4).guesses)
  Object.keys(before).forEach((name) => assert.deepEqual(after[name].filter((_, i) => inState[i]), before[name].filter((_, i) => inState[i])))
  assert.notDeepEqual(after.model, before.model)
})
test('a trial guesses every landfill once and picks a model for every group', () => {
  const { data, known } = madeUp()
  const trial = runTrial(data, known, SMALL, 0)
  assert.equal(trial.picked.length, GROUPS)
  assert.ok(trial.guesses.model.every(Number.isFinite))
  const share = insideShare([trial]).mean
  assert.ok(share > 0.6 && share < 0.95, `${share} fall inside the range`)
})

test('plain guesses learn only from the training landfills', () => {
  const data = { rows: [[0], [0], [0]], targets: [3, 5, 99], weights: [1, 1, 1], states: ['A', 'B', 'C'] }
  const known = [{ reported: 1, higher: 2, made: 1 }, { reported: 3, higher: 4, made: 3 }, { reported: 5, higher: 5, made: 6 }]
  const said = plainGuesses(data, known, { train: [0, 1], test: [2] })
  assert.deepEqual(said, { reported: [5], average: [4], reportedTimes: [7], reportedLine: [7], higherTimes: [6], madeTimes: [8] })
})
test('a better list wins, and a list never beats itself', () => {
  const { data, known } = madeUp()
  const reported = known.map((k) => k.reported)
  const win = winOver([data.targets], [reported], data.targets, data.states, { checked: 20, reshuffles: 100 })
  assert.ok(win.found.low > 0 && win.rank.better === 1)
  const none = winOver([reported], [reported], data.targets, data.states, { checked: 20, reshuffles: 20 })
  assert.deepEqual([none.found.high, none.miss.better], [0, 0])
})

const spread = (value) => ({ mean: value, low: value, high: value })
const line = (name, found, rank, miss) => ({ name, found: spread(found), rank: spread(rank), miss: spread(miss) })
test('keeps the model only when it beats both plain guesses', () => {
  const plain = [line('reported', 0.3, 0.3, 2.1), line('average', 0.2, 0, 2.2)]
  const clear = { found: { low: 0.01 } }
  assert.equal(isWorthKeeping([line('model', 0.4, 0.5, 1.9), ...plain], clear), true)
  assert.equal(isWorthKeeping([line('model', 0.4, 0.5, 2.15), ...plain], clear), false)
  assert.equal(isWorthKeeping([line('model', 0.4, 0.5, 1.9), ...plain], { found: { low: -0.01 } }), false)
})
test('sums up many trials, and gives the average landfill the score of a random order', () => {
  const truths = Array.from({ length: 60 }, (_, i) => i / 10)
  const trials = [truths, truths.map((t) => t + 1)].map((model) => ({ guesses: { model, average: truths.map(() => 3) } }))
  const [model, average] = summarize(trials, truths)
  assert.deepEqual([model.miss.low, model.top.mean, average.rank.mean], [1, 15, 0])
  near(model.miss.high, Math.E)
  near(average.found.mean, 50 / 60)
  assert.equal(scoreOnce({ model: truths }, truths, 10).rows[0].found, scoreOnce({ model: truths }, truths, 10).perfect)
})

test('knows when a reading is close to a landfill', () => {
  assert.equal(isNearAny({ lat: 40.1, lon: -80 }, [{ lat: 40.12, lon: -80 }], 5), true)
  assert.equal(isNearAny({ lat: 40, lon: -80 }, [{ lat: 40.12, lon: -80 }, { lat: 60, lon: 0 }], 5), false)
})
test('flags a landfill that looks like nothing it learned from', () => {
  const { data } = madeUp()
  const { isUnlike } = learnUsual(data.rows, learnScale(data.rows, data.weights))
  assert.equal(isUnlike([2, 2]), false)
  assert.equal(isUnlike([40, -40]), true)
})
test('a landfill measured on more days counts more, but gently', () => {
  assert.deepEqual([weightOf(1), weightOf(3)], [0.5, 0.75])
  assert.ok(weightOf(1000) < 1)
})

const zeros = INPUTS.map(() => 0)
const withValues = (values) => zeros.map((_, i) => values[INPUTS[i].name] ?? 0)
test('only gives a reason that is true for the landfill and really moved its guess', () => {
  const marks = zeros.map(() => 1)
  const say = (row, pushes) => reasonsFor(withValues(row), withValues(pushes), marks)
  assert.deepEqual(say({ rain: 2, reported: 2, higher: 2 }, { rain: 0.5, higher: 0.9 }), ['Its numbers at EPA are already high', 'Rainy place, so trash rots faster'])
  assert.deepEqual(say({ rain: 2 }, { rain: -0.5 }), [])
  assert.deepEqual(say({ rain: 0.5 }, { rain: 0.5 }), [])
  assert.deepEqual(say({ rain: 2 }, { rain: 0.01 }), [])
})
test('words the reasons to fit the landfill, three at most', () => {
  const marks = zeros.map(() => 1)
  const all = { higher: 3, made: 2, trashPerYear: 2, rain: 2, heat: 2, peopleWide: 2 }
  const say = (row) => reasonsFor(withValues(row), withValues(Object.fromEntries(Object.keys(row).map((k) => [k, 1]))), marks)
  assert.equal(say(all).length, 3)
  assert.deepEqual(say({ higher: 3 }), ['EPA’s other way of counting gives it a much higher number'])
  assert.deepEqual(say({ trashPerYear: 2 }), ['Has taken in a lot of trash every year'])
  assert.deepEqual(say({ trashHeld: 2 }), ['Holds a lot of trash'])
})

/** A small made-up country: 40 measured landfills and 3 others. */
function country() {
  const landfills = Array.from({ length: 43 }, (_, i) => ({ id: i + 1, name: `L${i + 1}`, state: STATES[i % 10], lat: 30 + i / 4, lon: -100 }))
  const random = randomFrom(8)
  const features = landfills.map((l) => own({ id: l.id, reportedKg: 50 + 400 * random(), rainInches: 20 + 30 * random() }))
  const sites = landfills.map((l) => site({ facility_id: l.id }))
  const both = landfills.map((l) => withSpots(l, l.id === 42 ? [{ lat: 60, lon: -100 }] : []))
  const table = joinAll({ landfills: both, features, sites, pipes: [], listed: new Map([[42, { trashPerYear: 5, trashHeld: 5 }]]) })
  const measured = landfills.slice(0, 40).map((l) => ({ id: l.id, state: l.state, kg: 2 * features[l.id - 1].reportedKg, reportedKg: features[l.id - 1].reportedKg, days: 4 }))
  return { table, measured }
}
test('never lists a landfill that has a reading close to either of its spots', () => {
  const { table, measured } = country()
  const { data } = learningData(measured, table)
  const learned = chooseAndLearn(data, SETS, 1)
  const guesses = guessAll(learned, table.slice(40), data.rows, { readings: [{ lat: 60, lon: -100 }], typical: marksAt(table, 0.5), marks: marksAt(table, 0.75) })
  assert.equal(guesses.find((g) => g.id === 42).isMeasured, true)
  const list = shortList(guesses, ({ name }) => ({ name, reported: 7 }), { 41: { people: 12 } })
  assert.deepEqual(list.map((l) => l.id).sort(), guesses.filter(canList).map((g) => g.id).sort())
  assert.ok(!list.some((l) => l.id === 42) && list.length > 0)
  assert.ok(list.every((l) => l.low < l.guess && l.guess < l.high))
  assert.equal(list.find((l) => l.id === 41)?.people ?? 12, 12)
})
test('says which landfill is missing its inputs', () => {
  assert.throws(() => joinAll({ landfills: [{ id: 5 }], features: [], sites: [], pipes: [], listed: new Map() }), /landfill 5/)
})

test('the words on the page carry the numbers from the test', () => {
  const rows = [line('model', 0.401, 0.5, 1.93), line('reported', 0.311, 0.35, 2.14)]
  const blind = { landfills: 44, learnedFrom: 192, checked: 9, perfect: 0.55, rows: [{ name: 'model', found: 0.48 }, { name: 'reported', found: 0.28 }] }
  const facts = { learned: 236, states: 41, splits: 10, checked: 50, rows, luck: { found: 0.21 }, perfect: 0.55, inside: spread(0.79), blind, leftOut: 300 }
  assert.equal(scoreWords(facts).big, '40%')
  assert.match(scoreWords(facts).says, /finds 31%.*finds 21%/)
  const said = [storyOf(facts), ...howTested(facts)].join(' ')
  ;['236', '44 measured', 'the other 192', '1.9 times', '8 times out of 10'].forEach((part) => assert.ok(said.includes(part), part))
  assert.doesNotMatch(said, /dump|undefined|NaN/i)
  assert.doesNotMatch(said, /never been measured|nobody has measured/i)
  assert.equal(howTested({ ...facts, blind: null }).length, howTested(facts).length - 1)
})

test('the saved list is only landfills nobody has measured, highest guess first', async () => {
  const [next, world, plumes] = await Promise.all(['web/data/next.json', 'web/data/world.json', 'data/raw/plumes.json'].map(load))
  const measured = new Set(world.dumps.map((d) => d.id))
  const guesses = next.landfills.map((l) => l.guess)
  assert.equal(next.landfills.length, 60)
  assert.deepEqual(guesses, [...guesses].sort((a, b) => b - a))
  next.landfills.forEach((l) => {
    assert.ok(!measured.has(l.id) && !plumes.some((p) => distanceKm(p, l) <= NOBODY_KM), `${l.name} has been measured`)
    assert.ok(l.low < l.guess && l.guess < l.high && l.why.length >= 1 && l.why.length <= 3, l.name)
    assert.ok(l.city && l.state && l.reported > 0 && l.people !== null, l.name)
  })
  assert.doesNotMatch(JSON.stringify(next), /dump/i)
})
