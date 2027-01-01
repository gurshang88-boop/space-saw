/** Works out where to point the camera so the whole cloud of gas is in the picture. */
const METRES_PER_DEGREE = 111_195
const WORLD_PIXELS = 512
const AROUND_THE_EARTH_M = 40_075_017
/** The few stray specks at the edge do not count, or one of them would push the camera far away. */
const MOST_OF_IT = 0.9
/** The cloud also rises off the ground, so it gets a bit more room than its shadow needs. */
const ROOM = 0.86
/** Mostly at the gas, but not all the way, so the spot it comes from stays in the picture too. */
const TOWARD_GAS = 0.7
const inRadians = (degrees) => (degrees * Math.PI) / 180

/** The middle of the gas, and how many metres it reaches from there. Null when there is no gas. */
export function spreadOf(plumes) {
  const cells = plumes.flatMap((plume) => plume.cells)
  const total = cells.reduce((sum, [, , amount]) => sum + amount, 0)
  if (!total) return null
  const middle = (at) => cells.reduce((sum, cell) => sum + cell[at] * cell[2], 0) / total
  const [lon, lat] = [middle(0), middle(1)]
  const wide = METRES_PER_DEGREE * Math.cos(inRadians(lat))
  const far = cells.map(([x, y]) => Math.hypot((x - lon) * wide, (y - lat) * METRES_PER_DEGREE)).sort((a, b) => a - b)
  return { lon, lat, metres: far[Math.floor((far.length - 1) * MOST_OF_IT)] }
}

/** The spot to look at: between the landfill and its gas, closer to the gas. */
export const spotBetween = (landfill, gas) => ({ lon: landfill.lon + (gas.lon - landfill.lon) * TOWARD_GAS, lat: landfill.lat + (gas.lat - landfill.lat) * TOWARD_GAS })

/** The closest zoom that still fits the gas in this many pixels. Leaning the camera over makes the ground look shorter. */
export function zoomThatFits({ lat, metres }, { width, height }, pitch) {
  const pixelsPerMetre = (ROOM * Math.min(width, height / Math.cos(inRadians(pitch)))) / (2 * metres)
  return Math.log2((pixelsPerMetre * AROUND_THE_EARTH_M * Math.cos(inRadians(lat))) / WORLD_PIXELS)
}
