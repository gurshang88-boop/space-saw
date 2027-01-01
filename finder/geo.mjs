const EARTH_KM = 6371
/** A little under the real number, so the quick check below never skips a place that is close enough. */
const KM_PER_DEGREE = 111
const rad = (deg) => (deg * Math.PI) / 180

/** Distance between two { lat, lon } points in kilometres. */
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The closest place to a point within a limit, or null. */
export function nearest(point, places, limitKm) {
  const isClose = (place) => Math.abs(place.lat - point.lat) * KM_PER_DEGREE <= limitKm
  const best = places.reduce((found, place) => {
    if (!isClose(place)) return found
    const km = distanceKm(point, place)
    return km < found.km ? { place, km } : found
  }, { place: null, km: Infinity })
  return best.km <= limitKm ? best : null
}
