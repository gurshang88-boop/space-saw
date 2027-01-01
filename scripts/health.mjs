import { MILES, addUp, averageRate, onlyOnce, tractOf } from '../finder/people.mjs'
import { blocksNearAll } from './blocks-near.mjs'
import { CENSUS } from './census-blocks.mjs'
import { save } from './files.mjs'
import { getJson, mapLimit } from './http.mjs'

/** Saves how many kids and how many adults with asthma live within 3 miles of every landfill that reports to EPA. */
const CDC = 'https://services3.arcgis.com/ZvidGQkLaDJxRSJ2/arcgis/rest/services/PLACES_LocalData_for_BetterHealth/FeatureServer'
const TRACTS = `${CDC}/3`
const PAGE = 2000
const PAGES_AT_ONCE = 4
/** The census has no block counts for these in the files we read. */
const NOT_IN_FILES = new Set(['GU', 'VI', 'AS', 'MP'])

const NOTES = [
  'Kids are everyone under 18: all people minus people 18 and older. Kids plus adults is everyone.',
  'A block counts when its middle point is within 3 miles. The Census shifts block counts a little to protect privacy, so small numbers are rough.',
  'Asthma is an estimate, for adults only. CDC works out a rate for each tract from its 2024 phone survey. Each block gets the rate of its tract, times its own adults.',
  '"covered" is the share of adults who live in a tract with a CDC rate. Adults without one are not in the asthma count, and under 95% the count is null, not zero.',
  'Tennessee did not collect enough surveys in 2024, and CDC PLACES leaves out Puerto Rico, so landfills there have no asthma count.',
  'usRate is the same CDC tract rates averaged over all adults, without those two places. The CDC county rates run about 0.3 lower, so compare tracts with tracts.',
  'This says who lives nearby. It does not say a landfill caused anything.',
]
/** Checked on 33 mapped landfills in Florida, Michigan and Oregon, using the ones with over 500 adults nearby. The middle change in kids was 10%, and one in ten changed by 32% or more. */
const ROUGH_SPOT = 'These landfills use the spot EPA lists, which is often half a mile from where the gas was seen. That usually changes the count by about a tenth, sometimes by a third.'
const sources = (updated) => ({
  people: { name: '2020 Census, redistricting files, tables P1 and P3', year: 2020, link: CENSUS },
  asthma: { name: 'CDC PLACES, adults who have asthma now, by census tract', year: 2024, updated, link: 'https://www.cdc.gov/places/', data: TRACTS },
})

async function askCdc(path, query) {
  const answer = await getJson(`${TRACTS}${path}?${new URLSearchParams({ f: 'json', ...query })}`)
  if (answer.error) throw new Error(`CDC said: ${answer.error.message}`)
  return answer
}

/** Every tract CDC lists. A tract with no number keeps rate null. */
async function askTracts() {
  const { count } = await askCdc('/query', { where: '1=1', returnCountOnly: 'true' })
  const starts = Array.from({ length: Math.ceil(count / PAGE) }, (_, i) => i * PAGE)
  const pages = await mapLimit(starts, PAGES_AT_ONCE, (start) => askCdc('/query', {
    where: '1=1', outFields: 'TractFIPS,TotalPop18plus,CASTHMA_CrudePrev', returnGeometry: 'false', orderByFields: 'TractFIPS', resultOffset: String(start), resultRecordCount: String(PAGE),
  }))
  const tracts = pages.flatMap((p) => p.features).map(({ attributes: a }) => ({ id: tractOf(a.TractFIPS), adults: a.TotalPop18plus ?? 0, rate: a.CASTHMA_CrudePrev }))
  if (new Set(tracts.map((t) => t.id)).size !== count) throw new Error(`CDC lists ${count} tracts but sent ${tracts.length}`)
  return tracts
}

/** The day CDC last changed the numbers. */
async function askUpdated() {
  const { editingInfo } = await askCdc('')
  return new Date(editingInfo.dataLastEditDate).toISOString().slice(0, 10)
}

const [{ reporting, onMap, near }, tracts, updated] = await Promise.all([blocksNearAll(), askTracts(), askUpdated()])
const rates = new Map(tracts.filter((t) => t.rate !== null).map((t) => [t.id, t.rate]))

const each = (ids, shape = (sums) => sums) => Object.fromEntries(ids.map((id) => [id, shape(addUp(near.get(id), rates))]))
const together = (ids) => ({ landfills: ids.length, ...addUp(onlyOnce(ids.flatMap((id) => near.get(id))), rates) })
/** The map already has a people count for each landfill, so only one number for that goes on screen. */
const withoutPeople = ({ people: _, ...rest }) => rest
const counted = reporting.filter((l) => !NOT_IN_FILES.has(l.state)).map((l) => l.id)
const notCounted = reporting.filter((l) => NOT_IN_FILES.has(l.state)).map((l) => l.id)
const [mapped, others] = [counted.filter((id) => onMap.has(id)), counted.filter((id) => !onMap.has(id))]
const header = { miles: MILES, sources: sources(updated), notes: NOTES, usRate: averageRate(tracts) }
const totals = { onMap: together(mapped), notOnMap: together(others), all: together(counted) }

await Promise.all([
  save('web/data/health.json', { ...header, total: totals.onMap, totalAll: totals.all, landfills: each(mapped, withoutPeople) }),
  save('data/near-others.json', { ...header, notes: [...NOTES, ROUGH_SPOT], total: totals.notOnMap, notCounted, landfills: each(others) }),
])
process.stdout.write(`US rate ${header.usRate}%\n${Object.entries(totals).map(([name, sums]) => `${name} ${JSON.stringify(sums)}\n`).join('')}`)
