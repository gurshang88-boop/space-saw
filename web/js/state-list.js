import { el } from './build.js'
import { openPanel } from './panel.js'
import { count, number, stateName, timesOf } from './words.js'

/** The same list as "where to inspect first", for one state, on one page its own office can use. */
const ENOUGH_DAYS = 4
const MOST_ROWS = 14

/** Gas over the report, using the low end so one bad day never moves a landfill up. Same rule as finder/priority.mjs. */
const surelyOver = ({ seen, reported }) => Math.max(0, seen.low - reported.kg)

/** First the ones measured on enough days: most extra gas next to most people. Then the ones that need more days. */
export function rankIn(landfills, state) {
  const over = landfills.filter((l) => l.state === state && surelyOver(l) > 0 && l.near)
  const [sure, unsure] = [over.filter((l) => l.daysSeen >= ENOUGH_DAYS), over.filter((l) => l.daysSeen < ENOUGH_DAYS)]
  const byScore = (a, b) => surelyOver(b) * b.near.people - surelyOver(a) * a.near.people
  return [...sure.sort(byScore), ...unsure.sort(byScore)]
}
export const needsDays = ({ daysSeen }) => daysSeen < ENOUGH_DAYS

/** Every state with a measured landfill, by name. */
export const statesOf = (landfills) => [...new Set(landfills.map((l) => l.state))].map((code) => ({ code, name: stateName(code) })).sort((a, b) => a.name.localeCompare(b.name))

const heads = ['', 'Landfill', 'Reported', 'Measured', 'Times', 'Days', 'People within 3 miles']
const row = (l, at) => el('tr', needsDays(l) ? { class: 'unsure' } : {}, [String(at + 1), null, number(l.reported.kg), number(l.seen.kg), timesOf(l.times), String(l.daysChecked), number(l.near.people)]
  .map((text, i) => (i === 1 ? el('td', {}, el('b', {}, l.name), el('span', {}, l.city)) : el('td', {}, text))))

export function stateList({ state, landfills, office, today }) {
  const [here, ranked] = [landfills.filter((l) => l.state === state), rankIn(landfills, state)]
  const shown = ranked.slice(0, MOST_ROWS)
  const measured = `${count(here.length, 'landfill')} in ${stateName(state)} ${here.length === 1 ? 'has' : 'have'} a public measurement.`
  return el('article', { class: 'report state-list' },
    el('header', {}, el('h3', {}, `Where to inspect first in ${stateName(state)}`), el('p', {}, `${office ? `For the ${office.office}. ` : ''}Made ${today} with They Said, Space Saw.`)),
    el('p', {}, shown.length ? `${measured} ${ranked.length} ${ranked.length === 1 ? 'was' : 'were'} over the report even at the low end.` : `${measured} None was clearly over its report.`),
    shown.length ? el('table', {}, el('thead', {}, el('tr', {}, heads.map((head) => el('th', {}, head)))), el('tbody', {}, shown.map(row))) : null,
    shown.some(needsDays) ? el('p', { class: 'small' }, `Gray rows: gas was seen on fewer than ${ENOUGH_DAYS} days. Measure those again first.`) : null,
    el('p', { class: 'small' }, 'Kilograms of methane an hour. Ranked by the gas over the report, at the low end, times the people within 3 miles. Each measurement is one moment and a report covers a whole year, so this is a reason to inspect. It is not proof that anyone broke a rule. Sources: EPA reports, Carbon Mapper, 2020 Census.'))
}

export function openStateList(parts) {
  const print = el('button', { type: 'button', class: 'pill strong' }, 'Print')
  const close = el('button', { type: 'button', class: 'pill' }, 'Close')
  const today = new Date().toLocaleDateString('en-US', { dateStyle: 'long' })
  const panel = openPanel(el('div', { class: 'paper' }, el('div', { class: 'choices' }, print, close), stateList({ ...parts, today })), `Where to inspect first in ${stateName(parts.state)}`)
  print.addEventListener('click', () => window.print())
  close.addEventListener('click', () => panel.close())
  return panel
}
