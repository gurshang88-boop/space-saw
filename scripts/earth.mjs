import { readFile } from 'node:fs/promises'

/** The picture of the whole Earth that ships with this project: NASA's Blue Marble, cut into map pieces. */
const FOLDER = new URL('../data/earth/', import.meta.url)
export const EARTH_ZOOM = 6
export const SIDE = 256
const CHANNELS = 3
const MOST_READ = 16

/** One piece as JPEG bytes, or null where none ships. */
export async function earthTile(z, x, y) {
  try {
    return await readFile(new URL(`${z}/${x}/${y}.jpg`, FOLDER))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

const MARK = { quantities: 0xdb, frame: 0xc0, codes: 0xc4, scan: 0xda }
const BLOCK = 8
const CELLS = 64
const LONGEST_CODE = 16
const MIDDLE = 128
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]
const WAVE = Float64Array.from({ length: CELLS }, (_, i) => 0.5 * (i % BLOCK ? 1 : Math.SQRT1_2) * Math.cos(((2 * Math.floor(i / BLOCK) + 1) * (i % BLOCK) * Math.PI) / 16))

/** The four kinds of notes at the top of a JPEG that say how to unpack it. */
const NOTES = {
  [MARK.quantities]: (note, found) => {
    for (let at = 0; at < note.length; at += 1 + CELLS) found.quantities[note[at]] = note.subarray(at + 1, at + 1 + CELLS)
  },
  [MARK.frame]: (note, found) => {
    found.size = { height: note.readUInt16BE(1), width: note.readUInt16BE(3) }
    found.colors = Array.from({ length: note[5] }, (_, i) => note.subarray(6 + i * 3)).map(([, share, table]) => ({ wide: share >> 4, tall: share & 15, table }))
  },
  [MARK.codes]: (note, found) => {
    for (let at = 0; at < note.length;) {
      const counts = note.subarray(at + 1, at + 1 + LONGEST_CODE)
      const total = counts.reduce((a, b) => a + b, 0)
      found.codes[note[at]] = { counts, values: note.subarray(at + 1 + LONGEST_CODE, at + 1 + LONGEST_CODE + total) }
      at += 1 + LONGEST_CODE + total
    }
  },
}

function readNotes(file) {
  const found = { quantities: {}, codes: {} }
  let at = 2
  while (file[at + 1] !== MARK.scan) {
    if (file[at] !== 0xff) throw new Error('Not a JPEG this reader knows')
    const size = file.readUInt16BE(at + 2)
    NOTES[file[at + 1]]?.(file.subarray(at + 4, at + 2 + size), found)
    at += 2 + size
  }
  if (found.colors?.length !== CHANNELS) throw new Error('Not a JPEG this reader knows')
  const picks = found.colors.map((_, i) => file[at + 6 + i * 2])
  return { ...found, colors: found.colors.map((color, i) => ({ ...color, first: found.codes[picks[i] >> 4], rest: found.codes[16 + (picks[i] & 15)] })), packed: file.subarray(at + 2 + file.readUInt16BE(at + 2)) }
}

/** Reads the packed part a few bits at a time. A zero after 255 is only there as filler. */
function createBits(packed) {
  let [at, held, left] = [0, 0, 0]
  function bit() {
    if (!left) {
      held = packed[at] ?? 0
      at += held === 0xff ? 2 : 1
      left = 8
    }
    left -= 1
    return (held >> left) & 1
  }
  return {
    code({ counts, values }) {
      let [code, first, passed] = [0, 0, 0]
      for (let i = 0; i < LONGEST_CODE; i += 1) {
        code = (code << 1) | bit()
        if (code - first < counts[i]) return values[passed + code - first]
        passed += counts[i]
        first = (first + counts[i]) << 1
      }
      throw new Error('Damaged JPEG')
    },
    number(size) {
      let value = 0
      for (let i = 0; i < size; i += 1) value = (value << 1) | bit()
      return size && value < 1 << (size - 1) ? value - (1 << size) + 1 : value
    },
  }
}

/** Turns waves back into brightness, first along the rows and then down the columns. */
function unwave(waves) {
  const half = new Float64Array(CELLS)
  const cells = new Float64Array(CELLS)
  for (let i = 0; i < CELLS; i += 1) for (let u = 0; u < BLOCK; u += 1) half[i] += waves[(i & 56) + u] * WAVE[(i & 7) * BLOCK + u]
  for (let i = 0; i < CELLS; i += 1) for (let v = 0; v < BLOCK; v += 1) cells[i] += half[v * BLOCK + (i & 7)] * WAVE[(i >> 3) * BLOCK + v]
  return cells
}

function readBlock(bits, color, quantities, before) {
  const waves = new Float64Array(CELLS)
  const middle = before + bits.number(bits.code(color.first))
  waves[0] = middle * quantities[0]
  for (let i = 1; i < CELLS; i += 1) {
    const code = bits.code(color.rest)
    const size = code & 15
    if (!size && code !== 0xf0) break
    i += code >> 4
    if (size) waves[ZIGZAG[i]] = bits.number(size) * quantities[i]
  }
  return { middle, cells: unwave(waves) }
}

/** Unpacks the plain kind of JPEG that ships in data/earth into { width, height, data }, three bytes a pixel. */
export function readJpeg(file) {
  const { size: { width, height }, colors, quantities, packed } = readNotes(file)
  const [wide, tall] = [Math.max(...colors.map((c) => c.wide)), Math.max(...colors.map((c) => c.tall))]
  const [across, down] = [Math.ceil(width / (wide * BLOCK)), Math.ceil(height / (tall * BLOCK))]
  const planes = colors.map((c) => ({ ...c, before: 0, row: across * c.wide * BLOCK, cells: new Float32Array(across * c.wide * BLOCK * down * c.tall * BLOCK) }))
  const bits = createBits(packed)
  for (let group = 0; group < across * down; group += 1) {
    for (const plane of planes) {
      for (let n = 0; n < plane.wide * plane.tall; n += 1) {
        const { middle, cells } = readBlock(bits, plane, quantities[plane.table], plane.before)
        plane.before = middle
        const left = ((group % across) * plane.wide + (n % plane.wide)) * BLOCK
        const top = (Math.floor(group / across) * plane.tall + Math.floor(n / plane.wide)) * BLOCK
        for (let i = 0; i < CELLS; i += 1) plane.cells[(top + (i >> 3)) * plane.row + left + (i & 7)] = cells[i]
      }
    }
  }
  const data = new Uint8ClampedArray(width * height * CHANNELS)
  const [light, blue, red] = planes.map((plane) => (x, y) => plane.cells[Math.floor((y * plane.tall) / tall) * plane.row + Math.floor((x * plane.wide) / wide)])
  for (let i = 0; i < width * height; i += 1) {
    const [x, y] = [i % width, Math.floor(i / width)]
    const [l, b, r] = [light(x, y) + MIDDLE, blue(x, y), red(x, y)]
    data[i * 3] = l + 1.402 * r
    data[i * 3 + 1] = l - 0.344136 * b - 0.714136 * r
    data[i * 3 + 2] = l + 1.772 * b
  }
  return { width, height, data }
}

const opened = new Map()
/** Unpacks a piece once and remembers the last few. */
function openEarth(x, y) {
  const name = `${x}/${y}`
  if (!opened.has(name)) opened.set(name, earthTile(EARTH_ZOOM, x, y).then((file) => file && readJpeg(file)))
  if (opened.size > MOST_READ) opened.delete(opened.keys().next().value)
  return opened.get(name)
}

/** One part of a piece, stretched to a full piece. times is how much closer it is, and the part is counted from the top left. */
export function stretchPart(from, times, column, row) {
  const colors = new Float32Array(SIDE * SIDE * CHANNELS)
  const last = SIDE - 1
  const spot = (at, part) => Math.min(last, Math.max(0, part * (SIDE / times) + (at + 0.5) / times - 0.5))
  const down = SIDE * CHANNELS
  for (let i = 0; i < SIDE * SIDE; i += 1) {
    const [fx, fy] = [spot(i % SIDE, column), spot(Math.floor(i / SIDE), row)]
    const [x0, y0] = [Math.min(last - 1, Math.floor(fx)), Math.min(last - 1, Math.floor(fy))]
    const [a, b] = [fx - x0, fy - y0]
    for (let c = 0; c < CHANNELS; c += 1) {
      const at = (y0 * SIDE + x0) * CHANNELS + c
      colors[i * CHANNELS + c] = (from[at] * (1 - a) + from[at + CHANNELS] * a) * (1 - b) + (from[at + down] * (1 - a) + from[at + down + CHANNELS] * a) * b
    }
  }
  return colors
}

/** Colors for a closer piece, stretched from the closest zoom that ships. Null where none ships. */
export async function earthColors(z, x, y) {
  const times = 2 ** (z - EARTH_ZOOM)
  const from = await openEarth(Math.floor(x / times), Math.floor(y / times))
  return from && stretchPart(from.data, times, x % times, y % times)
}
