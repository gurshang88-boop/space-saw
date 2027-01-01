import { el } from '../build.js'
import { WIDE_SCREEN } from '../room.js'
import { createWords } from './words.js'

/**
 * What the audience sees. The real app is always running underneath, and it is shown in one of three ways:
 * full (only its 3D world), window (with its own buttons, next to our words), or covered by a full-screen piece.
 */
const LEAVE_MS = 520
/** Next to the words the app is shown smaller, so its own words get bigger. On a phone it has less room, so they get smaller. */
const WINDOW_TEXT = { wide: '116%', narrow: '84%' }
const OPEN_MS = 900
/** The zoom goes through a thick part of the first letter. How far into the letter that is depends on the letter. */
const THICK_PART = { T: 0.3, W: 0.24 }
const USUAL_THICK_PART = 0.13
const WIDTH_PER_LETTER = 0.6

export function createStage({ frame, isStill }) {
  const words = createWords({ isStill })
  const [covers, titles] = [el('div', { class: 'covers' }), el('div', { class: 'titles' })]
  const app = () => frame.contentWindow.spaceSaw

  function leave(node, ms) {
    node.classList.add('out')
    setTimeout(() => node.remove(), isStill ? 0 : ms)
  }
  /** Puts a full-screen piece over the app, or takes it away. */
  function cover(piece = null) {
    ;[...covers.children].forEach((old) => leave(old, LEAVE_MS))
    document.body.toggleAttribute('data-covered', Boolean(piece))
    if (piece) covers.append(el('section', { class: 'cover' }, piece))
  }
  return {
    elements: [covers, words.element, titles],
    say: words.say, setFigure: words.setFigure, cover,
    /** full: how much of the left and the bottom the words take, from 0 to 1. window: the app with its own words. */
    look(how, { left = 0, bottom = 0 } = {}) {
      document.body.dataset.look = how
      const page = frame.contentDocument.body
      const isWide = window.innerWidth > WIDE_SCREEN
      // On a phone all words sit at the bottom.
      if (how === 'full') page.dataset.bare = isWide ? `${left} ${bottom}` : `0 ${Math.max(left, bottom)}`
      else delete page.dataset.bare
      page.parentElement.style.fontSize = how === 'window' ? WINDOW_TEXT[isWide ? 'wide' : 'narrow'] : ''
      app()?.world.camera.fit()
    },
    /** A white page with giant letters cut out of it. The app shows through them, and open() flies through one. */
    title(name) {
      words.clear()
      const lines = name.split(' ')
      const longest = Math.max(...lines.map((line) => line.length))
      const text = el('h2', {}, lines.map((line) => el('span', {}, line)))
      const page = el('section', { class: 'title' }, text)
      page.style.setProperty('--letters', longest * WIDTH_PER_LETTER)
      page.style.setProperty('--lines', lines.length)
      page.style.setProperty('--through', `${THICK_PART[name[0]] ?? USUAL_THICK_PART}em`)
      titles.replaceChildren(page)
      return {
        open() {
          page.classList.add('open')
          setTimeout(() => page.remove(), isStill ? 0 : OPEN_MS)
          return isStill ? 0 : OPEN_MS
        },
      }
    },
    /** An empty stage, ready for whatever comes next. */
    clear() {
      words.clear()
      cover(null)
      titles.replaceChildren()
    },
  }
}
