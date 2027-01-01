import { ACROSS, CELL } from './cells.mjs'

/** What to teach with: which squares are trash, which are not, and which are too unclear to use either way. */
const HUNDRED = 100
/** Squares right at the edge of a marked box are half trash, so they teach nothing. */
const EDGE = 1
const [NO, YES, SKIP] = [0, 1, 2]

const middle = (n) => ((n + 0.5) * CELL) / HUNDRED
const isInside = ([left, top, right, bottom], x, y, extra = 0) => x > left - extra && x < right + extra && y > top - extra && y < bottom + extra

/** Says yes, no or skip for every square of one photo, from the boxes marked on it. */
export function answersFor({ trash, unsure = [] }, isWhole) {
  const edge = (EDGE * CELL) / HUNDRED
  return Uint8Array.from({ length: ACROSS ** 2 }, (_, at) => {
    const [x, y] = [middle(at % ACROSS), middle(Math.floor(at / ACROSS))]
    if (!isWhole[at] || unsure.some((box) => isInside(box, x, y))) return SKIP
    if (trash.some((box) => isInside(box, x, y))) return YES
    return trash.some((box) => isInside(box, x, y, edge)) ? SKIP : NO
  })
}

/** Puts the squares of many landfills into one pile to learn from. */
export function pile(photos) {
  const { width } = photos[0].cells
  const kept = photos.flatMap(({ cells, answers }) => Array.from(answers.keys()).filter((at) => answers[at] !== SKIP).map((at) => ({ cells, answers, at })))
  const rows = new Float32Array(kept.length * width)
  kept.forEach(({ cells, at }, n) => rows.set(cells.rows.subarray(at * width, (at + 1) * width), n * width))
  return { width, rows, isYes: Uint8Array.from(kept, ({ answers, at }) => Number(answers[at] === YES)) }
}

/** Splits landfills into groups. A landfill is only ever tested by a forest that has never seen it. */
export const foldsOf = (list, many) => Array.from({ length: many }, (_, n) => ({ test: list.filter((_, i) => i % many === n), train: list.filter((_, i) => i % many !== n) }))

/** Smooths how sure each square is with its neighbors, since trash comes in piles and not single squares. */
export function smooth(sure) {
  return Float32Array.from(sure, (_, at) => {
    const [row, column] = [Math.floor(at / ACROSS), at % ACROSS]
    let [sum, weight] = [0, 0]
    for (let y = Math.max(0, row - 1); y <= Math.min(ACROSS - 1, row + 1); y += 1) {
      for (let x = Math.max(0, column - 1); x <= Math.min(ACROSS - 1, column + 1); x += 1) {
        const w = x === column && y === row ? 2 : 1
        sum += sure[y * ACROSS + x] * w
        weight += w
      }
    }
    return sum / weight
  })
}

/** The one square the forest is most sure about. */
export const bestSquare = (sure, isAllowed = () => true) => sure.reduce((best, value, at) => (isAllowed(at) && (best < 0 || value > sure[best]) ? at : best), -1)
