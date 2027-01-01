import { distanceKm } from '../geo.mjs'

/** True when any of these readings is this close to the landfill. */
export const isNearAny = (landfill, readings, km) => readings.some((r) => Math.abs(r.lat - landfill.lat) < 1 && distanceKm(landfill, r) <= km)
