/** Picks which wind to ride and works out where the puff is. No drawing here, so it can be tested. */
import { metresFrom } from './gas-math.js'
import { pathOf } from './wind-math.js'
import { milesBetween } from './words.js'

const METRES_PER_DEGREE = 111_195
const MINUTES_AN_HOUR = 60
/** Closer than this the ride would be over before it starts, so a farther school goes first. */
const SHORT_MILES = 0.5
/** A block with fewer people than this is not worth calling "homes". */
const ENOUGH_PEOPLE = 10
const RIDE_MS = { base: 9000, perMile: 1700, most: 14_500 }
const HOMES = 'the closest homes'

/** The closest one that still makes a ride. If all of them are very close, just the closest. */
function closest(landfill, places) {
  const far = places.map((place) => ({ place, miles: milesBetween(landfill, place) })).sort((a, b) => a.miles - b.miles)
  return far.find(({ miles }) => miles >= SHORT_MILES) ?? far[0] ?? null
}

function rideIn(landfill, near, hour, isSchool) {
  const path = pathOf(landfill, near, hour)
  if (!path) return null
  const homes = () => near.blocks.filter(([, , people]) => people >= ENOUGH_PEOPLE).map(([lon, lat]) => ({ name: HOMES, lon, lat })).filter((home) => pathOf(landfill, { blocks: [], schools: [home] }, hour).schools.length)
  const found = closest(landfill, isSchool ? path.schools : homes())
  return found && { ...found, isSchool, hour, path, minutes: (found.miles / hour.mph) * MINUTES_AN_HOUR }
}

/** The next hour, counting from "from", when the real forecast carries air to a school. With no school in any hour, the closest homes. Null when the air never heads for anyone. */
export function chooseRide({ landfill, near, hours, from = 0 }) {
  const order = hours.map((_, i) => (i + from) % hours.length)
  for (const isSchool of [true, false]) {
    for (const at of order) {
      const ride = rideIn(landfill, near, hours[at], isSchool)
      if (ride) return { ...ride, at }
    }
  }
  return null
}

/** How long the ride takes on screen. Farther is longer, but never long enough to get boring. */
export const rideMs = (miles) => Math.min(RIDE_MS.most, RIDE_MS.base + RIDE_MS.perMile * miles)

/** Starts gently and lands gently. */
export const ease = (t) => t * t * (3 - 2 * t)

/** The straight line from the landfill to where the ride ends, in metres. */
export function lineTo(landfill, place) {
  const [east, north] = metresFrom(landfill, [place.lon, place.lat])
  const metres = Math.hypot(east, north) || 1
  const wide = METRES_PER_DEGREE * Math.cos((landfill.lat * Math.PI) / 180)
  const toward = [east / metres, north / metres]
  return {
    metres, toward,
    /** A spot this many metres along the line. Below zero is behind the landfill. */
    at: (far) => ({ lon: landfill.lon + (toward[0] * far) / wide, lat: landfill.lat + (toward[1] * far) / METRES_PER_DEGREE }),
  }
}
