import { barChart, playThrough } from './bars.js'
import { el } from './build.js'
import { monthOf, timesOf } from './words.js'

/** The past test: the list exactly as it would have looked each month, using only data that was public by then. */
const MONTH_MS = 750
const FINE_MONTH = '2026-03'
const ROW_REM = 2.9
/** A bar shorter than this share of the widest one ends before its name does. */
const COVERS_NAME = 0.75

/** What happened to the followed landfill by a given month. */
export function storyOf(months, at, followed) {
  const { day, top } = months[at]
  const rank = top.findIndex((l) => l.id === followed) + 1
  const first = months.findIndex((m) => m.top[0]?.id === followed)
  if (day.slice(0, 7) >= FINE_MONTH) return `In March 2026, Oregon fined it $3 million over how it checks and controls its gas. The company is appealing. It had the biggest gap here since ${monthOf(months[first].day)}.`
  if (!rank) return 'Measured gas compared with reported gas, biggest gap first. Coffin Butte in Oregon is not on the list yet.'
  if (rank > 1) return `Coffin Butte in Oregon has gap number ${rank}.`
  return at === first ? 'Coffin Butte in Oregon now has the biggest gap in the country.' : 'Coffin Butte in Oregon still has the biggest gap.'
}

/** Rows that slide past each other as the ranking changes. */
function race(followed, most) {
  const rows = new Map()
  const list = el('ol', { class: 'race' })
  function rowFor(landfill) {
    if (!rows.has(landfill.id)) {
      const [bar, times] = [el('i'), el('b')]
      const row = el('li', landfill.id === followed ? { class: 'followed' } : {}, bar, el('span', {}, `${landfill.name}, ${landfill.state}`), times)
      rows.set(landfill.id, { row, bar, times })
      list.append(row)
    }
    return rows.get(landfill.id)
  }
  return {
    list,
    show(top) {
      const shown = new Set(top.map((l) => l.id))
      rows.forEach(({ row }, id) => row.classList.toggle('gone', !shown.has(id)))
      top.forEach((landfill, at) => {
        const { row, bar, times } = rowFor(landfill)
        row.style.translate = `0 ${at * ROW_REM}rem`
        bar.style.width = `calc((100% - 5.5rem) * ${landfill.times / most})`
        times.textContent = timesOf(landfill.times)
        row.classList.toggle('short', landfill.times / most < COVERS_NAME)
      })
    },
  }
}

export function pastView({ past, onVisit }) {
  const { months, followed } = past
  const most = Math.max(...months.flatMap((m) => m.top.map((l) => l.times)))
  const [date, story] = [el('h2', { class: 'plain' }), el('p', { class: 'story', 'aria-live': 'polite' })]
  const table = race(followed, most)
  function show(at) {
    date.textContent = monthOf(months[at].day)
    story.textContent = storyOf(months, at, followed)
    table.show(months[at].top)
  }
  const chart = barChart({
    items: months.map((m, at) => ({ share: (m.top.find((l) => l.id === followed)?.times ?? 0) / most, tick: at === 0 || m.day.endsWith('-01-01') ? m.day.slice(0, 4) : '', says: monthOf(m.day) })),
    start: 0, name: 'Pick a month',
    onPick(at) {
      play.stop()
      show(at)
    },
  })
  const play = playThrough(chart, { label: 'Play', ms: MONTH_MS, show })
  const visit = el('button', { type: 'button', class: 'pill' }, 'Fly to Coffin Butte')
  visit.addEventListener('click', () => onVisit(followed))
  show(0)
  const element = el('section', { class: 'past' },
    date, story, table.list, chart.element, el('div', { class: 'choices' }, play.button, visit))
  return { element, followed, play: play.play, stop: play.stop, jump: (at) => { play.stop(); chart.set(at); show(at) }, months }
}
