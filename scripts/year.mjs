import { mkdir, writeFile } from 'node:fs/promises'
import { isWholeYear, packYear } from '../finder/year.mjs'
import { load, loadIfThere } from './files.mjs'
import { getJson } from './http.mjs'

/**
 * Saves last year's wind at every landfill on the map, hour by hour, from Open-Meteo's free archive.
 * One year counts as about 26 questions, and it allows 5,000 an hour, so this goes slowly. Landfills that are already saved are skipped.
 */
const YEAR = 2025
const PAUSE_MS = 19_500
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive'
const FOLDER = new URL('../web/data/year/', import.meta.url)
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

const addressFor = ({ lat, lon }) => `${ARCHIVE}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&start_date=${YEAR}-01-01&end_date=${YEAR}-12-31&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=mph&timezone=auto`

/** The landfills people are most likely to open go first. */
function inOrder({ dumps, summary }) {
  const first = new Set(summary.inspect.map(({ id }) => id))
  const rank = (d) => (first.has(d.id) ? 0 : d.list === 'first' ? 1 : 2)
  return [...dumps].sort((a, b) => rank(a) - rank(b) || b.seen.kg - a.seen.kg)
}

await mkdir(FOLDER, { recursive: true })
const failed = []
let saved = 0
for (const landfill of inOrder(await load('web/data/world.json'))) {
  if (await loadIfThere(`web/data/year/${landfill.id}.json`)) continue
  try {
    const { hourly } = await getJson(addressFor(landfill))
    if (!isWholeYear(hourly, YEAR)) throw new Error('some hours are missing')
    await writeFile(new URL(`${landfill.id}.json`, FOLDER), JSON.stringify(packYear(hourly, YEAR)))
    saved += 1
  } catch (error) {
    failed.push(`${landfill.name}: ${error.message}`)
  }
  await pause(PAUSE_MS)
}
process.stdout.write(`saved ${saved} years of wind, ${failed.length} failed\n${failed.join('\n')}\n`)
process.exitCode = failed.length ? 1 : 0
