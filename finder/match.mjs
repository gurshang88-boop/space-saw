import { MATCH_KM, SHARED_SITE_KM } from './constants.mjs'
import { distanceKm, nearest } from './geo.mjs'

const spotsOf = (landfill) => (landfill.spots ?? [landfill]).map(({ lat, lon }) => ({ lat, lon, id: landfill.id }))

/** Hands every plume and every empty look to the landfill it belongs to. */
export function matchToLandfills({ landfills, plumes, sources }) {
  const spots = landfills.flatMap(spotsOf)
  const owner = (point) => nearest(point, spots, MATCH_KM)?.place.id ?? null
  const plumesOf = Map.groupBy(plumes, owner)
  const sourcesOf = Map.groupBy(sources, owner)
  return landfills
    .filter((l) => plumesOf.has(l.id) || sourcesOf.has(l.id))
    .map((landfill) => ({
      landfill,
      plumes: plumesOf.get(landfill.id) ?? [],
      emptyLooks: (sourcesOf.get(landfill.id) ?? []).flatMap((s) => s.emptyLooks),
    }))
}

/** Other reporting landfills so close that a plume could be theirs. */
export const neighborsOf = (landfill, landfills) =>
  landfills.filter((other) => other.id !== landfill.id && distanceKm(landfill, other) <= SHARED_SITE_KM)
