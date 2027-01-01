import { PHOTO } from './photo.mjs'

/** Turns one photo into a grid of small squares, each described by numbers a computer can learn from. */
export const CELL = 20
export const ACROSS = PHOTO.side / CELL
const CHANNELS = 3
const DARK = 70
const BRIGHT = 205
const SMALL = 1e-6
/** Each square is also described by what is around it, this many squares out. */
const AROUND = [1, 3, 6]
export const NAMES = ['green', 'light', 'warm', 'blue', 'rough', 'rougher', 'patchy', 'mixed', 'dark', 'bright', 'speckled', 'spotted', 'gray']
const FILLED = 0.98
/** A dot this much lighter or darker than the four around it is a speck. Trash is full of them, and bare dirt is not. */
const SPECK = 9
const BIG_SPECK = 22
const GRAY = 0.05

/** One number for every dot: how light it is, how green, and so on. Infrared is what makes plants stand out. */
function dotsOf({ color, infrared }) {
  const count = PHOTO.side ** 2
  const [light, green, warm, blue, isSeen] = Array.from({ length: 5 }, () => new Float32Array(count))
  for (let i = 0; i < count; i += 1) {
    const [r, g, b] = [color[i * CHANNELS], color[i * CHANNELS + 1], color[i * CHANNELS + 2]]
    const heat = infrared[i * CHANNELS]
    light[i] = (r + g + b) / CHANNELS
    green[i] = (heat - r) / (heat + r + SMALL)
    warm[i] = (r - b) / (r + b + SMALL)
    blue[i] = (b - g) / (b + g + SMALL)
    isSeen[i] = r + g + b + heat > 12 ? 1 : 0
  }
  return { light, green, warm, blue, isSeen }
}

function describe({ light, green, warm, blue, isSeen }, column, row) {
  const { side } = PHOTO
  const sums = { green: 0, light: 0, warm: 0, blue: 0, rough: 0, rougher: 0, light2: 0, warm2: 0, specks: 0, spots: 0, gray: 0, dark: 0, bright: 0, seen: 0 }
  for (let y = row * CELL; y < (row + 1) * CELL; y += 1) {
    for (let x = column * CELL; x < (column + 1) * CELL; x += 1) {
      const i = y * side + x
      const [right, down] = [light[y * side + Math.min(side - 1, x + 1)], light[Math.min(side - 1, y + 1) * side + x]]
      const [far, deep] = [light[y * side + Math.min(side - 1, x + 4)], light[Math.min(side - 1, y + 4) * side + x]]
      const [left, up] = [light[y * side + Math.max(0, x - 1)], light[Math.max(0, y - 1) * side + x]]
      const alone = Math.abs(light[i] - (left + right + up + down) / 4)
      sums.specks += alone > SPECK ? 1 : 0
      sums.spots += alone > BIG_SPECK ? 1 : 0
      sums.gray += Math.abs(warm[i]) < GRAY && green[i] < GRAY ? 1 : 0
      sums.seen += isSeen[i]
      sums.green += green[i]
      sums.light += light[i]
      sums.light2 += light[i] ** 2
      sums.warm += warm[i]
      sums.warm2 += warm[i] ** 2
      sums.blue += blue[i]
      sums.rough += Math.abs(light[i] - right) + Math.abs(light[i] - down)
      sums.rougher += Math.abs(light[i] - far) + Math.abs(light[i] - deep)
      sums.dark += light[i] < DARK ? 1 : 0
      sums.bright += light[i] > BRIGHT ? 1 : 0
    }
  }
  const mean = (name) => sums[name] / CELL ** 2
  const spread = (name) => Math.sqrt(Math.max(0, mean(`${name}2`) - mean(name) ** 2))
  return { isWhole: mean('seen') > FILLED, values: [mean('green'), mean('light'), mean('warm'), mean('blue'), mean('rough'), mean('rougher'), spread('light'), spread('warm'), mean('dark'), mean('bright'), mean('specks'), mean('spots'), mean('gray')] }
}

/** Averages of a square block around every square, counted quickly with running sums. */
function blurred(grid, reach) {
  const size = ACROSS + 1
  const sums = new Float64Array(size * size)
  for (let row = 0; row < ACROSS; row += 1) for (let column = 0; column < ACROSS; column += 1) sums[(row + 1) * size + column + 1] = grid[row * ACROSS + column] + sums[row * size + column + 1] + sums[(row + 1) * size + column] - sums[row * size + column]
  return Float32Array.from(grid, (_, at) => {
    const [row, column] = [Math.floor(at / ACROSS), at % ACROSS]
    const [top, left, bottom, right] = [Math.max(0, row - reach), Math.max(0, column - reach), Math.min(ACROSS, row + reach + 1), Math.min(ACROSS, column + reach + 1)]
    return (sums[bottom * size + right] - sums[top * size + right] - sums[bottom * size + left] + sums[top * size + left]) / ((bottom - top) * (right - left))
  })
}

/** Every square of a photo as one row of numbers: itself, its surroundings, and how it stands out from them. */
export function cellsOf(photo) {
  const dots = dotsOf(photo)
  const cells = Array.from({ length: ACROSS ** 2 }, (_, at) => describe(dots, at % ACROSS, Math.floor(at / ACROSS)))
  const grids = NAMES.map((_, n) => Float32Array.from(cells, ({ values }) => values[n]))
  const wider = AROUND.map((reach) => grids.map((grid) => blurred(grid, reach)))
  const [, , widest] = wider
  const away = Float32Array.from(cells, (_, at) => Math.hypot((at % ACROSS) - ACROSS / 2, Math.floor(at / ACROSS) - ACROSS / 2))
  const columns = [away, ...grids, ...wider.flat(), ...grids.map((grid, n) => grid.map((value, at) => wider[0][n][at] - widest[n][at]))]
  const rows = new Float32Array(cells.length * columns.length)
  columns.forEach((column, n) => column.forEach((value, at) => { rows[at * columns.length + n] = value }))
  return { width: columns.length, rows, isWhole: Uint8Array.from(cells, (cell) => Number(cell.isWhole)) }
}
