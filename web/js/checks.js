import { el } from './build.js'
import { newsOf } from './state-news.js'
import { count, dayOf, number } from './words.js'

const NIGHT = 0.15
const QUARTERS = 12
const MONTHS_EACH = 3
const NOTHING = "None in EPA's file"
const KINDS = { V: ['Violation', 'bad'], S: ['Serious violation', 'worst'], _: [NOTHING, 'none'], ' ': [NOTHING, 'none'] }
const OTHER_RECORDS = 'State and local offices keep their own records too.'
const SOURCE = 'https://echo.epa.gov/detailed-facility-report?fid='

/** The last 3 years, one block for every 3 months, oldest first. EPA leaves blanks at the end that mean nothing. */
export function quartersOf(text, today = new Date()) {
  const letters = String(text ?? '').padEnd(QUARTERS, '_').slice(0, QUARTERS).split('')
  return letters.map((letter, at) => {
    const back = (QUARTERS - 1 - at) * MONTHS_EACH
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1))
    const [says, look] = KINDS[letter] ?? KINDS._
    return { says, look, year: date.getUTCFullYear() }
  })
}

/** EPA's codes, in words. The ones that only say "paperwork" or "the whole site" say nothing useful, so they are left out. */
const SAID = { 'non-methane organic compounds': 'other landfill gases', 'volatile organic compounds (vocs)': 'gases that make smog', 'nitrogen oxides no2': 'nitrogen oxides' }
const EMPTY_CODES = new Set(['facil', 'admin', ''])
export const aboutWhat = (codes) => String(codes ?? '').toLowerCase().replace(/ \(air\)/g, '').split(/,\s*/).filter((code) => !EMPTY_CODES.has(code)).map((code) => SAID[code] ?? code).join(' and ')

export function checksLines(checks, hasNews = false) {
  if (!checks) return ['We found no inspection record', 'EPA may have one under another name. Some states and counties keep their own.']
  const big = checks.violations ? `${count(checks.violations, 'violation')} on file for the last year` : 'No air violations on file for the last year'
  const over = checks.violations ? aboutWhat(checks.about) : ''
  const about = over ? ` The latest violation is about ${over}.` : ''
  const seen = checks.lastCheck ? ` Last inspected ${dayOf(checks.lastCheck)}.` : ''
  const fines = checks.fines ? ` Fined $${number(checks.fines)}.` : ''
  return [big, `${count(checks.checks, 'inspection')} in the last 5 years.${seen}${about}${fines}${hasNews ? '' : ` ${OTHER_RECORDS}`}`]
}

function history(checks) {
  const blocks = quartersOf(checks.quarters)
  const row = blocks.map(({ says, look, year }, at) => el('span', { class: look, title: `${year}: ${says}` }, el('i'), at === 0 || blocks[at - 1].year !== year ? el('small', {}, String(year)) : null))
  const all = el('div', { class: 'history', role: 'img', 'aria-label': `Violations by quarter, last 3 years: ${blocks.filter((b) => b.look !== 'none').length} of ${QUARTERS} quarters` }, row)
  return el('div', { class: 'violations' }, el('b', {}, 'Violations, 3 months at a time'), all)
}

/** News from the state goes first, because it can matter more than anything in EPA's file. */
function withNews(small, news) {
  if (!news) return small
  return el('span', {}, el('span', { class: 'news' }, `${news.text} `, el('a', { href: news.link, target: '_blank', rel: 'noreferrer' }, news.from)), el('span', { class: 'counts' }, small))
}

/** What inspectors have already found, from EPA's own records. */
export function pastChecks(ctx, onBack) {
  const { checks } = ctx.landfill
  return {
    open() {
      ctx.showGas(NIGHT)
      ctx.world.camera.back(ctx.landfill)
      const news = newsOf(ctx.landfill)
      const [big, small] = checksLines(checks, Boolean(news))
      ctx.say(big, withNews(small, news))
      const number = checks ? checks.registryId : ctx.landfill.epaNumber
      const link = number ? el('a', { class: 'pill', href: `${SOURCE}${encodeURIComponent(number)}`, target: '_blank', rel: 'noreferrer' }, checks ? 'See the EPA record' : 'Look it up at the EPA') : null
      const back = el('button', { type: 'button', class: 'pill strong' }, 'Back')
      back.addEventListener('click', onBack)
      return ctx.strip(checks && history(checks), el('div', { class: 'side' }, back, link))
    },
    close: () => null,
  }
}
