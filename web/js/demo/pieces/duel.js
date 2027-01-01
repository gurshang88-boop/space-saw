import { el } from '../../build.js'
import { number } from '../../words.js'

/** What they said against what space saw. Both bars are on one scale, and the orange one grows with the gas in the app. */
export function createDuel({ reported, measured }) {
  const [seen, seenBar, saidBar] = [el('b', {}, '?'), el('i'), el('i')]
  saidBar.style.setProperty('--share', reported / measured)
  const right = el('div', { class: 'seen', 'data-waiting': '' }, el('p', {}, 'Space saw'), seen, seenBar)
  return {
    element: el('div', { class: 'duel' }, el('div', { class: 'said' }, el('p', {}, 'They said'), el('b', {}, number(reported)), saidBar), right, el('small', {}, 'kilograms of methane an hour')),
    /** 0 is only what was reported, and 1 is all of what was measured. */
    set(share) {
      const now = reported + (measured - reported) * share
      right.removeAttribute('data-waiting')
      seen.textContent = number(now)
      seenBar.style.setProperty('--share', now / measured)
    },
  }
}
