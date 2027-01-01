import { el } from '../../build.js'

/** Everyone who lives close to a landfill. Each little person is 10,000 real ones, and the white ones are kids. */
export const EACH = 10_000
const [ADULT, KID] = ['#5c5c5c', '#ffffff']
const TALL = 1.7
const FILL_MS = 1500
const TURN_MS = 1100
const POP_MS = 260
/** Mixes the kids in with everyone else, the same way every time. */
const MIX = 2654435761
const MOST_PIXELS = 2

/** Rows and columns that fill a space with this many people. */
export function gridFor(count, width, height) {
  const wide = Math.sqrt((width * height) / (count * TALL))
  const columns = Math.max(1, Math.ceil(width / wide))
  return { columns, rows: Math.ceil(count / columns), wide: width / columns, tall: height / Math.ceil(count / columns) }
}
const mixed = (at) => {
  const first = Math.imul(at + 1, MIX) >>> 0
  return Math.imul(first ^ (first >>> 15), MIX) >>> 0
}
/** Which of them are kids: exactly the right number, spread around. */
export function pickKids(count, kids) {
  const order = Array.from({ length: count }, (_, at) => at).sort((a, b) => mixed(a) - mixed(b))
  return new Set(order.slice(0, kids))
}

function drawPerson(brush, x, y, size) {
  brush.beginPath()
  brush.arc(x, y - size * 0.72, size * 0.2, 0, Math.PI * 2)
  brush.roundRect(x - size * 0.25, y - size * 0.46, size * 0.5, size * 0.46, [size * 0.2, size * 0.2, 0, 0])
  brush.fill()
}
const rise = (passed) => Math.min(1, Math.max(0, passed / POP_MS))

export function createPeople({ people, kids, isStill }) {
  const [count, young] = [Math.round(people / EACH), Math.round(kids / EACH)]
  const canvas = el('canvas', { class: 'people', role: 'img', 'aria-label': 'A crowd of small figures. Each one is 10,000 people. The white ones are kids.' })
  const who = pickKids(count, young)
  let [start, turned] = [null, null]

  function draw(now) {
    const { clientWidth: width, clientHeight: height } = canvas
    const sharp = Math.min(MOST_PIXELS, window.devicePixelRatio)
    if (canvas.width !== Math.round(width * sharp)) Object.assign(canvas, { width: Math.round(width * sharp), height: Math.round(height * sharp) })
    const brush = canvas.getContext('2d')
    brush.setTransform(sharp, 0, 0, sharp, 0, 0)
    brush.clearRect(0, 0, width, height)
    const { columns, rows, wide, tall } = gridFor(count, width, height)
    const size = Math.min(wide * 1.5, tall * 0.86)
    for (let at = 0; at < count; at += 1) {
      const [column, row] = [at % columns, Math.floor(at / columns)]
      const wait = (column / columns) * 0.8 + (row / rows) * 0.2
      const isOut = isStill ? 1 : rise(now - start - wait * FILL_MS)
      const isWhite = turned !== null && who.has(at) && (isStill || now - turned > wait * TURN_MS)
      brush.fillStyle = isWhite ? KID : ADULT
      if (isOut > 0) drawPerson(brush, (column + 0.5) * wide, (row + 1) * tall - tall * 0.07, size * isOut)
    }
  }
  function run(until) {
    requestAnimationFrame(function step(now) {
      start ??= now
      if (!canvas.isConnected) return
      draw(now)
      if (now < until()) requestAnimationFrame(step)
    })
  }
  return {
    element: canvas,
    start: () => run(() => start + FILL_MS + POP_MS),
    /** The kids turn white. */
    showKids() {
      turned = performance.now()
      run(() => turned + TURN_MS + POP_MS)
    },
  }
}
