import { el } from './build.js'
import { makeHoldable } from './hold.js'
import { number } from './words.js'

/** Past this much white, the words in the middle of the bar need to be black. */
const COVERS_WORDS = 0.62
const ease = (t) => t * t * (3 - 2 * t)
const percent = (share) => `${(100 * share).toFixed(2)}%`

/** The two big numbers, each with a bar under it. Both bars are on one scale. */
export function numbers(landfill) {
  const [told, seen] = [el('b', {}, number(landfill.reported.kg)), el('b')]
  const [toldBar, seenBar] = [el('i'), el('i')]
  const right = el('div', { class: 'seen' }, el('span', {}, 'Measured'), seen, seenBar)
  const element = el('div', { class: 'numbers' }, el('div', {}, el('span', {}, 'Reported'), told, toldBar), right, el('small', {}, 'kilograms of methane an hour'))
  return {
    element,
    show(kg) {
      right.toggleAttribute('data-empty', kg === null)
      seen.textContent = kg === null ? '?' : number(kg)
      const most = Math.max(landfill.reported.kg, landfill.seen.kg, kg ?? 0, 1)
      toldBar.style.width = percent(landfill.reported.kg / most)
      seenBar.style.width = percent((kg ?? 0) / most)
    },
  }
}

/**
 * The bar you hold. White is the reported amount, and holding pours on the rest, to scale.
 * It runs from one amount to another, so the same bar can also shrink a leak.
 */
export function holdBar({ landfill, from, to, label, isStill, onChange, onDone }) {
  const most = Math.max(landfill.reported.kg, landfill.seen.kg)
  const [told, extra, words] = [el('i', { class: 'told' }), el('i', { class: 'extra' }), el('span', {}, label)]
  const button = el('button', { type: 'button', class: 'hold' }, told, extra, words)
  function draw(kg) {
    const white = Math.min(kg, landfill.reported.kg) / most
    told.style.width = percent(white)
    words.classList.toggle('dark', white > COVERS_WORDS)
    extra.style.left = percent(white)
    extra.style.width = percent(kg / most - white)
  }
  const held = makeHoldable(button, {
    isStill,
    onChange(amount) {
      const open = ease(amount)
      const kg = from + (to - from) * open
      draw(kg)
      onChange({ open, kg, amount })
    },
    onLetGo: () => { words.textContent = 'Keep holding' },
    onDone,
  })
  draw(from)
  return {
    element: button, hold: held.hold, stop: held.stop, amount: held.amount,
    wait(message) {
      button.disabled = true
      words.textContent = message
    },
    start() {
      button.disabled = false
      words.textContent = label
      button.focus({ preventScroll: true })
    },
  }
}
