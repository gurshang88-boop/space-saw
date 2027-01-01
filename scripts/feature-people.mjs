import { distanceKm } from '../finder/geo.mjs'
import { getBytes } from './http.mjs'

/** How many people live around each landfill, a stand-in for how much trash comes in. */
export const TRACTS = 'https://www2.census.gov/geo/docs/reference/cenpop2020/tract/CenPop2020_Mean_TR.txt'
export const RINGS_KM = [10, 30, 60]
const WIDEST = RINGS_KM.at(-1)
const KM_PER_DEGREE = 110

/** Each line is one Census area of about 4,000 people, placed at the middle of where they live. */
export const readTracts = (text) => text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map((line) => {
  const [, , , people, lat, lon] = line.split(',')
  return { people: Number(people), lat: Number(lat), lon: Number(lon) }
}).filter((t) => t.people > 0 && Number.isFinite(t.lat) && Number.isFinite(t.lon))

export const loadTracts = async () => readTracts((await getBytes(TRACTS)).toString('utf8'))

const isClose = (a, b) => Math.abs(a.lat - b.lat) <= WIDEST / KM_PER_DEGREE

/** Hands every area to the closest landfill within 60 km. Gives how many people each landfill is the closest one for. */
export function closestTo(landfills, tracts) {
  const found = tracts.map((t) => landfills.filter((l) => isClose(l, t)).map((l) => ({ id: l.id, km: distanceKm(l, t) })).reduce((a, b) => (b.km < a.km ? b : a), { id: null, km: Infinity }))
  return tracts.reduce((sums, t, i) => (found[i].km <= WIDEST ? sums.set(found[i].id, (sums.get(found[i].id) ?? 0) + t.people) : sums), new Map())
}

/** Counts people in each ring. Places the Census file does not cover, like Guam, get null and not zero. */
export function peopleAround(place, tracts) {
  const near = tracts.filter((t) => isClose(place, t)).map((t) => ({ people: t.people, km: distanceKm(place, t) })).filter((t) => t.km <= WIDEST)
  const within = (km) => (near.length ? near.filter((t) => t.km <= km).reduce((sum, t) => sum + t.people, 0) : null)
  return Object.fromEntries(RINGS_KM.map((km) => [`people${km}km`, within(km)]))
}
