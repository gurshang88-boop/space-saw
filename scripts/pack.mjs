import { copyFile, mkdir, rm, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LASER } from '../server/laser.mjs'
import { tile } from '../server/tiles.mjs'
import { flightPieces } from '../web/js/pieces.js'
import { load } from './files.mjs'
import { mapLimit } from './http.mjs'

/**
 * Packs the map pieces of the landfills people open first, so the site never has to ask another server for them.
 * Run it right before putting the site up. Everything it copies is public data the site shows anyway.
 */
const FIRST_FEW = 4
const AT_ONCE = 6
/** Softer photos farther out than this come from a fast server, and the bundled Earth is under them anyway. */
const PHOTO_FROM = 12
const BYTES_PER_MB = 1_000_000
const FROM = new URL('../data/cache/', import.meta.url)
const TO = new URL('../data/packed/', import.meta.url)

/** The saved files behind one map piece. Hills are kept twice: as they came, and with survey errors taken out. */
export function filesFor(address) {
  const [, kind, z, x, y] = address.split('/')
  if (kind !== 'ground') return [`tiles/${kind}/${z}/${x}/${y}`]
  return Number(z) < LASER.min ? [`tiles/ground/${z}/${x}/${y}`, `tiles/level/${z}/${x}/${y}`] : [`tiles/laser/${z}/${x}/${y}`]
}

/** Only the slow ones are worth the space: the sharpest photos, the laser hills, and the photos right under them. */
export function isWorthPacking(address) {
  const [, kind, zoom] = address.split('/')
  return kind === 'sharp' || (kind === 'ground' && Number(zoom) >= LASER.min) || (kind === 'photo' && Number(zoom) >= PHOTO_FROM)
}

async function pack(address) {
  const [, kind, z, x, y] = address.split('/')
  const found = await tile(kind, Number(z), Number(x), Number(y)).catch(() => null)
  if (!found || found.isSpare) return 0
  const sizes = await Promise.all(filesFor(address).map(async (name) => {
    const to = new URL(name, TO)
    await mkdir(dirname(fileURLToPath(to)), { recursive: true })
    await copyFile(new URL(name, FROM), to)
    return (await stat(to)).size
  }))
  return sizes.reduce((sum, size) => sum + size, 0)
}

async function run() {
  const [{ dumps, summary }, past] = await Promise.all([load('web/data/world.json'), load('web/data/past.json')])
  const wanted = new Set([...summary.inspect.slice(0, FIRST_FEW).map(({ id }) => id), past.followed])
  const addresses = [...new Set(dumps.filter(({ id }) => wanted.has(id)).flatMap(flightPieces))].filter(isWorthPacking)
  await rm(TO, { recursive: true, force: true })
  const sizes = await mapLimit(addresses, AT_ONCE, pack)
  process.stdout.write(`Packed ${sizes.filter(Boolean).length} of ${addresses.length} map pieces for ${wanted.size} landfills, ${Math.round(sizes.reduce((a, b) => a + b, 0) / BYTES_PER_MB)} MB\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run()
