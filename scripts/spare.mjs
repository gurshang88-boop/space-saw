import { fileURLToPath } from 'node:url'
import { SCENE_M, folderOf, lonLatToUtm, readBox, sizeFor, sizesOf } from '../server/spare.mjs'
import { load, loadIfThere, save } from './files.mjs'
import { getJson, mapLimit } from './http.mjs'

/** Picks one clear satellite scene for each landfill, plus the ones next to it when the landfill sits near an edge. */
const LIST = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/?list-type=2&delimiter=/&prefix='
const FOLDER = 'sentinel-s2-l2a-cogs'
const PICKS = 'data/spare.json'
const CREDIT = 'Contains modified Copernicus Sentinel data 2024 and 2025'
/** Late spring to early fall, so nothing is under snow. */
const SEASONS = [[2025, [5, 6, 7, 8, 9]], [2024, [5, 6, 7, 8, 9]]]
/** Down here summer is the cloudy season and it never snows, so the rest of the year is fine too. */
const WARM = { below: 30, seasons: [[2025, [4, 3, 11, 12, 2, 1]]] }
const MOST_CLOUD = 5
const CLOUDY = 40
const TOO_HAZY = 70
const NOTHING_SEEN = 255
const ENOUGH = 4
const LOOKED_AT = 8
const SQUARE_M = 100_000
/** Scenes start 40 metres outside their square and run almost 10 km past the other side. */
const OUTSIDE_M = 40
const AROUND_M = 20_000
const METRES_PER_DEGREE = 111_195
const NEIGHBORS = 2
const LOOK_AROUND_M = [2_500, 12_000]
const LOOK_STEP_M = 80
const HAZE_WEIGHT = 0.4
const EMPTY_WEIGHT = 0.2
const GREEN_WEIGHT = 0.08
const SAME_DAY_BONUS = 3
const CHANNELS = 3
const AT_ONCE = 6
const FILES_AT_ONCE = 12
const COLUMNS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ']
const ROWS = 'ABCDEFGHJKLMNPQRSTUV'
const BANDS = 'CDEFGHJKLMNPQRSTUVWX'
const COMPASS = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)])

/** Metres from a spot to the closest edge of a square. Below zero means outside. */
const marginOf = ([east, north], { left, top }) => Math.min(east - left, top - north, left + SCENE_M - east, north - top + SCENE_M)

/** The satellite squares that hold a place, the one it sits deepest inside first. */
export function squaresFor(place) {
  const home = Math.floor((place.lon + 180) / 6) + 1
  // Near the line between two bands, a square can be filed under either one.
  const bands = [...new Set([0, 1, -1].map((off) => BANDS[Math.floor((place.lat + off + 80) / 8)]))]
  const all = [home - 1, home, home + 1].flatMap((zone) => {
    const at = lonLatToUtm(place, zone)
    const [column, row] = at.map((metres) => Math.floor(metres / SQUARE_M))
    return [[column, row], [column - 1, row], [column, row + 1], [column - 1, row + 1]].flatMap(([c, r]) => {
      const square = { zone, left: c * SQUARE_M - OUTSIDE_M, top: (r + 1) * SQUARE_M + OUTSIDE_M }
      const letters = `${COLUMNS[(zone - 1) % 3][c - 1]}${ROWS[(r + (zone % 2 ? 0 : 5)) % ROWS.length]}`
      return bands.map((band) => ({ ...square, band, letters, margin: marginOf(at, square) }))
    })
  })
  return all.filter((s) => s.margin > 0 && !s.letters.includes('undefined')).sort((a, b) => b.margin - a.margin)
}

/** Whether a spot is inside a scene's outline. Counts how many sides lie to the east of it. */
export function isInside({ lon, lat }, outline) {
  const crossed = outline.filter(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length]
    return y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1
  })
  return crossed.length % 2 === 1
}

const listings = new Map()
/** Every scene of one square in one month. Landfills in the same square share the answer. */
function scenesIn(square, year, month) {
  const prefix = `${FOLDER}/${square.zone}/${square.band}/${square.letters}/${year}/${month}/`
  if (!listings.has(prefix)) {
    listings.set(prefix, (async () => {
      const response = await fetch(LIST + prefix, { signal: AbortSignal.timeout(30_000) })
      if (!response.ok) throw new Error(`${response.status} from the satellite bucket`)
      const names = [...(await response.text()).matchAll(/<CommonPrefixes><Prefix>[^<]*\/([^/<]+)\/</g)].map((m) => m[1])
      const found = await mapLimit(names, FILES_AT_ONCE, async (id) => shapeScene(await getJson(`${folderOf(id)}/${id}.json`).catch(() => null), square))
      return found.filter(Boolean)
    })())
  }
  return listings.get(prefix)
}

/** Keeps what we need from the note that comes with a scene, or null when it is no use to us. */
export function shapeScene(note, { zone, left, top }) {
  const cloud = note?.properties?.['eo:cloud_cover']
  const outline = note?.geometry?.type === 'Polygon' ? note.geometry.coordinates[0] : null
  if (!outline || typeof cloud !== 'number' || cloud >= CLOUDY) return null
  return { id: note.id, zone, left, top, day: note.properties.datetime.slice(0, 10), cloud: Number(cloud.toFixed(2)), empty: note.properties['s2:nodata_pixel_percentage'] ?? 0, green: note.properties['s2:vegetation_percentage'] ?? 0, outline }
}

/** How bright the darkest of the three colors is around a landfill, from 0 to 255. Clouds and haze lift it, clear ground does not. */
async function hazeNear(place, scene) {
  const size = sizeFor(await sizesOf(scene.id), LOOK_STEP_M)
  const [east, north] = lonLatToUtm(place, scene.zone)
  const pixel = (metres) => Math.min(size.width - 1, Math.max(0, Math.floor(metres / size.step)))
  const within = async (reach) => {
    const { colors } = await readBox(scene.id, size, { x0: pixel(east - scene.left - reach), x1: pixel(east - scene.left + reach), y0: pixel(scene.top - north - reach), y1: pixel(scene.top - north + reach) })
    const darkest = Array.from({ length: colors.length / CHANNELS }, (_, i) => Math.min(...colors.subarray(i * CHANNELS, (i + 1) * CHANNELS))).filter(Boolean)
    // Squared, so a few white clouds count for more than the dark shadows they throw.
    return darkest.length ? Math.sqrt(darkest.reduce((sum, value) => sum + value ** 2, 0) / darkest.length) : NOTHING_SEEN
  }
  const each = await Promise.all(LOOK_AROUND_M.map(within))
  return each.reduce((sum, value) => sum + value, 0) / each.length
}

/** Lower is better: clouds, then missing parts. Green land wins a close call, because the gas is drawn in orange. A scene from the same day as its neighbor matches its colors. */
const scoreOf = (scene, day) => scene.cloud + scene.empty * EMPTY_WEIGHT - scene.green * GREEN_WEIGHT - (scene.day === day ? SAME_DAY_BONUS : 0)

/** Looks closely at the best few scenes and gives back the clearest one, or null. */
async function clearest(scenes, place, day, looks) {
  const tried = scenes.toSorted((a, b) => scoreOf(a, day) - scoreOf(b, day)).slice(0, looks)
  const seen = await mapLimit(tried, 2, async (scene) => ({ scene, haze: await hazeNear(place, scene) }))
  const total = ({ scene, haze }) => scoreOf(scene, day) + haze * HAZE_WEIGHT
  return seen.sort((a, b) => total(a) - total(b))[0] ?? null
}

/** The best scene of one square that really shows the place. A cloudier one will do if the sky right there was clear. */
async function bestIn(square, place, day = null) {
  const isClear = (scene) => scene.cloud < MOST_CLOUD
  const from = async ([year, months]) => (await Promise.all(months.map((month) => scenesIn(square, year, month)))).flat().filter((scene) => isInside(place, scene.outline))
  let found = []
  for (const season of SEASONS) if (found.filter(isClear).length < ENOUGH) found = [...found, ...(await from(season))]
  const clear = found.filter(isClear)
  const best = await clearest(clear, place, day, LOOKED_AT)
  if (clear.length >= ENOUGH && best.haze < TOO_HAZY) return best
  if (place.lat < WARM.below) for (const season of WARM.seasons) found = [...found, ...(await from(season))]
  return clearest(found, place, day, LOOKED_AT * 3)
}

/** Spots in a ring 20 km around a place. */
const ringOf = ({ lat, lon }) => COMPASS.map(([x, y]) => ({ lat: lat + (y * AROUND_M) / METRES_PER_DEGREE, lon: lon + (x * AROUND_M) / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)) }))
const shows = (scene, spot) => marginOf(lonLatToUtm(spot, scene.zone), scene) > 0 && isInside(spot, scene.outline)

/** Takes the first square with a clear view. When all are hazy, takes the least hazy one. */
async function firstClear(place, squares, day) {
  let least = null
  for (const square of squares) {
    const best = await bestIn(square, place, day)
    if (best && (!least || best.haze < least.haze)) least = best
    if (least && least.haze < TOO_HAZY) break
  }
  return least
}

/** A clear scene with the landfill in it, then more for any part of the 20 km around it that scene does not reach. */
export async function pickFor(place) {
  const main = await firstClear(place, squaresFor(place))
  if (!main) return { haze: null, scenes: [] }
  let scenes = [main.scene]
  for (const spot of ringOf(place)) {
    if (scenes.some((scene) => shows(scene, spot))) continue
    const next = await firstClear(spot, squaresFor(spot).slice(0, NEIGHBORS), main.scene.day)
    if (next) scenes = [...scenes, next.scene]
  }
  return { haze: main.haze, scenes }
}

/** Picks for one landfill and says how it went. A landfill that fails is left for next time. */
async function pickOutLoud(place) {
  try {
    const { haze, scenes } = await pickFor(place)
    process.stdout.write(`${place.name}, ${place.state}: ${scenes.map((s) => s.id).join(' ') || 'nothing clear'}${haze === null ? '' : ` (haze ${haze.toFixed(0)})`}\n`)
    return { id: place.id, scenes }
  } catch (error) {
    process.stderr.write(`${place.name}: ${error.message}\n`)
    return { id: place.id, scenes: [] }
  }
}

/** The new picks on top of the ones from before. Scenes that nothing uses any more are left out. */
export function mergePicks(before, picked) {
  const found = picked.filter(({ scenes }) => scenes.length)
  const landfills = { ...before.landfills, ...Object.fromEntries(found.map((p) => [p.id, p.scenes.map((s) => s.id)])) }
  const all = { ...before.scenes, ...Object.fromEntries(found.flatMap((p) => p.scenes).map(({ id, zone, left, top, day, cloud }) => [id, { zone, left, top, day, cloud }])) }
  const used = new Set(Object.values(landfills).flat())
  return { credit: CREDIT, scenes: Object.fromEntries(Object.entries(all).filter(([id]) => used.has(id))), landfills }
}

/** Fills in landfills that have no scene yet. Add ids to look for a better scene for those, or "again" to do that for all of them. */
async function run(asked) {
  const { dumps } = await load('web/data/world.json')
  const before = (await loadIfThere(PICKS)) ?? { scenes: {}, landfills: {} }
  const wanted = dumps.filter((d) => asked.includes('again') || asked.includes(String(d.id)) || !before.landfills[d.id])
  const picks = mergePicks(before, await mapLimit(wanted, AT_ONCE, pickOutLoud))
  await save(PICKS, picks)
  process.stdout.write(`A clear scene for ${dumps.filter((d) => picks.landfills[d.id]).length} of ${dumps.length} landfills.\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv.slice(2))
