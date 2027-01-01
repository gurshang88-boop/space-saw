import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { inflate } from 'node:zlib'
import { distanceKm } from '../finder/geo.mjs'
import { spotIn } from '../scripts/around.mjs'
import { SIDE, earthColors, stretchPart } from '../scripts/earth.mjs'
import { toPng } from './png.mjs'
import { readPng } from './read-png.mjs'
import { TAG, readTags } from './tiff.mjs'

/** Softer spare photos for when the main photo server is down: Sentinel-2, 10 metres a pixel, free from an open AWS bucket. */
const BUCKET = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs'
export const SPARE = { min: 9, max: 14 }
/** Every scene is a square this many metres wide. */
export const SCENE_M = 109_800
const HEAD_BYTES = 16_384
const TIMEOUT_MS = 15_000
const TRIES = 2
const CHANNELS = 3
const MOST_BLOCKS = 40
const MOST_SCENES = 8
const FARTHEST_KM = 160
/** The edge of a scene fades into what is below it over this many metres, so no hard line shows. */
const FADE_M = 8000
const NEARLY_ALL = 0.004
const STEPS = 16
const EARTH_ROUND_M = 40_075_016
const SAFE = { a: 6378137, e2: 0.00669437999014, k0: 0.9996, middle: 500_000 }
const rad = (deg) => (deg * Math.PI) / 180
const unzip = promisify(inflate)

/** The other way around from utmToLonLat: longitude and latitude into UTM metres, north of the equator. */
export function lonLatToUtm({ lon, lat }, zone) {
  const { a, e2, k0, middle } = SAFE
  const ep2 = e2 / (1 - e2)
  const [sin, cos, tan] = [Math.sin(rad(lat)), Math.cos(rad(lat)), Math.tan(rad(lat))]
  const n = a / Math.sqrt(1 - e2 * sin ** 2)
  const [t, c, d] = [tan ** 2, ep2 * cos ** 2, cos * rad(lon - (zone * 6 - 183))]
  const along = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * rad(lat) - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * rad(lat)) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * rad(lat)) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * rad(lat)))
  const east = middle + k0 * n * (d + ((1 - t + c) * d ** 3) / 6 + ((5 - 18 * t + t ** 2 + 72 * c - 58 * ep2) * d ** 5) / 120)
  const north = k0 * (along + n * tan * (d ** 2 / 2 + ((5 - t + 9 * c + 4 * c ** 2) * d ** 4) / 24 + ((61 - 58 * t + t ** 2 + 600 * c - 330 * ep2) * d ** 6) / 720))
  return [east, north]
}

/** Where a scene lives in the bucket. Its name says everything, like S2A_10TDQ_20250705_1_L2A. */
export function folderOf(id) {
  const [, zone, band, square, year, month] = /^S2[A-Z]_(\d{1,2})([A-Z])([A-Z]{2})_(\d{4})(\d{2})\d{2}_\d+_L2A$/.exec(id) ?? []
  if (!zone) throw new Error(`Not a scene name: ${id}`)
  return `${BUCKET}/${Number(zone)}/${band}/${square}/${year}/${Number(month)}/${id}`
}

/** Loads only a part of a big file. */
async function readPart(url, from, size, triesLeft = TRIES - 1) {
  try {
    const response = await fetch(url, { headers: { 'user-agent': 'space-saw/0.1', range: `bytes=${from}-${from + size - 1}` }, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (response.status !== 206) throw new Error(`${response.status} from ${new URL(url).host}`)
    return Buffer.from(await response.arrayBuffer())
  } catch (error) {
    if (triesLeft > 0) return readPart(url, from, size, triesLeft - 1)
    throw new Error(`Could not load a part of ${url}: ${error.message}`, { cause: error })
  }
}

/** The same picture is stored at several sizes. Lists them, sharpest first. */
export function sizesIn(head) {
  const sizes = []
  for (let start = head.readUInt32LE(4); start;) {
    const tags = readTags(head, start)
    const one = (name) => tags.get(TAG[name])?.[0]
    if (one('bits') !== 8 || one('compression') !== 8 || one('predictor') !== 2) throw new Error('Unexpected photo file layout')
    sizes.push({ width: one('width'), height: one('height'), block: one('tileWidth'), at: tags.get(TAG.tileAt), bytes: tags.get(TAG.tileSize), step: SCENE_M / one('width') })
    start = head.readUInt32LE(start + 2 + head.readUInt16LE(start) * 12)
  }
  return sizes
}

/** Remembers what a job made. A job that failed is forgotten, so it can be tried again. */
function remember(most) {
  const kept = new Map()
  return (name, make) => {
    const work = kept.get(name) ?? make()
    kept.delete(name)
    kept.set(name, work)
    if (kept.size > most) kept.delete(kept.keys().next().value)
    work.catch(() => kept.delete(name))
    return work
  }
}
const heads = remember(Infinity)
const blocks = remember(MOST_BLOCKS)

export const sizesOf = (id) => heads(id, async () => sizesIn(await readPart(`${folderOf(id)}/TCI.tif`, 0, HEAD_BYTES)))
const openBlock = (id, size, n) => blocks(`${id}/${size.width}/${n}`, async () => {
  const colors = await unzip(await readPart(`${folderOf(id)}/TCI.tif`, size.at[n], size.bytes[n]))
  // Each color is stored as the difference from the pixel to its left. Adds them back up.
  const row = size.block * CHANNELS
  for (let i = 0; i < colors.length; i += 1) if (i % row >= CHANNELS) colors[i] += colors[i - CHANNELS]
  return colors
})

/** Every pixel of a scene inside a box, counted in pixels from its top left corner. */
export async function readBox(id, size, { x0, y0, x1, y1 }) {
  const width = x1 - x0 + 1
  const colors = new Uint8Array(width * (y1 - y0 + 1) * CHANNELS)
  const across = Math.ceil(size.width / size.block)
  const [first, last] = [[x0, y0], [x1, y1]].map((corner) => corner.map((n) => Math.floor(n / size.block)))
  const wanted = Array.from({ length: (last[0] - first[0] + 1) * (last[1] - first[1] + 1) }, (_, i) => [first[0] + (i % (last[0] - first[0] + 1)), first[1] + Math.floor(i / (last[0] - first[0] + 1))])
  await Promise.all(wanted.map(async ([column, row]) => {
    const block = await openBlock(id, size, row * across + column)
    const [left, top] = [column * size.block, row * size.block]
    const [from, to] = [Math.max(x0, left), Math.min(x1, left + size.block - 1)]
    for (let y = Math.max(y0, top); y <= Math.min(y1, top + size.block - 1); y += 1) {
      const start = ((y - top) * size.block + from - left) * CHANNELS
      colors.set(block.subarray(start, start + (to - from + 1) * CHANNELS), ((y - y0) * width + from - x0) * CHANNELS)
    }
  }))
  return { x0, y0, width, height: y1 - y0 + 1, colors }
}

/** Where each corner of a coarse net over the map piece lands inside a scene, in metres from its top left. */
function netOver(piece, scene) {
  const side = STEPS + 1
  const spots = Array.from({ length: side * side }, (_, i) => {
    const [east, north] = lonLatToUtm(spotIn(piece, (i % side) / STEPS, Math.floor(i / side) / STEPS), scene.zone)
    return [east - scene.left, scene.top - north]
  })
  const [wide, tall] = [spots.map(([x]) => x), spots.map(([, y]) => y)]
  return { side, spots, box: { x0: Math.min(...wide), x1: Math.max(...wide), y0: Math.min(...tall), y1: Math.max(...tall) } }
}
const isOver = ({ box }) => box.x1 > 0 && box.y1 > 0 && box.x0 < SCENE_M && box.y0 < SCENE_M

/** Straight-line guess between the four closest corners of the net. */
function placeIn({ side, spots }, i) {
  const [x, y] = [(((i % SIDE) + 0.5) / SIDE) * STEPS, ((Math.floor(i / SIDE) + 0.5) / SIDE) * STEPS]
  const [column, row] = [Math.floor(x), Math.floor(y)]
  const [a, b, at] = [x - column, y - row, row * side + column]
  const mix = (n) => (spots[at][n] * (1 - a) + spots[at + 1][n] * a) * (1 - b) + (spots[at + side][n] * (1 - a) + spots[at + side + 1][n] * a) * b
  return [mix(0), mix(1)]
}

/** Adds one scene to the painting wherever something is still missing. */
async function paint(painting, net, id, size) {
  const limit = (metres, extra) => Math.min(size.width - 1, Math.max(0, Math.floor(metres / size.step - 0.5) + extra))
  const box = { x0: limit(net.box.x0, 0), y0: limit(net.box.y0, 0), x1: limit(net.box.x1, 1), y1: limit(net.box.y1, 1) }
  const { colors, width, height } = await readBox(id, size, box)
  // Black in all three colors means the satellite saw nothing there.
  const isSeen = (at) => colors[at] || colors[at + 1] || colors[at + 2]
  for (let i = 0; i < SIDE * SIDE; i += 1) {
    const [x, y] = placeIn(net, i)
    const fade = Math.min(1, Math.min(x, y, SCENE_M - x, SCENE_M - y) / FADE_M) * painting.missing[i]
    if (fade <= 0) continue
    const [fx, fy] = [Math.min(width - 1.001, Math.max(0, x / size.step - 0.5 - box.x0)), Math.min(height - 1.001, Math.max(0, y / size.step - 0.5 - box.y0))]
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)]
    const [a, b, at, down] = [fx - x0, fy - y0, (y0 * width + x0) * CHANNELS, width * CHANNELS]
    if (![at, at + CHANNELS, at + down, at + down + CHANNELS].every(isSeen)) continue
    for (let c = 0; c < CHANNELS; c += 1) painting.colors[i * CHANNELS + c] += fade * ((colors[at + c] * (1 - a) + colors[at + CHANNELS + c] * a) * (1 - b) + (colors[at + down + c] * (1 - a) + colors[at + down + CHANNELS + c] * a) * b)
    painting.missing[i] -= fade
  }
}

let plan = null
/** Which scenes were picked for each landfill, by scripts/spare.mjs. */
function readPlan() {
  plan ??= (async () => {
    const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'))
    const [{ scenes, landfills }, { dumps }] = await Promise.all([read('data/spare.json'), read('web/data/world.json')])
    return { scenes, landfills: dumps.filter((d) => landfills[d.id]).map(({ id, lat, lon }) => ({ lat, lon, scenes: landfills[id] })) }
  })().catch((error) => {
    plan = null
    throw error
  })
  return plan
}

/** Scene names for a spot, the closest landfill's first. */
export function scenesNear(spot, landfills) {
  const near = landfills.map((l) => ({ km: distanceKm(spot, l), scenes: l.scenes })).filter(({ km }) => km < FARTHEST_KM)
  return [...new Set(near.sort((a, b) => a.km - b.km).flatMap((l) => l.scenes))]
}

/** The smallest stored size that is still as sharp as the map piece. */
export function sizeFor(sizes, metresPerPixel) {
  return sizes.findLast(({ step }) => step <= metresPerPixel) ?? sizes[0]
}

const pngOf = (colors) => toPng(Uint8ClampedArray.from(colors), SIDE, SIDE)

/** A part of a spare piece, stretched for a closer look. */
export const stretchedSpare = (file, times, column, row) => pngOf(stretchPart(readPng(file).pixels, times, column, row))

/** The Earth that ships, stretched for a closer look. Null where none ships. */
export async function stretchedEarth(z, x, y) {
  const colors = await earthColors(z, x, y)
  return colors && pngOf(colors)
}

/** One spare photo piece as a PNG, or null where no scene was picked. */
export async function spareTile(z, x, y) {
  const { scenes, landfills } = await readPlan()
  const [piece, middle] = [{ z, x, y }, spotIn({ z, x, y }, 0.5, 0.5)]
  const metresPerPixel = (EARTH_ROUND_M * Math.cos(rad(middle.lat))) / 2 ** z / SIDE
  const painting = { colors: new Float32Array(SIDE * SIDE * CHANNELS), missing: new Float32Array(SIDE * SIDE).fill(1) }
  const isDone = () => painting.missing.every((part) => part < NEARLY_ALL)
  const over = scenesNear(middle, landfills).map((id) => ({ id, net: netOver(piece, scenes[id]) })).filter(({ net }) => isOver(net)).slice(0, MOST_SCENES)
  for (const { id, net } of over) if (!isDone()) await paint(painting, net, id, sizeFor(await sizesOf(id), metresPerPixel))
  if (painting.missing.every((part) => part === 1)) return null
  const below = isDone() ? null : await earthColors(z, x, y)
  return pngOf(painting.colors.map((value, i) => value + painting.missing[Math.floor(i / CHANNELS)] * (below?.[i] ?? 0)))
}
