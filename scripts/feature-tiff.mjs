import { inflateSync } from 'node:zlib'
import { TAG, readTags } from '../server/tiff.mjs'
import { undoDecimalTrick, unpackLzw } from './feature-unpack.mjs'

/** Reads a small window out of a huge map file on the internet, without downloading the rest of it. */
const HEAD_BYTES = 131_072
const TRIES = 4
const WAIT_MS = 1000
const TIMEOUT_MS = 60_000
const PARTIAL = 206
const MOST_COPIES = 12
const LZW = 5
const DEFLATE = new Set([8, 32946])
const DECIMAL_TRICK = 3
const NO_TRICK = 1
const DECIMALS = 32
const WHOLE = 8
/** Some files name the middle of the first pixel, others its corner. This is where a file says which. */
const GEO_KEYS = 34735
const CORNER_OR_MIDDLE = 1025
const MIDDLE = 2
const KEY_SIZE = 4
const IS_GONE = new Set([403, 404])
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** Asks for some of the bytes of a file. Gives null when the file does not exist. */
export async function getPart(url, from, size) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { range: `bytes=${from}-${from + size - 1}` }, signal: AbortSignal.timeout(TIMEOUT_MS) })
      if (IS_GONE.has(response.status)) return null
      if (response.status !== PARTIAL) throw new Error(`${response.status} from ${new URL(url).host}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt >= TRIES) throw new Error(`Could not read part of ${url}: ${error.message}`, { cause: error })
      await pause(WAIT_MS * attempt)
    }
  }
}

/** Where each list of facts starts. The full picture comes first, then smaller copies of it. */
function listsIn(head) {
  const follow = (at, found) => {
    if (!at || found.length >= MOST_COPIES || at + 2 > head.length) return found
    const after = at + 2 + head.readUInt16LE(at) * 12
    return follow(after + 4 <= head.length ? head.readUInt32LE(after) : 0, [...found, at])
  }
  return follow(head.readUInt32LE(4), [])
}

function levelFrom(tags) {
  const one = (name, fallback = null) => tags.get(TAG[name])?.[0] ?? fallback
  return {
    width: one('width'), height: one('height'), side: one('tileWidth'), tall: one('tileHeight'), bits: one('bits'), packing: one('compression'), trick: one('predictor', NO_TRICK),
    starts: tags.get(TAG.tileAt), sizes: tags.get(TAG.tileSize),
  }
}

function namesMiddle(tags) {
  const keys = tags.get(GEO_KEYS) ?? []
  const at = keys.findIndex((key, i) => i >= KEY_SIZE && i % KEY_SIZE === 0 && key === CORNER_OR_MIDDLE)
  return at > 0 && keys[at + 3] === MIDDLE
}

const isKnown = ({ starts, packing }) => Boolean(starts) && (packing === LZW || DEFLATE.has(packing))

/** Opens a map file whose pixels are laid out in degrees. Gives null when there is no such file, or when it is one of the few old ones laid out another way. */
export async function openMap(url) {
  const head = await getPart(url, 0, HEAD_BYTES)
  const [first, ...rest] = head ? listsIn(head).map((at) => readTags(head, at)) : []
  if (!first) return null
  const full = levelFrom(first)
  const [scale, tie] = [first.get(TAG.pixelScale), first.get(TAG.tiePoint)]
  if (!isKnown(full) || !scale || !tie) return null
  const copies = rest.map(levelFrom).filter((l) => l.starts && l.width < full.width)
  const half = namesMiddle(first) ? 0.5 : 0
  return { url, west: tie[3] - half * scale[0], north: tie[4] + half * scale[1], wide: scale[0] * full.width, high: scale[1] * full.height, levels: [full, ...copies] }
}

export function unpackTile(packed, { side, tall, bits, packing, trick }) {
  const size = side * tall * (bits / 8)
  const bytes = packing === LZW ? unpackLzw(packed, size) : inflateSync(packed)
  if (bits === WHOLE && trick === NO_TRICK) return bytes
  if (bits === DECIMALS && trick === DECIMAL_TRICK) return undoDecimalTrick(bytes, side)
  throw new Error(`Pixels of ${bits} bits with trick ${trick} are not ones this reader knows`)
}

/** The smallest copy that is still at least as sharp as asked. */
export const levelFor = (map, degreesPerPixel) => map.levels.filter((l) => map.wide / l.width <= degreesPerPixel).at(-1) ?? map.levels[0]

async function loadTile(map, level, n) {
  if (!level.sizes[n]) return null
  return unpackTile(await getPart(map.url, level.starts[n], level.sizes[n]), level)
}

/** Reads the value at every spot. Spots outside this file come back as NaN. */
export async function valuesAt(map, spots, degreesPerPixel) {
  const level = levelFor(map, degreesPerPixel)
  const across = Math.ceil(level.width / level.side)
  const pixelOf = ({ lat, lon }) => ({ x: Math.floor(((lon - map.west) / map.wide) * level.width), y: Math.floor(((map.north - lat) / map.high) * level.height) })
  const isIn = ({ x, y }) => x >= 0 && y >= 0 && x < level.width && y < level.height
  const tileOf = ({ x, y }) => Math.floor(y / level.tall) * across + Math.floor(x / level.side)
  const pixels = spots.map(pixelOf)
  const needed = [...new Set(pixels.filter(isIn).map(tileOf))]
  const tiles = new Map(await Promise.all(needed.map(async (n) => [n, await loadTile(map, level, n)])))
  return pixels.map((p) => (isIn(p) ? tiles.get(tileOf(p))?.[(p.y % level.tall) * level.side + (p.x % level.side)] ?? NaN : NaN))
}
