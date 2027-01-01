import { el } from './build.js'
import { openPanel } from './panel.js'
import { roomTaken } from './room.js'
import { SOURCES } from './sources.js'
import { newsOf } from './state-news.js'
import { checksLines } from './checks.js'
import { about, averageLine, choiceLine, number, rangeLine, secondLine, shortDayOf, stateName } from './words.js'

/** One page an inspector can print: the picture, the numbers, every measured day, who lives nearby and the sources. */
const MOST_DAYS = 24
const PICTURE = { type: 'image/jpeg', quality: 0.86, wait: 2500, check: 100 }

/** The part of the map from the top bar down to the buttons, all the way across. The words are not in the picture, so nothing hides behind them. */
function crop(canvas) {
  const scale = canvas.height / window.innerHeight
  const taken = roomTaken()
  const [top, bottom] = [taken.top * scale, taken.bottom * scale]
  const copy = Object.assign(document.createElement('canvas'), { width: canvas.width, height: Math.max(1, canvas.height - top - bottom) })
  copy.getContext('2d').drawImage(canvas, 0, -top)
  return copy.toDataURL(PICTURE.type, PICTURE.quality)
}

/** Copies what the map shows once its photos are in. The picture is only there for a moment after it is drawn. */
export async function pictureOf(map) {
  const end = performance.now() + PICTURE.wait
  while (performance.now() < end && !map.areTilesLoaded()) await new Promise((done) => setTimeout(done, PICTURE.check))
  return new Promise((done) => {
    map.once('render', () => done(crop(map.getCanvas())))
    map.triggerRepaint()
  })
}

const big = (label, value, look = '') => el('div', { class: look }, el('span', {}, label), el('b', {}, value))
const newestFirst = (days) => [...days].reverse().slice(0, MOST_DAYS)

function dayTable({ days, reported }) {
  const most = Math.max(reported.kg, ...days.map((d) => d.kg))
  const rows = newestFirst(days).map(({ date, kg }) => {
    const bar = el('i')
    bar.style.width = `${(100 * kg) / most}%`
    return el('li', {}, el('span', {}, shortDayOf(date)), el('div', {}, bar), el('b', {}, kg > 0 ? number(kg) : 'No gas seen'))
  })
  return el('ol', { class: 'days' }, rows)
}

function nearby(near, health) {
  if (!near) return null
  return el('div', { class: 'big' }, big('People within 3 miles', number(near.people)), health ? big('Kids', number(about(health.kids))) : null, health?.asthma ? big('Adults with asthma', number(about(health.asthma))) : null, big('Schools', number(near.schools.length)))
}

const sourceLines = (landfill) => ['epaReport', 'gasMap', 'epaRecord', 'census', 'asthma'].filter((name) => name !== 'epaRecord' || landfill.checks?.registryId).map((name) => {
  const [label, href] = SOURCES[name](landfill)
  return el('li', {}, `${label}: `, el('a', { href, target: '_blank', rel: 'noreferrer' }, href.replace(/^https:\/\//, '')))
})

export function reportPage({ landfill, near, health, picture, today }) {
  const left = landfill.days.length - MOST_DAYS
  const [checked, news] = [checksLines(landfill.checks), newsOf(landfill)]
  return el('article', { class: 'report' },
    el('header', {}, el('h3', {}, landfill.name), el('p', {}, `${landfill.city}, ${stateName(landfill.state)}. Made ${today} with They Said, Space Saw.`)),
    picture ? el('img', { src: picture, alt: `The landfill from above, with the measured gas in orange` }) : null,
    el('div', { class: 'big' }, big('Reported', number(landfill.reported.kg)), big('Measured', number(landfill.seen.kg), 'seen'), el('small', {}, 'kilograms of methane an hour')),
    el('p', {}, [averageLine(landfill), rangeLine(landfill), secondLine(landfill)].filter(Boolean).join(' ')),
    el('h4', {}, 'Days it was measured'), dayTable(landfill), left > 0 ? el('p', {}, `And ${left} earlier days.`) : null,
    nearby(near, health),
    el('h4', {}, 'Inspections'), news ? el('p', {}, news.text) : null, el('p', {}, `${checked[0]}. ${checked[1]}`),
    choiceLine(landfill) ? el('p', {}, choiceLine(landfill)) : null,
    el('p', {}, 'Each measurement is one moment, and a report covers a whole year. A big gap is a reason to inspect. It is not proof that anyone broke a rule.'),
    el('h4', {}, 'Check it yourself'), el('ul', { class: 'from' }, sourceLines(landfill)))
}

export function openReport(parts) {
  const print = el('button', { type: 'button', class: 'pill strong' }, 'Print')
  const close = el('button', { type: 'button', class: 'pill' }, 'Close')
  const today = new Date().toLocaleDateString('en-US', { dateStyle: 'long' })
  const panel = openPanel(el('div', { class: 'paper' }, el('div', { class: 'choices' }, print, close), reportPage({ ...parts, today })), 'One page report')
  print.addEventListener('click', () => window.print())
  close.addEventListener('click', () => panel.close())
}
