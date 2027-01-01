import { MATCH_KM } from './constants.mjs'
import { distanceKm } from './geo.mjs'

/**
 * EPA holds two places on the map for most landfills: one from the gas reports and one from its landfill list.
 * Some of the ones in the gas reports are many kilometers off, so a plane can measure a landfill and nobody notices whose gas it is.
 */

/** The landfill at the spot in EPA's landfill list, when the two do not agree. Otherwise it stays where it is. */
export function rightSpot(landfill, listed = []) {
  const [closest] = listed.map((spot) => ({ ...spot, km: distanceKm(landfill, spot) })).sort((a, b) => a.km - b.km)
  return closest && closest.km > MATCH_KM ? { ...landfill, lat: closest.lat, lon: closest.lon, movedKm: closest.km } : landfill
}

/** Every place EPA has for a landfill, on the landfill itself. Gas close to any of them is its gas. */
export const withSpots = (landfill, listed = []) => ({ ...rightSpot(landfill, listed), spots: [{ lat: landfill.lat, lon: landfill.lon }, ...listed] })
