import { sayName } from '../finder/names.mjs'
import { laterCheck, listOn, rankOn } from '../finder/proof.mjs'
import { quantile } from '../finder/stats.mjs'
import { load, loadRaw, save } from './files.mjs'

const COFFIN_BUTTE = 1007054
const DAYS = ['2024-01-01', '2024-07-01', '2025-01-01', '2025-07-01', '2025-11-01', '2026-03-01']
const SPLIT_DAY = '2025-07-01'
const FIRST_MONTH = Date.UTC(2024, 6, 1)
const SHOWN = 8
const MIDDLE = 0.5
const round = (value) => Number(value.toFixed(1))

/** The first day of every month up to the newest reading. */
function monthsUntil(last) {
  const start = new Date(FIRST_MONTH)
  const all = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)).toISOString().slice(0, 10))
  return all.filter((day) => day <= last)
}

const [raw, names] = await Promise.all([loadRaw(), load('data/names.json')])
const newest = raw.plumes.reduce((max, p) => (p.publishedAt > max ? p.publishedAt : max), '')
const timeline = DAYS.map((day) => rankOn(raw, COFFIN_BUTTE, day))
const later = laterCheck(raw, SPLIT_DAY)
const heldUp = { rechecked: later.length, stillAbove: later.filter((d) => d.after > 1).length, stillDouble: later.filter((d) => d.after >= 2).length, stillFive: later.filter((d) => d.after >= 5).length }
const months = monthsUntil(newest).map((day) => {
  const list = listOn(raw, day)
  return { day, judged: list.length, top: list.slice(0, SHOWN).map((g) => ({ id: g.id, name: sayName(g, names), state: g.state, times: round(g.times), days: g.daysChecked })) }
})
await Promise.all([save('data/proof.json', { coffinButte: timeline, splitDay: SPLIT_DAY, heldUp, later }), save('web/data/past.json', { followed: COFFIN_BUTTE, months })])
timeline.forEach((t) => process.stdout.write(`${t.day} rank ${t.rank ?? '-'} of ${t.judged}, ${t.times?.toFixed(1) ?? '-'}x, flagged ${t.flagged}\n`))
process.stdout.write(`${JSON.stringify(heldUp)} middle after ${later.length ? quantile(later.map((d) => d.after), MIDDLE).toFixed(1) : '-'}x\n`)
months.forEach((m) => process.stdout.write(`  ${m.day} of ${m.judged}: ${m.top.slice(0, 4).map((t) => `${t.name} ${t.times}`).join(' | ')}\n`))
