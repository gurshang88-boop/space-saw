import { writeFile } from 'node:fs/promises'
import { load } from './files.mjs'
import { mapLimit } from './http.mjs'
import { climateAt, loadStations } from './feature-climate.mjs'
import { COLUMNS, SOURCES } from './feature-columns.mjs'
import { groundColumns } from './feature-ground.mjs'
import { ownColumns } from './feature-own.mjs'
import { closestTo, loadTracts, peopleAround } from './feature-people.mjs'

/**
 * Gathers what could help guess how much a landfill leaks, for every landfill that reports.
 * Nothing here comes from the measuring: this script never opens the readings, and never knows which landfills were measured.
 */
const AT_ONCE = 8
const DIGITS = 4
const tidy = (value) => (Number.isFinite(value) ? Number(value.toPrecision(DIGITS)) : null)

/** One landfill per line keeps the file small and easy to compare. */
const lines = (list) => `[\n${list.map((item) => JSON.stringify(item)).join(',\n')}\n]`
const asText = ({ made, sources, columns, rows }) => `{"made":${JSON.stringify(made)},\n"sources":${lines(sources)},\n"columns":${lines(columns)},\n"rows":${lines(rows)}}\n`

const [landfills, records, stations, tracts] = await Promise.all([load('data/raw/landfills.json'), load('data/raw/checks.json'), loadStations(), loadTracts()])
process.stdout.write(`${landfills.length} landfills, ${stations.length} weather stations, ${tracts.length} Census tracts\n`)
const own = ownColumns(landfills, records)
const closest = closestTo(landfills, tracts)

function peopleOf(landfill) {
  const around = peopleAround(landfill, tracts)
  return { ...around, peopleClosest: around.people60km === null ? null : closest.get(landfill.id) ?? 0 }
}

const failed = []
async function groundOf(landfill) {
  try {
    return await groundColumns(landfill)
  } catch (error) {
    failed.push(`${landfill.name}: ${error.message}`)
    return {}
  }
}

const rows = await mapLimit(landfills, AT_ONCE, async (landfill) => {
  const found = { ...own.get(landfill.id), ...climateAt(landfill, stations), ...peopleOf(landfill), ...await groundOf(landfill) }
  return { id: landfill.id, ...Object.fromEntries(COLUMNS.map(({ name }) => [name, tidy(found[name])])) }
})
const columns = COLUMNS.map((c) => ({ ...c, filled: tidy(rows.filter((r) => r[c.name] !== null).length / rows.length) }))
await writeFile(new URL('../data/features.json', import.meta.url), asText({ made: new Date().toISOString().slice(0, 10), sources: SOURCES, columns, rows }))
process.stdout.write(`${columns.map((c) => `${(c.filled * 100).toFixed(1).padStart(6)}% ${c.name}`).join('\n')}\n${failed.join('\n')}\n`)
process.exitCode = failed.length ? 1 : 0
