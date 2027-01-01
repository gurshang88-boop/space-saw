import { fileURLToPath } from 'node:url'
import { gasFor } from '../server/gas.mjs'
import { tile } from '../server/tiles.mjs'
import { windFor } from '../server/wind.mjs'
import { typicalDay } from '../web/js/day-gas.js'
import { tilesAround, tilesInBox } from './around.mjs'
import { load } from './files.mjs'
import { mapLimit } from './http.mjs'

/** Saves what the landfills people are most likely to open need, so the whole thing can be shown with no wifi. */
const US = { west: -130, south: 22, east: -62, north: 52 }
const WORLD = { west: -180, south: -85, east: 180, north: 85 }
/** How far around a landfill each zoom level is saved, in km. Closer zooms need less. */
const REACH_KM = {
  photo: { 7: 160, 8: 130, 9: 110, 10: 70, 11: 40, 12: 24, 13: 13, 14: 7.5, 15: 3.8, 16: 2.3 },
  ground: { 7: 100, 8: 80, 9: 60, 10: 40, 11: 26, 12: 14, 13: 8, 14: 4, 15: 2.2, 16: 1.1 },
  sharp: { 13: 5, 14: 4, 15: 2.5, 16: 1.5, 17: 0.6 },
  buildings: { 14: 6 },
}
/** Only these two are ever seen from far away. */
const FROM_FAR = new Set(['photo', 'ground'])
const WORLD_ZOOMS = [0, 1, 2, 3, 4]
const US_ZOOMS = [5, 6]
const AT_ONCE = { photo: 10, sharp: 6, ground: 8, buildings: 6, gas: 3, wind: 1 }
const CALLED = { photo: 'Photos', sharp: 'Sharp photos', ground: 'Hills', buildings: 'Buildings', gas: 'Gas readings', wind: 'Wind forecasts' }
/** After this many failures in a row, a server is taken to be out of reach. The rest only gets long enough to come from disk. */
const GIVE_UP_AFTER = 8
const FROM_DISK_MS = 300

/** The landfills on the first list, the ones to inspect first, and the one the past test follows. */
export function likelyLandfills({ dumps, summary }, past) {
  const wanted = new Set([past.followed, ...summary.inspect.map(({ id }) => id)])
  return dumps.filter((d) => d.list === 'first' || wanted.has(d.id))
}

/** Every map piece of one kind that these landfills need, each one once. */
export function piecesFor(kind, landfills) {
  const far = FROM_FAR.has(kind) ? [...WORLD_ZOOMS.flatMap((z) => tilesInBox(WORLD, z)), ...US_ZOOMS.flatMap((z) => tilesInBox(US, z))] : []
  const near = landfills.flatMap((l) => Object.entries(REACH_KM[kind]).flatMap(([z, km]) => tilesAround(l, km, Number(z))))
  return [...new Map([...far, ...near].map((t) => [`${t.z}/${t.x}/${t.y}`, t])).values()]
}

/** The names of the gas readings behind each day these landfills can show. */
export const gasesFor = (landfills, looks) => landfills.flatMap((l) => l.days.filter((day) => day.by && !day.noPicture).map((day) => looks[`${l.id}/${day.date}`]?.ids)).filter(Boolean)

/** The one day each landfill shows first. These are small, so every landfill on the map gets one, and any city works in the live part. */
export const firstGases = (landfills, looks) => landfills.filter((l) => l.days.some((day) => day.by && !day.noPicture && day.kg > 0)).map((l) => looks[`${l.id}/${typicalDay(l).date}`]?.ids).filter(Boolean)
const eachOnce = (lists) => [...new Map(lists.map((ids) => [[...ids].sort().join(), ids])).values()]

/** Counts what came of each piece: 'saved', 'spare', or what went wrong. */
export function countUp(outcomes) {
  const count = (is) => outcomes.filter(is).length
  const [saved, spare] = [count((o) => o === 'saved'), count((o) => o === 'spare')]
  return { saved, spare, missed: outcomes.length - saved - spare, why: outcomes.find((o) => o !== 'saved' && o !== 'spare') ?? null }
}

/** One line about one kind of thing, in plain words. */
export function sayCount(kind, { saved, spare, missed, why }) {
  const parts = [`${saved} saved`, spare && `${spare} softer spare ones instead`, missed && `${missed} missed`].filter(Boolean)
  return `${CALLED[kind]}: ${parts.join(', ')}.${missed ? ` (${why})` : ''}`
}

function inTime(work, ms) {
  let timer = null
  const late = new Promise((_, stop) => { timer = setTimeout(() => stop(new Error('the server is out of reach')), ms) })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

/** Runs one kind of job over a list and counts what came of it. One bad piece, or a whole server that is down, never stops the rest. */
export async function keepAll(items, atOnce, job, fromDiskMs = FROM_DISK_MS) {
  let failsInARow = 0
  return countUp(await mapLimit(items, atOnce, async (item) => {
    const isDown = failsInARow >= GIVE_UP_AFTER
    try {
      const outcome = await (isDown ? inTime(job(item), fromDiskMs) : job(item))
      // Once a server counts as down, a copy from disk does not mean it is back.
      if (!isDown) failsInARow = 0
      return outcome
    } catch (error) {
      failsInARow += 1
      return error.message
    }
  }))
}

const pieceJob = (kind) => async ({ z, x, y }) => {
  const found = await tile(kind, z, x, y)
  if (!found) return 'no picture for that spot right now'
  return found.isSpare ? 'spare' : 'saved'
}
const windJob = async (landfill) => ((await windFor(landfill)).isOld ? 'only an older forecast is here' : 'saved')
const gasJob = (ids) => gasFor(ids).then(() => 'saved')

async function run() {
  const [world, past, looks] = await Promise.all(['web/data/world.json', 'web/data/past.json', 'data/looks.json'].map(load))
  const landfills = likelyLandfills(world, past)
  const tell = (line) => process.stdout.write(`${line}\n`)
  tell(`Saving what ${landfills.length} landfills need, plus gas and wind for all ${world.dumps.length}. This can take a few minutes.`)
  const work = [
    ...Object.keys(REACH_KM).map((kind) => ({ kind, items: piecesFor(kind, landfills), job: pieceJob(kind) })),
    { kind: 'gas', items: eachOnce([...gasesFor(landfills, looks), ...firstGases(world.dumps, looks)]), job: gasJob },
    { kind: 'wind', items: [...landfills, ...world.dumps.filter((l) => !landfills.includes(l))], job: windJob },
  ]
  const counts = await Promise.all(work.map(async ({ kind, items, job }) => {
    const count = await keepAll(items, AT_ONCE[kind], job)
    tell(sayCount(kind, count))
    return count
  }))
  const add = (name) => counts.reduce((sum, count) => sum + count[name], 0)
  tell(add('missed') + add('spare') ? `${add('missed')} missed and ${add('spare')} only softer. It still runs with no wifi, just not as sharp. Run this again later to get the rest.` : `Ready to show ${landfills.length} landfills with no wifi. The other ${world.dumps.length - landfills.length} have gas, wind and people, but plain photos.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await run()
  // Some requests may still be waiting for a server that never answers. Nothing needs them any more.
  process.exit()
}
