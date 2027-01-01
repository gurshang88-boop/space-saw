import { inflateRawSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { getBytes } from './http.mjs'

/** Every US town and ZIP code, from the Census Bureau, so typing never leaves this computer. */
const BASE = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz'
const KIND = / (city|town|village|borough|CDP|municipality|urban county|metro government|consolidated government|metropolitan government|unified government|city and borough|comunidad|zona urbana)( \(balance\))?$/
const CENTRAL_ENTRY = 0x02014b50
const PEOPLE = 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2023/cities/totals/sub-est2023.csv'
/** Towns and cities, and cities that share a government with their county. */
const TOWN_LEVELS = new Set(['162', '170'])
const JOINED = /(metropolitan government|metro government|urban county|unified government|consolidated government)/
/** The gas is only measured at US landfills here, but some of them are just across the border. Rounded 2021 population. */
const CANADA = [
  ['Toronto', 'ON', 43.6532, -79.3832, 2794000], ['Montreal', 'QC', 45.5019, -73.5674, 1763000], ['Calgary', 'AB', 51.0447, -114.0719, 1307000], ['Ottawa', 'ON', 45.4215, -75.6972, 1017000],
  ['Edmonton', 'AB', 53.5461, -113.4938, 1011000], ['Winnipeg', 'MB', 49.8951, -97.1384, 750000], ['Mississauga', 'ON', 43.589, -79.6441, 718000], ['Vancouver', 'BC', 49.2827, -123.1207, 662000],
  ['Brampton', 'ON', 43.7315, -79.7624, 656000], ['Hamilton', 'ON', 43.2557, -79.8711, 569000], ['Surrey', 'BC', 49.1913, -122.849, 568000], ['Quebec City', 'QC', 46.8139, -71.208, 549000],
  ['Halifax', 'NS', 44.6488, -63.5752, 439000], ['Laval', 'QC', 45.6066, -73.7124, 438000], ['London', 'ON', 42.9849, -81.2453, 422000], ['Markham', 'ON', 43.8561, -79.337, 339000],
  ['Vaughan', 'ON', 43.8563, -79.5085, 323000], ['Kitchener', 'ON', 43.4516, -80.4925, 257000], ['Windsor', 'ON', 42.3149, -83.0364, 230000], ['Richmond Hill', 'ON', 43.8828, -79.4403, 202000],
  ['Oakville', 'ON', 43.4675, -79.6877, 214000], ['Burlington', 'ON', 43.3255, -79.799, 187000], ['Niagara Falls', 'ON', 43.0896, -79.0849, 94000], ['Waterloo', 'ON', 43.4643, -80.5204, 121000],
  ['Kingston', 'ON', 44.2312, -76.486, 133000], ['Victoria', 'BC', 48.4284, -123.3656, 92000], ['Saskatoon', 'SK', 52.1332, -106.67, 266000], ['Regina', 'SK', 50.4452, -104.6189, 226000],
]

function onlyFileIn(zip) {
  const entry = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  if (entry < 0 || zip.readUInt32LE(entry) !== CENTRAL_ENTRY) throw new Error('The Census file is not a zip')
  const [size, start] = [zip.readUInt32LE(entry + 20), zip.readUInt32LE(entry + 42)]
  const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28)
  return inflateRawSync(zip.subarray(from, from + size)).toString('utf8')
}

function rowsOf(text) {
  const [head, ...lines] = text.trim().split('\n').map((line) => line.split('\t').map((cell) => cell.trim()))
  return lines.map((cells) => Object.fromEntries(head.map((name, i) => [name, cells[i]])))
}

/** How many people live in each town, by its Census number. */
function peopleByTown(text) {
  const [head, ...lines] = text.trim().split('\n').map((line) => line.trim().split(','))
  const at = (name) => head.indexOf(name)
  const [level, state, place, people] = [at('SUMLEV'), at('STATE'), at('PLACE'), head.length - 1]
  return new Map(lines.filter((cells) => TOWN_LEVELS.has(cells[level])).map((cells) => [`${cells[state]}${cells[place]}`, Number(cells[people]) || 0]))
}

const spot = (row) => [Number(Number(row.INTPTLAT).toFixed(4)), Number(Number(row.INTPTLONG).toFixed(4))]

/** Cities that joined with their county have long official names. People type the short one. */
export function townName(official) {
  const name = official.replace(KIND, '').replace(/^Urban (?=Honolulu)/, '')
  return JOINED.test(official) ? name.split(/[/-]/)[0] : name
}

async function run() {
  const [placeZip, zipZip, counts] = await Promise.all([getBytes(`${BASE}_place_national.zip`), getBytes(`${BASE}_zcta_national.zip`), getBytes(PEOPLE)])
  const [towns, zips] = [placeZip, zipZip].map((zip) => rowsOf(onlyFileIn(zip)))
  const people = peopleByTown(counts.toString('latin1'))
  const places = [
    ...towns.map((r) => [townName(r.NAME), r.USPS, ...spot(r), people.get(r.GEOID) ?? 0]),
    ...zips.map((r) => [r.GEOID, '', ...spot(r), 0]),
    ...CANADA,
  ].filter(([name, , lat, lon]) => name && Number.isFinite(lat) && Number.isFinite(lon))
  await writeFile(new URL('../data/places.json', import.meta.url), JSON.stringify(places))
  process.stdout.write(`${towns.length} towns, ${people.size} with a population, ${zips.length} ZIP codes, ${CANADA.length} Canadian cities\n`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run()
