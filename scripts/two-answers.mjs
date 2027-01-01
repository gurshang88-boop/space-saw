import { neverLooked, pickedHigher, pickedLower, splitByPick, timesFor } from '../finder/two-answers.mjs'
import { quantile } from '../finder/stats.mjs'
import { load, loadRaw } from './files.mjs'

/** Tries to break the finding: landfills that reported their lower answer leak well above it, and the others do not. */
const [SHUFFLES, LOW, MIDDLE, HIGH] = [4000, 0.05, 0.5, 0.95]
const { dumps } = await load('web/data/world.json')
const all = dumps.filter((l) => l.answers)
const byGas = [...all].sort((a, b) => b.seen.kg - a.seen.kg)
const middleOf = (list) => quantile(list.map((l) => l.seen.kg / Math.max(1, l.reported.kg)), MIDDLE)
const CHECKS = [
  ['All of them', all],
  ['Without the 20 biggest leaks', byGas.slice(20)],
  ['Measured on 5 days or more', all.filter((l) => l.daysChecked >= 5)],
  ['Outside California', all.filter((l) => l.state !== 'CA')],
  ['Reported 200 to 500', all.filter((l) => l.reported.kg >= 200 && l.reported.kg < 500)],
  ['Reported 500 to 1,000', all.filter((l) => l.reported.kg >= 500 && l.reported.kg < 1000)],
  ['Reported 1,000 or more', all.filter((l) => l.reported.kg >= 1000)],
  ['Higher answer under 800', all.filter((l) => Math.max(l.answers.chosen, l.answers.other) < 800)],
  ['Higher answer 800 or more', all.filter((l) => Math.max(l.answers.chosen, l.answers.other) >= 800)],
]
const line = (list, side) => `${list.length} landfills, average ${timesFor(side).toFixed(2)}x, middle one ${middleOf(list).toFixed(2)}x`
CHECKS.forEach(([name, list]) => {
  const { lower, higher } = splitByPick(list)
  process.stdout.write(`${name.padEnd(30)} lower: ${line(list.filter(pickedLower), lower)} | higher: ${line(list.filter(pickedHigher), higher)}\n`)
})

/** Landfills in one state are alike, so whole states are drawn again and again. A plain number maker, so it comes out the same every time. */
function shuffle(list) {
  let seed = 7
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
  const states = [...new Set(list.map((l) => l.state))].map((state) => list.filter((l) => l.state === state))
  const runs = Array.from({ length: SHUFFLES }, () => splitByPick(states.flatMap(() => states[Math.floor(next() * states.length)]))).map(({ lower, higher }) => ({ lower: timesFor(lower), higher: timesFor(higher) }))
  const range = (read) => [LOW, MIDDLE, HIGH].map((at) => quantile(runs.map(read), at).toFixed(2)).join(' ')
  process.stdout.write(`  ${SHUFFLES} shuffles of whole states. lower ${range((r) => r.lower)} | higher ${range((r) => r.higher)} | lower side ahead in ${((100 * runs.filter((r) => r.lower > r.higher).length) / runs.length).toFixed(1)}%\n`)
}
shuffle(all)

/** The same question for landfills no plane has looked at, asked of a satellite that had no part in finding this. */
const [raw, checked, second] = await Promise.all([loadRaw(), load('data/gaps.json'), load('data/second-satellite.json')])
const others = neverLooked(raw.landfills, new Set(checked.map((g) => g.id)), second.landfills)
const { lower, higher } = splitByPick(others)
process.stdout.write(`\nNo plane data here, seen by the second satellite\n  lower: ${JSON.stringify(lower)} ${timesFor(lower).toFixed(2)}x | higher: ${JSON.stringify(higher)} ${timesFor(higher).toFixed(2)}x\n`)
shuffle(others)

/** If the satellite only saw blur, its number would not grow with the landfill. */
const THIRDS = 3
;[['lower', pickedLower], ['higher', pickedHigher]].forEach(([name, test]) => {
  const side = others.filter(test).sort((a, b) => a.reported.kg - b.reported.kg)
  const size = Math.ceil(side.length / THIRDS)
  const parts = Array.from({ length: THIRDS }, (_, at) => splitByPick(side.slice(at * size, (at + 1) * size))[name])
  process.stdout.write(`  ${name}, small to big: ${parts.map((p) => `reported ${p.reported}, satellite ${p.measured}`).join(' | ')}\n`)
})
