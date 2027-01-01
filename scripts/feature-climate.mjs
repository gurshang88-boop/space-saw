import { gunzipSync } from 'node:zlib'
import { distanceKm } from '../finder/geo.mjs'
import { getBytes } from './http.mjs'

/** Usual rain and warmth, 1991 to 2020, from the closest weather station. Wet and warm trash rots faster and makes more gas. */
export const NORMALS = 'https://noaa-normals-pds.s3.amazonaws.com/normals-annualseasonal/1991-2020/archive/us-climate-normals_1991-2020_v1.0.1_annualseasonal_multivariate_by-station_c20230404.tar.gz'
const BLOCK = 512
const OCTAL = 8
/** NOAA writes -9999 and -6666 for missing, and -7777 for a little more than zero. */
const LOWEST_REAL = -200
const ALMOST_ZERO = -7777
const SLOW = { timeoutMs: 300_000 }

/** Every file inside an unpacked tar. */
export function* filesIn(tar) {
  let at = 0
  while (at + BLOCK <= tar.length && tar[at] !== 0) {
    const size = Number.parseInt(tar.toString('latin1', at + 124, at + 136), OCTAL)
    if (!Number.isFinite(size)) throw new Error('The NOAA file is damaged')
    yield { name: tar.toString('latin1', at, at + 100).replace(/\0.*$/s, ''), body: tar.subarray(at + BLOCK, at + BLOCK + size) }
    at += BLOCK + Math.ceil(size / BLOCK) * BLOCK
  }
}

const cellsOf = (line) => line.replace(/^"|"$/g, '').split('","').map((cell) => cell.trim())
function numberIn(cell) {
  if (cell === undefined || cell === '') return null
  const value = Number(cell)
  if (value === ALMOST_ZERO) return 0
  return Number.isFinite(value) && value > LOWEST_REAL ? value : null
}

export function readStation(text) {
  const [head, row] = text.split(/\r?\n/, 2).map(cellsOf)
  const get = (name) => numberIn(row?.[head.indexOf(name)])
  return { lat: get('LATITUDE'), lon: get('LONGITUDE'), rainInches: get('ANN-PRCP-NORMAL'), tempF: get('ANN-TAVG-NORMAL') }
}

export async function loadStations() {
  const tar = gunzipSync(await getBytes(NORMALS, SLOW))
  return [...filesIn(tar)].filter((f) => f.name.endsWith('.csv')).map((f) => readStation(f.body.toString('latin1'))).filter((s) => s.lat !== null && s.lon !== null)
}

const closestWith = (place, stations, column) => stations.filter((s) => s[column] !== null)
  .map((s) => ({ value: s[column], km: distanceKm(place, s) })).reduce((a, b) => (b.km < a.km ? b : a), { value: null, km: Infinity })

/** Returns the two numbers and how far away their stations are. Past the limit it is better to say nothing. */
export const FARTHEST_KM = 80
export function climateAt(place, stations) {
  const [rain, temp] = ['rainInches', 'tempF'].map((column) => closestWith(place, stations, column))
  const near = ({ value, km }) => (km <= FARTHEST_KM ? value : null)
  return { rainInches: near(rain), tempF: near(temp), rainKm: rain.km, tempKm: temp.km }
}
