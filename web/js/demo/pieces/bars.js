import { el } from '../../build.js'
import { countUp } from '../count-up.js'

/** Bars that race across the whole screen. White is reported, orange is measured, and gray is anything it is compared with. */
const STEP_MS = 260

/** groups: [{ title, big, rows: [{ label, value, look, format }] }]. Every bar in one piece shares one scale. */
export function createBars({ title = '', groups, most, isStill }) {
  let at = 0
  const row = ({ label, value, look, format }) => {
    const [bar, number] = [el('i', { class: look }), el('b')]
    bar.style.setProperty('--share', value / most)
    const line = el('div', { class: 'race' }, el('span', {}, label), el('div', {}, bar, number))
    line.style.setProperty('--wait', `${(at += 1) * STEP_MS}ms`)
    return { line, start: () => countUp(number, { to: value, format }, isStill) }
  }
  const made = groups.map(({ title: name = '', big = '', rows }) => ({ name, big, rows: rows.map(row) }))
  return {
    element: el('div', { class: 'bars', 'data-groups': String(groups.length) }, title ? el('h3', {}, title) : null, made.map(({ name, big, rows }) => el('section', {}, name ? el('header', {}, el('h4', {}, name), el('strong', {}, big)) : null, rows.map(({ line }) => line)))),
    start: () => made.flatMap(({ rows }) => rows).forEach((one) => one.start()),
  }
}
