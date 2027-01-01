import { el } from './build.js'

/** A row of bars you can drag through with a finger, mouse or arrow keys. Used for days and for hours. */
const SHORTEST_PX = 3
/** A line this high up has its words under it, so they stay inside the bars. */
const NEAR_TOP = 0.7

/** Which bar is under a finger or mouse. */
export const barAt = (x, { left, width }, bars) => Math.min(bars - 1, Math.max(0, Math.floor(((x - left) / width) * bars)))

function drawBar({ share, turn = null, tick = '' }) {
  const fill = el('i')
  fill.style.height = `max(${SHORTEST_PX}px, ${100 * share}%)`
  const bar = el('span', { class: 'bar' }, fill)
  if (turn !== null) {
    const arrow = el('em', { 'aria-hidden': 'true' }, '↑')
    arrow.style.rotate = `${turn}deg`
    bar.append(arrow)
  }
  if (tick) bar.append(el('small', {}, tick))
  return bar
}

export function barChart({ items, start, name, lines = [], onPick }) {
  const last = items.length - 1
  const bars = items.map(drawBar)
  const slider = el('input', { type: 'range', min: 0, max: last, step: 1, value: start, 'aria-label': name })
  const element = el('div', { class: 'bars' }, el('div', { class: 'row' }, bars), slider)
  let at = start
  lines.forEach(({ share, text, isQuiet = false }) => {
    const mark = el('div', { class: ['mark', isQuiet && 'quiet', lines.length === 1 && share > NEAR_TOP && 'high'].filter(Boolean).join(' ') }, el('span', {}, text))
    mark.style.bottom = `${100 * share}%`
    element.append(mark)
  })

  function set(next) {
    at = next
    slider.value = String(at)
    slider.setAttribute('aria-valuetext', items[at].says)
    bars.forEach((bar, i) => bar.classList.toggle('on', i === at))
  }
  function pick(next) {
    if (next === at) return
    set(next)
    onPick(at, true)
  }
  const pickUnder = (event) => pick(barAt(event.clientX, element.getBoundingClientRect(), items.length))
  slider.addEventListener('input', () => pick(Number(slider.value)))
  element.addEventListener('pointerdown', (event) => {
    onPick(at, true)
    pickUnder(event)
    element.setPointerCapture(event.pointerId)
  })
  element.addEventListener('pointermove', (event) => { if (event.buttons) pickUnder(event) })
  set(start)
  return { element, set, at: () => at, last }
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** A play button that walks through the bars. show(at) may return a promise, and the next step waits for it. */
export function playThrough(chart, { label, ms, show }) {
  const button = el('button', { type: 'button', class: 'pill' }, label)
  let turn = 0
  function stop() {
    turn += 1
    button.textContent = label
  }
  async function play() {
    const mine = ++turn
    button.textContent = 'Pause'
    for (let next = chart.at() >= chart.last ? 0 : chart.at() + 1; next <= chart.last && mine === turn; next += 1) {
      chart.set(next)
      await show(next)
      await pause(ms)
    }
    if (mine === turn) stop()
  }
  button.addEventListener('click', () => (button.textContent === label ? play() : stop()))
  return { button, play, stop }
}
