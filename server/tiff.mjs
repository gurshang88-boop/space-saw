import { inflateSync } from 'node:zlib'

/** Reads the one kind of TIFF Carbon Mapper publishes for gas amounts: a single band of 32-bit numbers. */
export const TAG = { width: 256, height: 257, bits: 258, compression: 259, stripAt: 273, rowsPerStrip: 278, stripSize: 279, predictor: 317, tileWidth: 322, tileHeight: 323, tileAt: 324, tileSize: 325, sampleFormat: 339, pixelScale: 33550, tiePoint: 33922, geoText: 34737 }
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }
const PLAIN = 1
const DEFLATE = new Set([8, 32946])
const FLOAT = 3
const MAX_SIDE = 4000

/** The facts listed at one spot in the file. A file with smaller copies of its picture has one list for each. */
export function readTags(file, startAt = null) {
  if (file.toString('latin1', 0, 2) !== 'II' || file.readUInt16LE(2) !== 42) throw new Error('Not a TIFF this reader knows')
  const start = startAt ?? file.readUInt32LE(4)
  const read = { 1: (at) => file.readUInt8(at), 3: (at) => file.readUInt16LE(at), 4: (at) => file.readUInt32LE(at), 12: (at) => file.readDoubleLE(at) }
  const entries = Array.from({ length: file.readUInt16LE(start) }, (_, i) => {
    const at = start + 2 + i * 12
    const [tag, type, count] = [file.readUInt16LE(at), file.readUInt16LE(at + 2), file.readUInt32LE(at + 4)]
    if (!SIZE[type]) return [tag, null]
    const from = SIZE[type] * count <= 4 ? at + 8 : file.readUInt32LE(at + 8)
    if (type === 2) return [tag, file.toString('latin1', from, from + count)]
    return [tag, Array.from({ length: count }, (_, n) => read[type](from + n * SIZE[type]))]
  })
  return new Map(entries)
}

/** Each number is stored as the difference from the one to its left. Adds them back up. */
function undoPredictor(block, width) {
  const numbers = new Int32Array(block.buffer, block.byteOffset, Math.floor(block.length / 4))
  return Int32Array.from(numbers).map((value, i, all) => {
    if (i % width) all[i] = (all[i - 1] + value) | 0
    return all[i]
  })
}

function unpack(file, { from, size, compression, predictor, width }) {
  const packed = file.subarray(from, from + size)
  const bytes = Buffer.from(compression === PLAIN ? packed : inflateSync(packed))
  const aligned = Buffer.from(new Uint8Array(bytes).buffer)
  return new Float32Array(predictor === 2 ? undoPredictor(aligned, width).buffer : aligned.buffer)
}

/** Every number in a single-band picture of 32-bit numbers, row by row, just as stored. */
export function readFloats(file, tags = readTags(file)) {
  const one = (name, fallback) => tags.get(TAG[name])?.[0] ?? fallback
  const [width, height, compression] = [one('width'), one('height'), one('compression', PLAIN)]
  const isKnown = one('bits') === 32 && one('sampleFormat') === FLOAT && (compression === PLAIN || DEFLATE.has(compression)) && width <= MAX_SIDE && height <= MAX_SIDE
  if (!isKnown) throw new Error('Unexpected number file layout')
  const isTiled = tags.has(TAG.tileAt)
  const blockWidth = isTiled ? one('tileWidth') : width
  const blockHeight = isTiled ? one('tileHeight') : one('rowsPerStrip', height)
  const across = Math.ceil(width / blockWidth)
  const sizes = tags.get(isTiled ? TAG.tileSize : TAG.stripSize)
  const values = new Float32Array(width * height)
  tags.get(isTiled ? TAG.tileAt : TAG.stripAt).forEach((from, n) => {
    const block = unpack(file, { from, size: sizes[n], compression, predictor: one('predictor', 1), width: blockWidth })
    const [left, top] = [(n % across) * blockWidth, Math.floor(n / across) * blockHeight]
    for (let y = 0; y < blockHeight && top + y < height; y += 1) {
      for (let x = 0; x < blockWidth && left + x < width; x += 1) values[(top + y) * width + left + x] = block[y * blockWidth + x]
    }
  })
  return { width, height, values }
}

/** Returns { width, height, values, left, top, step, zone, south }. Empty pixels come back as 0. */
export function readGasTiff(file) {
  const tags = readTags(file)
  const zone = /UTM zone (\d+)([NS])/.exec(tags.get(TAG.geoText) ?? '')
  if (!zone) throw new Error('Unexpected gas file layout')
  const { width, height, values } = readFloats(file, tags)
  const [, , , east, north] = tags.get(TAG.tiePoint)
  return { width, height, values: values.map((value) => (Number.isFinite(value) && value > 0 ? value : 0)), left: east, top: north, step: tags.get(TAG.pixelScale)[0], zone: Number(zone[1]), south: zone[2] === 'S' }
}
