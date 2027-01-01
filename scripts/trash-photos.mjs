import { mkdir, writeFile } from 'node:fs/promises'
import { boxAround, PHOTO } from '../finder/trash/photo.mjs'
import { load, loadIfThere } from './files.mjs'
import { getBytes, getJson, mapLimit } from './http.mjs'

/**
 * Saves the newest USDA survey photo of every landfill on the map, once in plain color and once with infrared, for scripts/trash.mjs.
 * About 230 MB. They stay on this computer and are not part of the project.
 */
const AT_ONCE = 4
const COPY = 'https://planetarycomputer.microsoft.com/api'
const FOLDER = new URL('../data/cache/trash/', import.meta.url)
/** Red, green, blue. Then infrared, red, green. */
const BANDS = { color: '1,2,3', infrared: '4,1,2' }
const FLOWN_SINCE = '2016-01-01T00:00:00Z'
const MOST_FLIGHTS = 12

const isInside = ([west, south, east, north], box) => box.west >= west && box.east <= east && box.south >= south && box.north <= north

/** The newest flight that covers the whole square. If none does, the newest one over the middle. */
async function flightOver(box) {
  const query = `collections=naip&bbox=${box.west},${box.south},${box.east},${box.north}&limit=${MOST_FLIGHTS}&datetime=${FLOWN_SINCE}/..`
  const { features } = await getJson(`${COPY}/stac/v1/search?${query}`)
  const newest = [...features].sort((a, b) => b.properties.datetime.localeCompare(a.properties.datetime))
  const middle = { west: (box.west + box.east) / 2, east: (box.west + box.east) / 2, south: (box.south + box.north) / 2, north: (box.south + box.north) / 2 }
  return newest.find((f) => isInside(f.bbox, box)) ?? newest.find((f) => isInside(f.bbox, middle)) ?? null
}

async function savePhotos(landfill, spot) {
  if (await loadIfThere(`data/cache/trash/${landfill.id}.json`)) return 'had it'
  const box = boxAround(spot ?? landfill)
  const flight = await flightOver(box)
  if (!flight) return 'no photo'
  const sides = [box.west, box.south, box.east, box.north].map((side) => side.toFixed(6)).join()
  for (const [name, bands] of Object.entries(BANDS)) {
    const bytes = await getBytes(`${COPY}/data/v1/item/bbox/${sides}/${PHOTO.side}x${PHOTO.side}.jpg?collection=naip&item=${flight.id}&assets=image&asset_bidx=image%7C${bands}`)
    await writeFile(new URL(`${landfill.id}-${name}.jpg`, FOLDER), bytes)
  }
  await writeFile(new URL(`${landfill.id}.json`, FOLDER), JSON.stringify({ id: landfill.id, name: landfill.name, box, flight: flight.id, date: flight.properties.datetime.slice(0, 10) }))
  return 'saved'
}

await mkdir(FOLDER, { recursive: true })
const [{ dumps }, leaks] = await Promise.all([load('web/data/world.json'), load('web/data/leaks.json')])
const outcomes = await mapLimit(dumps, AT_ONCE, (landfill) => savePhotos(landfill, leaks.spots[landfill.id]).catch((error) => error.message))
const counts = outcomes.reduce((all, outcome) => ({ ...all, [outcome]: (all[outcome] ?? 0) + 1 }), {})
process.stdout.write(`${Object.entries(counts).map(([what, many]) => `${what}: ${many}`).join('\n')}\n`)
