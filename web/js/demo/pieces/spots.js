import { el } from '../../build.js'

/** Two counts next to each other, with one dot for each thing that was counted. */
const DROP_MS = 1300

export function createSpots(sides) {
  return el('div', { class: 'spots' }, sides.map(({ label, count, look }, side) => {
    const dots = Array.from({ length: count }, (_, at) => {
      const dot = el('i')
      dot.style.setProperty('--wait', `${side * DROP_MS + (at / count) * DROP_MS}ms`)
      return dot
    })
    const half = el('section', { class: look }, el('b', {}, String(count)), el('p', {}, label), el('div', { 'aria-hidden': 'true' }, dots))
    half.style.setProperty('--wait', `${side * DROP_MS}ms`)
    return half
  }))
}
