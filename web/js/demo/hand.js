import { svg } from '../build.js'

/** The pointer that presses the app's own buttons, so everyone can see what is being used. */
const ARROW = 'M2 1.5v18.2l4.7-4.4 3 7 3.3-1.4-3-6.9h6.6z'
const MOVE_MS = 650
const TAP_MS = 180
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

export function createHand({ frame, isStill }) {
  const element = svg('svg', { id: 'hand', viewBox: '0 0 20 24', 'aria-hidden': 'true' }, svg('path', { d: ARROW }))
  document.body.append(element)

  return {
    /** Glides to something inside the app. x says how far along it to point, from 0 to 1. */
    async to(target, x = 0.5) {
      const [outer, inner] = [frame.getBoundingClientRect(), target.getBoundingClientRect()]
      // The app can be shown smaller than it really is, next to the words.
      const size = outer.width / (frame.clientWidth || outer.width)
      element.style.translate = `${outer.left + (inner.left + inner.width * x) * size}px ${outer.top + (inner.top + inner.height * 0.55) * size}px`
      element.classList.add('on')
      await pause(isStill ? 0 : MOVE_MS)
    },
    down: () => element.classList.add('down'),
    up: () => element.classList.remove('down'),
    async tap() {
      element.classList.add('down')
      await pause(TAP_MS)
      element.classList.remove('down')
    },
    hide: () => element.classList.remove('on', 'down'),
  }
}
