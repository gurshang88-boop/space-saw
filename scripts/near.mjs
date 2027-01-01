import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { distanceKm } from '../finder/geo.mjs'
import { MILES } from '../finder/people.mjs'
import { blocksNearAll } from './blocks-near.mjs'
import { loadIfThere } from './files.mjs'
import { mapLimit } from './http.mjs'
import { schoolFinder } from './school-tiles.mjs'

/** Saves who lives and learns within 3 miles of every landfill on the map, so nothing waits on a slow server later. */
const AT_ONCE = 6
const SAME_KM = 0.05
const FOLDER = new URL('../web/data/near/', import.meta.url)

/** A landfill's spot on the map can move a little when new gas is measured. Then its neighbors are counted again. */
const isCounted = (saved, place) => Boolean(saved?.at) && distanceKm(place, { lon: saved.at[0], lat: saved.at[1] }) <= SAME_KM

await mkdir(FOLDER, { recursive: true })
const { dumps, near } = await blocksNearAll()
const wanted = (await mapLimit(dumps, AT_ONCE, async (d) => (isCounted(await loadIfThere(`web/data/near/${d.id}.json`), d) ? null : d))).filter(Boolean)
const schoolsNear = await schoolFinder()
const failed = (await mapLimit(wanted, AT_ONCE, async (place) => {
  try {
    const blocks = near.get(place.id)
    const saved = { miles: MILES, at: [place.lon, place.lat], people: blocks.reduce((sum, b) => sum + b.people, 0), schools: await schoolsNear(place, MILES), blocks: blocks.map((b) => [b.lon, b.lat, b.people]) }
    await writeFile(new URL(`${place.id}.json`, FOLDER), JSON.stringify(saved))
    return null
  } catch (error) {
    return `${place.name}: ${error.message}`
  }
})).filter(Boolean)
const shown = new Set(dumps.map((d) => `${d.id}.json`))
const old = (await readdir(FOLDER)).filter((name) => !shown.has(name))
await Promise.all(old.map((name) => rm(new URL(name, FOLDER))))
process.stdout.write(`saved ${wanted.length - failed.length} of ${wanted.length}, already had ${dumps.length - wanted.length}, took out ${old.length}\n${failed.join('\n')}\n`)
process.exitCode = failed.length ? 1 : 0
