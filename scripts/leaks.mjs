import { REACH_M, leakSpot, startsByDay, testOnNext } from '../finder/leaks.mjs'
import { load, savePacked } from './files.mjs'

/** Saves where to start looking at every landfill whose measured days agree on a spot, with each day's own starting spots. */
const PLACES = 6
const [{ dumps }, looks, plumes, spots] = await Promise.all(['web/data/world.json', 'data/looks.json', 'data/raw/plumes.json', 'data/spots.json'].map(load))
const byId = new Map(plumes.map((plume) => [plume.id, plume]))
const short = (value) => Number(value.toFixed(PLACES))

/** How often the next day's gas began inside the circle, next to how often it was that close to the EPA's spot on the map. */
const results = dumps.map((landfill) => testOnNext(startsByDay(landfill, looks, byId), spots[landfill.id]?.[0] ?? null)).filter((list) => list.length)
const tried = results.flat()
const test = { landfills: results.length, days: tried.length, metres: REACH_M, hits: tried.filter((t) => t.isHit).length, epaHits: tried.filter((t) => t.isOtherHit).length }

const found = Object.fromEntries(dumps.flatMap((landfill) => {
  const days = startsByDay(landfill, looks, byId)
  const spot = leakSpot(days)
  if (!spot) return []
  const starts = days.map(({ date, starts: all }) => ({ date, spots: all.map(({ lon, lat, kg }) => [short(lon), short(lat), Math.round(kg ?? 0)]) }))
  return [[landfill.id, { ...spot, lon: short(spot.lon), lat: short(spot.lat), starts }]]
}))
await savePacked('web/data/leaks.json', { test, spots: found })
const all = Object.values(found)
process.stdout.write(`${all.length} of ${dumps.length} landfills have a spot to check first. On average ${(all.reduce((sum, l) => sum + l.days / l.of, 0) / all.length * 100).toFixed(0)}% of days agree.\nIn the test, ${test.hits} of ${test.days} next days began inside the circle, and ${test.epaHits} were that close to the EPA's spot.\n`)
