import { gunzipSync } from 'node:zlib'
import { EARTH_ZOOM, earthTile } from '../scripts/earth.mjs'
import { getBytes, getJson } from '../scripts/http.mjs'
import { cached } from './cache.mjs'
import { LASER, laserTile } from './laser.mjs'
import { levelGround } from './level.mjs'
import { toPng } from './png.mjs'
import { SHARP, sharpTile } from './sharp.mjs'
import { SPARE, spareTile, stretchedEarth, stretchedSpare } from './spare.mjs'

/** Map pieces go through here once, then come from disk. That is what makes the site work without wifi. */
const OPTIONS = { tries: 3, timeoutMs: 12_000 }
/** Photos have a spare to fall back on, so there is no point in waiting long. */
const PHOTO_OPTIONS = { tries: 1, timeoutMs: 6_000 }
const SHARP_WAIT_MS = 8_000
const REST_MS = 60_000
const FAILS_IN_A_ROW = 3
const MISSING = 404
const NOT_SAVED = 'NOT_SAVED'
const PHOTOS = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile'
const HEIGHTS = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const BUILDINGS = 'https://tiles.openfreemap.org/planet'
let buildingsAddress = null

const missing = () => Object.assign(new Error('There is no such piece'), { status: MISSING })

/** Guards one server. After a few failures in a row it stops asking for a minute, so map pieces do not each wait to find out it is down. */
export function createGuard(name, { restMs = REST_MS, now = () => Date.now(), tell = (words) => process.stderr.write(words) } = {}) {
  let [fails, until] = [0, 0]
  return async (ask) => {
    if (now() < until) throw new Error(`The ${name} server is not answering`)
    // The first one after a rest goes to check. The others keep waiting until it is back.
    if (until) until = now() + restMs
    try {
      const found = await ask()
      ;[fails, until] = [0, 0]
      return found
    } catch (error) {
      fails = error.status === MISSING ? 0 : fails + 1
      if (!fails) until = 0
      if (fails === FAILS_IN_A_ROW) tell(`The ${name} server is not answering, so it gets a break and the next best one is used. ${error.message}\n`)
      if (fails >= FAILS_IN_A_ROW) until = now() + restMs
      throw error
    }
  }
}
const guards = { photo: createGuard('photo'), sharp: createGuard('sharp photo'), spare: createGuard('spare photo'), laser: createGuard('laser ground') }

/** Gives up waiting after a while. The work itself goes on, so it may still be saved for next time. */
function inTime(work, ms) {
  let timer = null
  const late = new Promise((_, stop) => { timer = setTimeout(() => stop(new Error(`No answer in ${ms / 1000} seconds`)), ms) })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

/** A saved copy, or null. Never asks the internet. */
async function saved(name) {
  try {
    return await cached(name, () => { throw Object.assign(new Error(name), { code: NOT_SAVED }) })
  } catch (error) {
    if (error.code === NOT_SAVED) return null
    throw error
  }
}

/** The building map changes its address with every weekly update, so ask for the current one. */
async function buildingUrl(z, x, y) {
  buildingsAddress ??= getJson(BUILDINGS, OPTIONS).then(({ tiles }) => tiles[0]).catch((error) => {
    buildingsAddress = null
    throw error
  })
  return (await buildingsAddress).replace('{z}', z).replace('{x}', x).replace('{y}', y)
}
const isZipped = (body) => body[0] === 0x1f && body[1] === 0x8b
async function buildingTile(z, x, y) {
  const body = await getBytes(await buildingUrl(z, x, y), OPTIONS)
  return isZipped(body) ? gunzipSync(body) : body
}

/** Closer than the satellite can see, its closest piece is stretched. That is made on the spot, so there is nothing more to save. */
async function closeSpare(z, x, y) {
  const times = 2 ** (z - SPARE.max)
  const file = await sparePhoto(SPARE.max, Math.floor(x / times), Math.floor(y / times))
  return file && stretchedSpare(file, times, x % times, y % times)
}

/** The softer photo: the Earth that ships with the project from far away, a satellite photo up close. Null where there is neither. */
async function sparePhoto(z, x, y) {
  if (z <= EARTH_ZOOM) return earthTile(z, x, y)
  if (z < SPARE.min) return stretchedEarth(z, x, y)
  if (z > SPARE.max) return closeSpare(z, x, y)
  try {
    return await cached(`tiles/spare/${z}/${x}/${y}`, () => guards.spare(async () => (await spareTile(z, x, y)) ?? Promise.reject(missing())))
  } catch (error) {
    // Out of reach is different from no scene there. With no piece at all, the map stretches a sharper one from farther away.
    return error.status === MISSING ? stretchedEarth(z, x, y) : null
  }
}

/** The real photo when it can be had. A spare is never saved as one, so the real one still gets its turn later. */
async function photoTile(z, x, y) {
  try {
    return { body: await cached(`tiles/photo/${z}/${x}/${y}`, () => guards.photo(() => getBytes(`${PHOTOS}/${z}/${y}/${x}`, PHOTO_OPTIONS))) }
  } catch {
    const body = await sparePhoto(z, x, y)
    return body && { body, isSpare: true, keep: 'no-cache' }
  }
}

/** No sharp photo is fine. The map shows the softer one below it. */
async function sharpPhoto(z, x, y) {
  try {
    return { body: (await saved(`tiles/sharp/${z}/${x}/${y}`)) ?? (await guards.sharp(() => inTime(sharpTile(z, x, y), SHARP_WAIT_MS))) }
  } catch {
    return null
  }
}

const save = (kind, load) => async (z, x, y) => ({ body: await cached(`tiles/${kind}/${z}/${x}/${y}`, () => load(z, x, y)) })
/** Open ocean, where no picture of the Earth ships. The same dark blue the page has behind the map, so it blends in. */
const SEA = { color: [11, 23, 34], side: 8 }
let sea = null
function seaTile() {
  sea ??= toPng(Uint8ClampedArray.from({ length: SEA.side ** 2 * SEA.color.length }, (_, at) => SEA.color[at % SEA.color.length]), SEA.side, SEA.side)
  return sea
}

const KINDS = {
  // The Earth that ships with the project. It never waits on anyone, so it goes under everything else.
  soft: { min: 0, max: EARTH_ZOOM, get: async (z, x, y) => ({ body: (await earthTile(z, x, y)) ?? seaTile() }) },
  photo: { min: 0, max: 16, get: photoTile },
  sharp: { ...SHARP, get: sharpPhoto },
  ground: { min: 0, max: LASER.max, get: (z, x, y) => (z < LASER.min ? groundTile(z, x, y) : closeGround(z, x, y)) },
  buildings: { min: 14, max: 14, get: save('buildings', buildingTile) },
}

/** Heights as they came are saved as they came. The copy without survey errors is saved next to them. */
async function groundTile(z, x, y) {
  const raw = await cached(`tiles/ground/${z}/${x}/${y}`, () => getBytes(`${HEIGHTS}/${z}/${x}/${y}.png`, OPTIONS))
  try {
    return { body: await cached(`tiles/level/${z}/${x}/${y}`, async () => levelGround(raw)) }
  } catch (error) {
    // Bumpy ground is better than no ground.
    process.stderr.write(`Could not smooth a piece of ground: ${error.message}\n`)
    return { body: raw }
  }
}
/** Laser-measured ground for close up. Where there is none, the map stretches the coarser ground from one step out. */
async function closeGround(z, x, y) {
  try {
    return { body: await cached(`tiles/laser/${z}/${x}/${y}`, () => guards.laser(async () => (await laserTile(z, x, y)) ?? Promise.reject(missing()))) }
  } catch {
    return null
  }
}

/** How each kind of picture starts. The name has to match what is really inside. */
const STARTS = [[Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg'], [Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png'], [Buffer.from('RIFF'), 'image/webp']]
export const typeOf = (body) => STARTS.find(([start]) => body.subarray(0, start.length).equals(start))?.[1] ?? 'application/x-protobuf'

/** Returns { type, body }, or null when there is no such piece. A spare photo also says isSpare. */
export async function tile(kind, z, x, y) {
  const source = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null
  const limit = 2 ** z
  if (!source || z < source.min || z > source.max || x >= limit || y >= limit) return null
  try {
    const found = await source.get(z, x, y)
    return found?.body ? { ...found, type: typeOf(found.body) } : null
  } catch (error) {
    if (error.status === MISSING) return null
    throw error
  }
}
