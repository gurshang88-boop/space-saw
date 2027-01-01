import { distanceKm } from './geo.mjs'

/** A second satellite is only mentioned where it is sure. Its amounts are rough, so two digits are plenty. */
const DIGITS = 2
/** Closer than this, it cannot tell two landfills apart. It is how wide a town is in the fit. */
const TOO_CLOSE_KM = 15
const rough = (kg) => Number(kg.toPrecision(DIGITS))

/** found is one landfill's entry in data/second-satellite.json. Gives nothing at all when the satellite could not tell. */
export function alsoSeen(found, landfill, landfills) {
  if (!found?.clear) return {}
  const isShared = landfills.some((other) => other.id !== landfill.id && distanceKm(landfill, other) <= TOO_CLOSE_KM)
  return { alsoSeen: { kg: rough(found.kg), give: rough(found.give), ...(isShared ? { isShared } : {}) } }
}
