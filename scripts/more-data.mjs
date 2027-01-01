import { writeFile } from 'node:fs/promises'
import { distanceKm, nearest } from '../finder/geo.mjs'
import { load, save } from './files.mjs'
import { getBytes, getJson } from './http.mjs'

/** Extra public data for guessing leaks at landfills nobody has measured, and for the health numbers. No keys needed. */
const YEAR = 2023
const EPA = 'https://data.epa.gov/efservice'
const LMOP = 'https://www.epa.gov/system/files/documents/2024-09/landfilllmopdata.xlsx'
const ASTHMA = 'https://data.cdc.gov/resource/cwsq-ngmh.json?measureid=CASTHMA&$limit=100000&$select=locationid,data_value,totalpopulation,totalpop18plus,geolocation'
const TRACE = 'https://api.climatetrace.org/v6/assets?countries=USA&subsectors=solid-waste-disposal'
const PLUMES = 'https://earth.jpl.nasa.gov/emit-mmgis-lb/Missions/EMIT/Layers/coverage/combined_plume_metadata.json'
const PAGE = 1000
const NEAR_KM = 8
const SAME_PLACE_KM = 2

const num = (text) => (text === null || text === undefined || text === '' || text === 'NA' || Number.isNaN(Number(text)) ? null : Number(text))
const landfills = await load('data/raw/landfills.json')
const isNear = (point) => landfills.some((l) => Math.abs(l.lat - point.lat) < 0.2 && distanceKm(l, point) <= NEAR_KM)

/** Every number EPA holds on each landfill for one year, as one flat row per landfill. */
async function epaRows(table) {
  const rows = await getJson(`${EPA}/${table}/reporting_year/${YEAR}/JSON`)
  return rows.map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null).map(([key, value]) => [key, num(value) ?? value])))
}

/** Adults with asthma, and how many kids, in each census tract near a landfill. */
async function asthma() {
  const rows = await getJson(ASTHMA)
  const tracts = rows.filter((r) => r.geolocation).map((r) => ({
    tract: r.locationid, lat: r.geolocation.coordinates[1], lon: r.geolocation.coordinates[0],
    asthmaPercent: num(r.data_value), people: num(r.totalpopulation), under18: num(r.totalpopulation) - num(r.totalpop18plus),
  }))
  return tracts.filter(isNear)
}

async function climateTrace() {
  const pages = await Promise.all([0, 1].map((n) => getJson(`${TRACE}&limit=${PAGE}&offset=${n * PAGE}`)))
  return pages.flatMap(({ assets }) => assets ?? []).map(({ Id, Name, AssetType, Centroid, EmissionsSummary: [all] }) => ({
    id: Id, name: Name, type: AssetType, lat: Centroid.Geometry[1], lon: Centroid.Geometry[0],
    wasteTonnes: all.Activity, areaM2: all.Capacity, co2eTonnes: all.EmissionsQuantity,
  }))
}

/** Methane plumes a NASA instrument on the space station saw right at a landfill. */
async function emitPlumes() {
  const { features } = await getJson(PLUMES)
  const points = features.filter((f) => f.geometry.type === 'Point').map(({ properties: p }) => ({
    plume: p['Plume ID'], at: p['UTC Time Observed'], lat: p['Latitude of max concentration'], lon: p['Longitude of max concentration'],
    kgPerHour: num(p['Emissions Rate Estimate (kg/hr)']), plusMinus: num(p['Emissions Rate Estimate Uncertainty (kg/hr)']), mostPpmM: p['Max Plume Concentration (ppm m)'],
  }))
  return points.map((p) => ({ ...p, landfill: nearest(p, landfills, SAME_PLACE_KM)?.place.id ?? null })).filter((p) => p.landfill)
}

const JOBS = {
  'epa-landfills': () => epaRows('hh_landfill_info'),
  'epa-gas-systems': () => epaRows('hh_gas_collection_system_detls'),
  asthma, 'climate-trace': climateTrace, 'emit-plumes': emitPlumes,
}
const results = await Promise.allSettled([
  ...Object.entries(JOBS).map(async ([name, job]) => {
    const rows = await job()
    if (!rows.length) throw new Error(`${name} came back empty`)
    await save(`data/more/${name}.json`, rows)
    return `${name}: ${rows.length} rows`
  }),
  getBytes(LMOP).then(async (body) => {
    await writeFile(new URL('../data/more/lmop-landfills.xlsx', import.meta.url), body)
    return `lmop-landfills: ${body.length} bytes`
  }),
])
process.stdout.write(`${results.map((r) => r.value ?? `FAILED ${r.reason.message}`).join('\n')}\n`)
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0
