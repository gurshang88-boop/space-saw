/** Reads what the AI saw: how sure it is, for each small square of a photo, that trash is lying there uncovered. */
import { LETTERS } from './year-math.js'

/** The photo is cut into this many squares each way. Each one is 20 metres wide. */
export const ACROSS = 60
export const SQUARE_M = 20
const MOST = LETTERS.length - 1
/** If it is never at least this sure, it says it cannot tell. */
export const SURE_ENOUGH = 0.7
/** Squares almost as clear as the clearest one belong to the same pile. */
const CLOSE_TO_BEST = 0.055
/** Fewer squares than this is a truck or a shadow, and not a pile. */
const FEWEST = 3

export const packSure = (sure) => Array.from(sure, (value) => LETTERS[Math.round(Math.min(1, Math.max(0, value)) * MOST)]).join('')
export function unpackSure(text) {
  if (text?.length !== ACROSS ** 2) throw new Error('What the AI saw here is not complete.')
  return Float32Array.from(text, (letter) => Math.max(0, LETTERS.indexOf(letter)) / MOST)
}

/** Finds piles: squares over the line that touch each other. The one holding the surest square comes first. */
export function pilesIn(sure, line, fewest) {
  const seen = new Uint8Array(sure.length)
  const piles = []
  for (let start = 0; start < sure.length; start += 1) {
    if (seen[start] || sure[start] < line) continue
    const cells = [start]
    seen[start] = 1
    for (let n = 0; n < cells.length; n += 1) {
      const [row, column] = [Math.floor(cells[n] / ACROSS), cells[n] % ACROSS]
      for (const [y, x] of [[row - 1, column], [row + 1, column], [row, column - 1], [row, column + 1]]) {
        const next = y * ACROSS + x
        if (y < 0 || x < 0 || y >= ACROSS || x >= ACROSS || seen[next] || sure[next] < line) continue
        seen[next] = 1
        cells.push(next)
      }
    }
    if (cells.length >= fewest) piles.push({ cells, best: cells.reduce((most, at) => Math.max(most, sure[at]), 0) })
  }
  return piles.sort((a, b) => b.best - a.best)
}

/** The one pile it is most sure about, and where its middle is, in metres east and north of the middle of the photo. Null when it cannot tell. */
export function trashIn(sure) {
  const best = sure.reduce((most, value) => Math.max(most, value), 0)
  if (best < SURE_ENOUGH) return null
  const [pile] = pilesIn(sure, best - CLOSE_TO_BEST, FEWEST)
  if (!pile) return null
  const mean = (pick) => pile.cells.reduce((sum, at) => sum + pick(at), 0) / pile.cells.length
  return { cells: pile.cells, sure: best, metres: pile.cells.length * SQUARE_M ** 2, spot: [(mean((at) => at % ACROSS) + 0.5 - ACROSS / 2) * SQUARE_M, (ACROSS / 2 - mean((at) => Math.floor(at / ACROSS)) - 0.5) * SQUARE_M] }
}
