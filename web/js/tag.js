import { el } from './build.js'

/** A name that floats over something in the 3D view, with an optional big number. */
export function tagFor(name, value = '', { isStrong = false, onClick = null } = {}) {
  const number = el('b', {}, value)
  const element = el(onClick ? 'button' : 'div', { class: isStrong ? 'tag strong' : 'tag', ...(onClick ? { type: 'button' } : {}) }, number, el('span', {}, name))
  if (onClick) element.addEventListener('click', onClick)
  return { element, set: (next) => { number.textContent = next } }
}

/** Two bars to compare, with a big number on each. "share" goes from 0 to 1. */
export const compareBars = (rows) => el('div', { class: 'compare' }, rows.map(({ label, value, share, isGas = false }) => {
  const bar = el('i')
  bar.style.width = `${Math.max(1, 100 * Math.min(1, share))}%`
  return el('div', { class: isGas ? 'gas' : '' }, el('span', {}, label), el('b', {}, value), bar)
}))

export function pill(label, onClick, look = 'pill') {
  const button = el('button', { type: 'button', class: look }, label)
  button.addEventListener('click', onClick)
  return button
}

/** Calls step(0 to 1) every frame until the time is up. stop() ends it early. */
export function playFor(ms, step, isStill = false) {
  let isOver = false
  const done = new Promise((finish) => {
    if (isStill) {
      step(1)
      return finish(true)
    }
    const from = performance.now()
    function next(now) {
      if (isOver) return finish(false)
      const share = Math.min(1, Math.max(0, now - from) / ms)
      step(share)
      return share < 1 ? requestAnimationFrame(next) : finish(true)
    }
    return requestAnimationFrame(next)
  })
  return { done, stop: () => { isOver = true } }
}
