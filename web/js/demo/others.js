import { el } from '../build.js'

/** Who else works on this, and what each one has. Checked on their own sites. An empty spot means we did not find it there. */
const CHECKED_ON = 'December 25, 2026'
const ROW_MS = 420
export const TOOLS = [
  { name: 'Carbon Mapper', href: 'https://carbonmapper.org/about' },
  { name: 'GHGSat', href: 'https://www.ghgsat.com/en/markets/waste-management/' },
  { name: 'EDF map', href: 'https://landfills.edf.org/' },
  { name: 'Full Circle Future', href: 'https://www.fullcirclefuture.org/impact-tracker-methodology' },
]
const OURS = 'Ours'
/** Each row: what it is, then yes or no for every tool above, in order, and last for ours. */
export const ROWS = [
  ['Measures the gas itself', true, true, false, false, false],
  ['Compares it with the report', false, false, true, true, true],
  ['Shows who lives nearby', false, false, true, true, true],
  ['Says where to inspect first', false, false, false, false, true],
  ['Follows the wind to a school', false, false, false, false, true],
  ['Writes the letter to the state office', false, false, false, false, true],
  ['Tested on the past', false, false, false, false, true],
]

const mark = (isYes, isOurs) => el('td', { class: isOurs ? 'ours' : '' }, el('i', { class: isYes ? 'yes' : 'no', role: 'img', 'aria-label': isYes ? 'Yes' : 'Did not find it' }))

/** A table over the whole screen, one row at a time. */
export function createOthers() {
  const rows = ROWS.map(([what, ...has]) => el('tr', {}, el('th', { scope: 'row' }, what), has.map((isYes, at) => mark(isYes, at === TOOLS.length))))
  const heads = TOOLS.map(({ name, href }) => el('th', { scope: 'col' }, el('a', { href, target: '_blank', rel: 'noreferrer' }, name)))
  const element = el('div', { class: 'others' }, el('h3', {}, 'Who else does this?'),
    el('table', {}, el('thead', {}, el('tr', {}, el('td'), heads, el('th', { scope: 'col', class: 'ours' }, OURS))), el('tbody', {}, rows)),
    el('p', {}, `Empty means we did not find it on their site on ${CHECKED_ON}. Our gas readings come from Carbon Mapper, which has also compared some landfills with their reports in a study.`))
  rows.forEach((row, at) => row.style.setProperty('--wait', `${(at + 1) * ROW_MS}ms`))
  return {
    element,
    /** How long until every row is up. */
    lasts: (ROWS.length + 1) * ROW_MS,
  }
}
