import { distanceKm } from './geo.mjs'

/**
 * Where to start looking. Every measured day has a spot where its gas began, give or take a few dozen metres.
 * One day is a guess. When many days begin in the same small circle, that is where to check first.
 */
/**
 * How big the circle is. We tried 120, 150 and 200 metres. The next day's gas began inside 37%, 48% and 62% of the time.
 * Satellites see squares 30 to 60 metres wide and the wind moves the gas, so a smaller circle would claim too much.
 */
export const REACH_M = 200
/** With fewer days than this, two lucky ones could look like a pattern. */
export const FEWEST_DAYS = 3
const FEWEST_AGREE = 3
/** When most days begin somewhere else, no one spot stands out. */
const SMALLEST_SHARE = 0.4
const ROUNDS = 4
const METRES_PER_KM = 1000

/** The spot, or spots, where the gas began on each day it was seen. */
export const startsByDay = (landfill, looks, plumes) => landfill.days.filter((day) => day.by).map(({ date }) => ({
  date, starts: (looks[`${landfill.id}/${date}`]?.ids ?? []).map((id) => plumes.get(id)).filter(Boolean).map(({ lon, lat, kg }) => ({ lon, lat, kg })),
})).filter(({ starts }) => starts.length)

const metresTo = (spot, start) => distanceKm(spot, start) * METRES_PER_KM
/** The start closest to a spot on each day, only for days that have one inside the circle. */
const agreeing = (spot, days) => days.map(({ starts }) => starts.reduce((best, start) => (metresTo(spot, start) < metresTo(spot, best) ? start : best))).filter((start) => metresTo(spot, start) <= REACH_M)
const middleOf = (starts) => ({ lon: starts.reduce((sum, s) => sum + s.lon, 0) / starts.length, lat: starts.reduce((sum, s) => sum + s.lat, 0) / starts.length })

/** Slides the circle to the middle of the days inside it, a few times, and keeps it where most days fit. */
function settle(from, days) {
  let best = { spot: from, inside: agreeing(from, days) }
  for (let round = 0; round < ROUNDS; round += 1) {
    const spot = middleOf(best.inside)
    const inside = agreeing(spot, days)
    if (inside.length < best.inside.length) return best
    best = { spot, inside }
  }
  return best
}

/** The circle that holds the most days, or null when the days do not agree well enough to send anyone. */
export function leakSpot(days) {
  if (days.length < FEWEST_DAYS) return null
  const found = days.flatMap(({ starts }) => starts).map((start) => settle(start, days))
  const spread = ({ spot, inside }) => inside.reduce((sum, start) => sum + metresTo(spot, start), 0) / inside.length
  const best = found.reduce((a, b) => (b.inside.length > a.inside.length || (b.inside.length === a.inside.length && spread(b) < spread(a)) ? b : a))
  if (best.inside.length < FEWEST_AGREE || best.inside.length / days.length < SMALLEST_SHARE) return null
  return { ...best.spot, metres: REACH_M, days: best.inside.length, of: days.length }
}

/**
 * The fair test: put the pin down using only the days before, then look at the next one. Did it begin inside the circle?
 * "other" is any other spot to compare with, like the one the EPA has on its map.
 */
export function testOnNext(days, other = null) {
  const isIn = (spot, day) => Boolean(spot) && agreeing(spot, [day]).length > 0
  return days.map((day, at) => ({ day, pin: leakSpot(days.slice(0, at)) })).filter(({ pin }) => pin).map(({ day, pin }) => ({ date: day.date, isHit: isIn(pin, day), isOtherHit: isIn(other, day) }))
}
