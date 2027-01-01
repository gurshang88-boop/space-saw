import { inflateSync } from 'node:zlib'

/** Reads a plain PNG: 8 bits, red, green and blue, not interlaced. That is how the ground heights come. */
const START = 8
const CHANNELS = 3
const PLAIN = [8, 2, 0, 0, 0]
const KEEP_SAME = 0

function chunksOf(file) {
  const found = []
  for (let at = START; at + START < file.length;) {
    const size = file.readUInt32BE(at)
    found.push({ name: file.toString('latin1', at + 4, at + 8), body: file.subarray(at + 8, at + 8 + size) })
    at += size + 12
  }
  return found
}

/** PNG's own way to guess a value from the ones to the left, above, and above left. */
function closest(left, up, corner) {
  const guess = left + up - corner
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)]
  return a <= b && a <= c ? left : b <= c ? up : corner
}
const GUESS = { 0: () => KEEP_SAME, 1: (left) => left, 2: (left, up) => up, 3: (left, up) => (left + up) >> 1, 4: closest }

export function readPng(file) {
  const chunks = chunksOf(file)
  const head = chunks.find((c) => c.name === 'IHDR')?.body
  if (!head || PLAIN.some((want, i) => head[8 + i] !== want)) throw new Error('Not a PNG this reader knows')
  const [width, height] = [head.readUInt32BE(0), head.readUInt32BE(4)]
  const rows = inflateSync(Buffer.concat(chunks.filter((c) => c.name === 'IDAT').map((c) => c.body)))
  const row = width * CHANNELS
  const pixels = Buffer.alloc(row * height)
  for (let y = 0; y < height; y += 1) {
    const guess = GUESS[rows[y * (row + 1)]]
    for (let i = 0; i < row; i += 1) {
      const at = y * row + i
      const [left, up] = [i >= CHANNELS ? pixels[at - CHANNELS] : 0, y ? pixels[at - row] : 0]
      pixels[at] = rows[y * (row + 1) + 1 + i] + guess(left, up, y && i >= CHANNELS ? pixels[at - row - CHANNELS] : 0)
    }
  }
  return { width, height, pixels }
}
