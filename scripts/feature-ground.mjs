import { getBytes } from './http.mjs'
import { openMap, valuesAt } from './feature-tiff.mjs'
import { STEP_M, bareGround, risenGround, spotsAround, standing } from './feature-mound.mjs'

/** Reads the ground around a landfill from three height maps and one land map. */
const USGS = 'https://prd-tnm.s3.amazonaws.com'
const HEIGHTS = 'StagedProducts/Elevation'
const COPERNICUS = 'https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com'
const LAND = 'https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map'
export const BARE = 60
const LAND_SQUARE = 3
const METERS_PER_DEGREE = 111_320
/** Anything outside this is a hole in the map and not a height. */
const REAL_M = [-100, 7000]
const SHARPNESS = STEP_M / METERS_PER_DEGREE
const LAND_SHARPNESS = SHARPNESS / 2

const pad = (n, size) => String(Math.abs(n)).padStart(size, '0')
const eastWest = (lon) => (lon < 0 ? ['w', 'W'] : ['e', 'E'])
/** USGS names squares by their top left corner, the other two by their bottom left. */
export const usgsSquare = ({ lat, lon }) => `n${pad(Math.floor(lat) + 1, 2)}${eastWest(lon)[0]}${pad(Math.floor(lon), 3)}`
export const copernicusSquare = ({ lat, lon }) => `N${pad(Math.floor(lat), 2)}_00_${eastWest(lon)[1]}${pad(Math.floor(lon), 3)}_00`
const downTo = (n) => Math.floor(n / LAND_SQUARE) * LAND_SQUARE
export const landSquare = ({ lat, lon }) => `N${pad(downTo(lat), 2)}${eastWest(lon)[1]}${pad(downTo(lon), 3)}`

const dayIn = (key) => /_(\d{8})\.tif$/.exec(key)?.[1] ?? /_(\d{4})\.tif$/.exec(key)?.[1] ?? '9999'
const once = (job) => {
  const known = new Map()
  return (key) => {
    if (!known.has(key)) known.set(key, job(key))
    return known.get(key)
  }
}
const open = once(openMap)

async function firstToOpen([url, ...rest]) {
  if (!url) return null
  return (await open(url)) ? url : firstToOpen(rest)
}

/** The oldest map USGS still keeps for a square, looking in its fine set first. */
const oldest = once(async (square) => {
  const keys = await Promise.all(['13', '1'].map(async (set) => {
    const page = (await getBytes(`${USGS}/?list-type=2&prefix=${HEIGHTS}/${set}/TIFF/historical/${square}/`)).toString('utf8')
    return [...page.matchAll(/<Key>([^<]+\.tif)<\/Key>/g)].map((m) => m[1]).sort((a, b) => dayIn(a).localeCompare(dayIn(b)))
  }))
  return firstToOpen(keys.flat().map((key) => `${USGS}/${key}`))
})

const MAPS = {
  newest: { squareOf: usgsSquare, urlOf: async (s) => `${USGS}/${HEIGHTS}/1/TIFF/current/${s}/USGS_1_${s}.tif` },
  oldest: { squareOf: usgsSquare, urlOf: oldest },
  middle: { squareOf: copernicusSquare, urlOf: async (s) => `${COPERNICUS}/Copernicus_DSM_COG_10_${s}_DEM/Copernicus_DSM_COG_10_${s}_DEM.tif` },
  land: { squareOf: landSquare, urlOf: async (s) => `${LAND}/ESA_WorldCover_10m_2021_v200_${s}_Map.tif`, sharpness: LAND_SHARPNESS },
}

/** Landfills near the edge of a map square need more than one file. */
async function valuesFrom({ squareOf, urlOf, sharpness = SHARPNESS }, spots) {
  const bySquare = Map.groupBy(spots.map((spot, i) => ({ ...spot, i })), squareOf)
  const parts = await Promise.all([...bySquare].map(async ([square, inside]) => {
    const url = await urlOf(square)
    const map = url && await open(url)
    const values = map ? await valuesAt(map, inside, sharpness) : inside.map(() => NaN)
    return inside.map(({ i }, n) => [i, values[n]])
  }))
  const byPlace = new Map(parts.flat())
  return spots.map((_, i) => byPlace.get(i))
}

const onlyReal = (heights) => heights.map((h) => (h > REAL_M[0] && h < REAL_M[1] ? h : NaN))
const named = (facts, name) => ({ [`${name}Ha`]: facts?.hectares ?? null, [`${name}Volume`]: facts?.volume ?? null, [`${name}M`]: facts?.height ?? null })

export async function groundColumns(place) {
  const spots = spotsAround(place)
  const [newest, first, middle, land] = await Promise.all(['newest', 'oldest', 'middle', 'land'].map((name) => valuesFrom(MAPS[name], spots)))
  const [now, before, between] = [newest, first, middle].map(onlyReal)
  return { ...named(risenGround(now, before), 'risen'), ...named(risenGround(now, between), 'lately'), ...standing(now), ...bareGround(land, BARE) }
}
