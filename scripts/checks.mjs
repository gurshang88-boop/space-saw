import { distanceKm } from '../finder/geo.mjs'
import { SAME_NAME_KM } from '../finder/records.mjs'
import { loadLandfills, save } from './files.mjs'
import { getJson } from './http.mjs'
import { shapeRecord } from './shape-record.mjs'

const ECHO = 'https://echodata.epa.gov/echo/air_rest_services'
/** Landfills, then everything filed under "refuse systems", because some states file landfills there. */
const LISTS = ['p_ncs=562212', 'p_sic4=4953']
const COLUMNS = '1,2,4,5,8,23,25,26,46,47,50,51,52,53,54,56,61,86,87,106'
const PAGE = 1000
const SLOW = { timeoutMs: 110_000 }

async function fetchList(filter) {
  const { Results: found } = await getJson(`${ECHO}.get_facilities?output=JSON&${filter}&responseset=${PAGE}`, SLOW)
  const pages = Array.from({ length: Math.ceil(Number(found.QueryRows) / PAGE) }, (_, i) => i + 1)
  const rows = await Promise.all(pages.map((page) => getJson(`${ECHO}.get_qid?output=JSON&qid=${found.QueryID}&pageno=${page}&qcolumns=${COLUMNS}`, SLOW)))
  return rows.flatMap((r) => r.Results.Facilities ?? [])
}

const [lists, landfills] = await Promise.all([Promise.all(LISTS.map(fetchList)), loadLandfills()])
const all = [...new Map(lists.flat().map(shapeRecord).filter(Boolean).map((r) => [r.id, r])).values()]
const numbers = new Set(landfills.map((l) => l.registryId))
const nearby = all.filter((r) => numbers.has(r.registryId) || landfills.some((l) => distanceKm(l, r) <= SAME_NAME_KM))
await save('data/raw/checks.json', nearby)
process.stdout.write(`inspection records ${all.length}, kept ${nearby.length}\n`)
