import { mkdir, writeFile } from 'node:fs/promises'
import { getJson, mapLimit } from './http.mjs'
import { shapeLandfills, shapePlume, shapeSource } from './shape.mjs'

const CARBON_MAPPER = 'https://api.carbonmapper.org/api/v1/catalog'
const EPA = 'https://data.epa.gov/efservice'
const US_BOX = [-180, 15, -60, 72].map((edge) => `bbox=${edge}`).join('&')
const LANDFILL_GAS = `plume_gas=CH4&sectors=6A&${US_BOX}`
const PAGE = 1000
const REPORT_YEARS = [2019, 2020, 2021, 2022, 2023]
const NEWEST_REPORT = REPORT_YEARS.at(-1)
const AT_ONCE = 4
const RAW = new URL('../data/raw/', import.meta.url)

async function fetchPlumes() {
  const page = (offset) => getJson(`${CARBON_MAPPER}/plumes/annotated?${LANDFILL_GAS}&limit=${PAGE}&offset=${offset}`)
  const first = await page(0)
  const offsets = Array.from({ length: Math.ceil(first.bbox_count / PAGE) - 1 }, (_, i) => (i + 1) * PAGE)
  const rest = await mapLimit(offsets, AT_ONCE, page)
  const items = [first, ...rest].flatMap((p) => p.items)
  const unique = new Map(items.map(shapePlume).filter(Boolean).map((p) => [p.id, p]))
  return { expected: first.bbox_count, plumes: [...unique.values()] }
}

async function fetchLandfills() {
  const [facilities, gasSystems, ...reports] = await Promise.all([
    getJson(`${EPA}/pub_dim_facility/year/${NEWEST_REPORT}/reported_subparts/CONTAINING/HH/JSON`),
    getJson(`${EPA}/hh_gas_collection_system_detls/reporting_year/${NEWEST_REPORT}/JSON`),
    ...REPORT_YEARS.map((year) => getJson(`${EPA}/hh_subpart_level_information/reporting_year/${year}/JSON`)),
  ])
  return shapeLandfills(facilities, reports.flat(), gasSystems)
}

const save = (name, data) => writeFile(new URL(name, RAW), JSON.stringify(data))

await mkdir(RAW, { recursive: true })
const [{ expected, plumes }, sources, landfills] = await Promise.all([
  fetchPlumes(),
  getJson(`${CARBON_MAPPER}/sources.geojson?${LANDFILL_GAS}`).then((d) => d.features.map(shapeSource).filter(Boolean)),
  fetchLandfills(),
])
await Promise.all([save('plumes.json', plumes), save('sources.json', sources), save('landfills.json', landfills)])
process.stdout.write(`plumes ${plumes.length} of ${expected}, sources ${sources.length}, landfills ${landfills.length}\n`)
