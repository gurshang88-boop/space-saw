import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { distanceKm } from '../../finder/geo.mjs'
import { randomFrom } from '../../finder/stats.mjs'
import { loadTracts, peopleAround } from '../feature-people.mjs'
import { loadLandfills } from '../files.mjs'
import { emptyId } from './places.mjs'

/**
 * Chooses spots with no landfill that are otherwise like the places landfills are in: each one copies a real landfill's number of people nearby.
 * That matters, because towns have gas of their own. Empty farmland alone would make the satellite look better than it is.
 */
const [SPOTS, SEED, TRIES] = [1200, 20261226, 400]
const [NEAREST_KM, FARTHEST_KM, CLEAR_OF_KM] = [25, 150, 20]
const KM_PER_DEGREE = 111.2
/** The people nearby can be this many times more or fewer. Under a few thousand it is all countryside. */
const CLOSE_ENOUGH = 1.5
const COUNTRYSIDE = 3000
const DIGITS = 4
const rad = (deg) => (deg * Math.PI) / 180
/** The satellite maps kept here only cover the lower 48 states. */
const isInside = ({ lat, lon }) => lat > 24.5 && lat < 49 && lon > -124.5 && lon < -67
const isAlike = (a, b) => Math.max(a, b) <= COUNTRYSIDE || Math.max(a, b) / Math.max(1, Math.min(a, b)) <= CLOSE_ENOUGH

/** peopleAt counts the people around a spot. A landfill in a city too big to copy is skipped, and another one is drawn. */
export function chooseEmpty(landfills, peopleAt, { spots = SPOTS, seed = SEED } = {}) {
  const random = randomFrom(seed)
  const from = landfills.filter(isInside)
  const people = new Map(from.map((l) => [l.id, peopleAt(l)]))
  const taken = landfills.flatMap((l) => l.spots ?? [l])
  const pick = () => from[Math.floor(random() * from.length)]
  function tryFor(wanted) {
    for (let tried = 0; tried < TRIES; tried += 1) {
      const start = pick()
      const [km, turn] = [NEAREST_KM + (FARTHEST_KM - NEAREST_KM) * random(), 2 * Math.PI * random()]
      const lat = Number((start.lat + (km * Math.cos(turn)) / KM_PER_DEGREE).toFixed(DIGITS))
      const lon = Number((start.lon + (km * Math.sin(turn)) / (KM_PER_DEGREE * Math.cos(rad(start.lat)))).toFixed(DIGITS))
      if (!isInside({ lat, lon }) || !taken.every((t) => distanceKm(t, { lat, lon }) >= CLEAR_OF_KM)) continue
      const near = peopleAt({ lat, lon })
      if (near !== null && isAlike(near, wanted)) return { lat, lon, people: near }
    }
    return null
  }
  const chosen = []
  let skipped = 0
  while (chosen.length < spots) {
    const found = tryFor(people.get(pick().id))
    if (found) chosen.push({ id: emptyId(chosen.length), ...found })
    else skipped += 1
  }
  return { chosen, skipped }
}

async function run() {
  const [landfills, tracts] = await Promise.all([loadLandfills(), loadTracts()])
  const { chosen, skipped } = chooseEmpty(landfills, (spot) => peopleAround(spot, tracts).people10km)
  await writeFile(new URL('../../data/empty-spots.json', import.meta.url), `[\n${chosen.map((s) => JSON.stringify(s)).join(',\n')}\n]\n`)
  process.stdout.write(`${chosen.length} empty spots, ${skipped} landfills in cities too big to copy were skipped\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await run()
