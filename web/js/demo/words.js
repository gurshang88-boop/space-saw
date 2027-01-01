import { el } from '../build.js'
import { countUp } from './count-up.js'

/**
 * Words over the picture. Every line is a solid strip, so it can be read on top of anything.
 * White is what a landfill reported, orange is what was measured, and black is everything else.
 */
const STEP_MS = 110
const LEAVE_MS = 260

const proofLinks = (proof) => el('p', { class: 'proof' }, proof.map(([label, href]) => el('a', { href, target: '_blank', rel: 'noreferrer' }, label)))

/** One strip. "text" is words, or { to, format } for a number that counts up. */
function strip({ text, size = 'big', look = 'black' }, at, isStill) {
  const words = el('span')
  const line = el('p', { class: `line ${size} ${look}` }, words)
  line.style.setProperty('--wait', `${at * STEP_MS}ms`)
  countUp(words, text, isStill)
  return { line, words }
}

export function createWords({ isStill }) {
  const element = el('div', { class: 'words', 'aria-live': 'polite' })
  let figure = null

  /** The old words wipe away while the new ones come in. */
  function clear() {
    figure = null
    ;[...element.children].forEach((old) => {
      old.classList.add('out')
      setTimeout(() => old.remove(), isStill ? 0 : LEAVE_MS)
    })
  }
  return {
    element, clear,
    /** place: left, low, side (next to the app's window) or top. A "piece" is anything else to show with the words. */
    say({ place = 'left', lines = [], piece = null, proof = [] }) {
      clear()
      const strips = lines.filter(Boolean).map((line, at) => ({ ...strip(line, at, isStill), size: line.size }))
      figure = strips.find(({ size }) => size === 'huge')?.words ?? null
      element.append(el('div', { class: `block ${place}` }, ...strips.map(({ line }) => line), ...[piece, proof.length ? proofLinks(proof) : null].filter(Boolean)))
    },
    /** Changes the one huge number while something in the app moves. */
    setFigure(text) { if (figure && figure.textContent !== text) figure.textContent = text },
  }
}
