import { el } from '../build.js'

/** The bar along the bottom: which part this is, how far through it, and the two buttons. */
export function createBar({ parts, onPart, onPlay, onLive }) {
  const names = parts.map((name, at) => {
    const button = el('button', { type: 'button' }, el('i'), el('span', {}, name))
    button.addEventListener('click', () => onPart(at))
    return button
  })
  const play = el('button', { type: 'button' }, 'Pause')
  play.addEventListener('click', onPlay)
  const live = el('button', { type: 'button', class: 'strong' }, 'Try it live')
  live.addEventListener('click', onLive)
  return {
    element: el('footer', { class: 'bar' }, el('b', {}, 'They Said, Space Saw'), el('nav', { 'aria-label': 'Parts of the demo' }, names), el('div', { class: 'controls' }, play, live)),
    /** Marks where we are: which part, and how far through it. */
    mark(part, share) {
      names.forEach((button, at) => {
        button.toggleAttribute('data-now', at === part)
        if (at === part) button.setAttribute('aria-current', 'step')
        else button.removeAttribute('aria-current')
        button.querySelector('i').style.scale = `${at === part ? share : Number(at < part)} 1`
      })
    },
    setPlaying(isPlaying) { play.textContent = isPlaying ? 'Pause' : 'Play' },
  }
}
