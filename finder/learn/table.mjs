import { quantile } from '../stats.mjs'
import { INPUTS, numbersOf } from './inputs.mjs'

/** Puts everything known about each landfill side by side, and gets the measured ones ready to learn from. */
const LEAST_KG = 1

const MADE = INPUTS.findIndex(({ name }) => name === 'made')
const byId = (rows, key) => new Map(rows.map((row) => [row[key], row]))
const log = (kg) => Math.log(Math.max(LEAST_KG, kg))

/** One entry for every landfill that reports: its inputs, and the two plain numbers the simple guesses use. */
export function joinAll({ landfills, features, sites, pipes, listed }) {
  const [own, site, pipe] = [byId(features, 'id'), byId(sites, 'facility_id'), byId(pipes, 'facility_id')]
  return landfills.map((landfill) => {
    const all = { own: own.get(landfill.id), site: site.get(landfill.id), pipes: pipe.get(landfill.id), listed: listed.get(landfill.id) }
    if (!all.own || !all.site) throw new Error(`Nothing is known about landfill ${landfill.id}. Run "node scripts/features.mjs" again.`)
    return { id: landfill.id, landfill, row: numbersOf(all), higher: log(all.own.higherKg) }
  })
}

/** More days make an average steadier, so they count more. But gently: one day counts half, five days count 0.83, and nothing counts more than 1. */
export const weightOf = (days) => days / (days + 1)

/** Measured landfills in the shape the model learns from. measured: [{ id, state, kg, reportedKg, days }] */
export function learningData(measured, table) {
  const entries = byId(table, 'id')
  const found = measured.map((m) => ({ ...m, entry: entries.get(m.id) }))
  return {
    data: { rows: found.map((m) => m.entry.row), targets: found.map((m) => log(m.kg)), weights: found.map((m) => weightOf(m.days)), states: found.map((m) => m.state) },
    known: found.map((m) => ({ reported: log(m.reportedKg), higher: m.entry.higher, made: m.entry.row[MADE] })),
  }
}

/** For each input, the value that this share of all reporting landfills is under. 0.5 is the middle landfill. */
export function marksAt(table, share) {
  return INPUTS.map((_, i) => quantile(table.map(({ row }) => row[i]).filter((v) => v !== null), share))
}
