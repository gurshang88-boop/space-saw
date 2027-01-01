/** The numbers behind the wind. No drawing here, so it can be tested. */
import { metresFrom } from './gas-math.js'

const HALF_SLICE = Math.PI / 8
export const SPREAD = Math.tan(HALF_SLICE)
/** Right at the landfill the path is already this wide, in metres. */
export const START_WIDTH = 150
/** Below this many miles an hour the direction jumps around too much to say anything. */
export const TOO_LIGHT = 2
const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest']
const rad = (deg) => (deg * Math.PI) / 180

/** Wind is named for where it comes from. This is where it goes, as steps east and north. */
export const towardOf = (from) => [Math.sin(rad(from + 180)), Math.cos(rad(from + 180))]
export const headingName = (from) => NAMES[Math.round((((from + 180) % 360) / 45)) % 8]

/** True inside a 45 degree slice that starts at the landfill and opens downwind. */
export function isInPath([east, north], [towardEast, towardNorth]) {
  const along = east * towardEast + north * towardNorth
  const across = Math.abs(north * towardEast - east * towardNorth)
  return along > 0 && across <= along * SPREAD + START_WIDTH
}

/** Who the air is heading toward in one hour. Null when the wind is too light to say. */
export function pathOf(landfill, near, { mph, from }) {
  if (mph < TOO_LIGHT) return null
  const toward = towardOf(from)
  const inPath = (lon, lat) => isInPath(metresFrom(landfill, [lon, lat]), toward)
  return {
    people: near.blocks.reduce((sum, [lon, lat, people]) => sum + (inPath(lon, lat) ? people : 0), 0),
    schools: near.schools.filter((s) => inPath(s.lon, s.lat)),
  }
}

/** The first hour the wind heads toward a place, or null. */
export const nextToward = (landfill, place, hours) => hours.findIndex(({ mph, from }) => mph >= TOO_LIGHT && isInPath(metresFrom(landfill, [place.lon, place.lat]), towardOf(from)))
