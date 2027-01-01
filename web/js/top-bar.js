import { el } from './build.js'
import { searchBox } from './search.js'

/** The bar along the top once you leave the first screen: back, where you are, and search. */
export function topBar({ onHome, onTown, onProblem }) {
  const [name, place] = [el('b'), el('span')]
  const back = el('button', { type: 'button', class: 'back', 'aria-label': 'Back to the Earth' }, el('span', { 'aria-hidden': 'true' }, '←'))
  back.addEventListener('click', onHome)
  const search = searchBox({ onPick: onTown, onProblem, id: 'top' })
  const element = el('header', { class: 'top', hidden: '' }, back, el('p', {}, name, place), search.element)
  return {
    element,
    show(title, line = '') {
      [name.textContent, place.textContent] = [title, line]
      element.removeAttribute('hidden')
    },
    hide: () => element.setAttribute('hidden', ''),
  }
}

/** Top view, 3D view, closer, farther. */
export function viewButtons({ onAbove, on3D, onZoom }) {
  let isAbove = false
  const flip = el('button', { type: 'button', class: 'flip' }, 'Top view')
  const [near, far] = [el('button', { type: 'button', 'aria-label': 'Zoom in' }, '+'), el('button', { type: 'button', 'aria-label': 'Zoom out' }, '−')]
  const element = el('div', { class: 'view', hidden: '' }, flip, near, far)
  function set(above) {
    isAbove = above
    flip.textContent = above ? '3D view' : 'Top view'
  }
  function toggle() {
    set(!isAbove)
    return isAbove ? onAbove() : on3D()
  }
  flip.addEventListener('click', toggle)
  near.addEventListener('click', () => onZoom(1))
  far.addEventListener('click', () => onZoom(-1))
  return { element, toggle, set, show: (isShown) => element.toggleAttribute('hidden', !isShown) }
}
