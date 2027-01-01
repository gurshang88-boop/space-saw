/** Which map pieces cover a place. Same numbering every web map uses. No drawing here, so it can be tested. */
const KM_PER_DEGREE = 111.32
const rad = (deg) => (deg * Math.PI) / 180
const deg = (rad) => (rad * 180) / Math.PI

export function tileAt({ lat, lon }, z) {
  const across = 2 ** z
  const inside = (n) => Math.min(across - 1, Math.max(0, Math.floor(n)))
  return { x: inside(((lon + 180) / 360) * across), y: inside(((1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2) * across) }
}

export function tilesInBox({ west, south, east, north }, z) {
  const [first, last] = [tileAt({ lat: north, lon: west }, z), tileAt({ lat: south, lon: east }, z)]
  return Array.from({ length: last.x - first.x + 1 }, (_, i) => first.x + i).flatMap((x) => Array.from({ length: last.y - first.y + 1 }, (_, i) => ({ z, x, y: first.y + i })))
}

export function tilesAround({ lat, lon }, km, z) {
  const [tall, wide] = [km / KM_PER_DEGREE, km / (KM_PER_DEGREE * Math.cos(rad(lat)))]
  return tilesInBox({ west: lon - wide, east: lon + wide, south: lat - tall, north: lat + tall }, z)
}

/** The spot on the ground this far across and down a map piece. 0 is one edge, 1 is the other. */
export const spotIn = ({ z, x, y }, across, down) => ({ lon: ((x + across) / 2 ** z) * 360 - 180, lat: deg(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + down)) / 2 ** z)))) })

/**
 * What a flight to a landfill asks for, as kind, zoom and how many km around. We counted what the map really loads on the way.
 * What is seen at the end comes first, because that is where people look the longest.
 */
const FIRST = [['photo', 12, 16], ['photo', 14, 4], ['ground', 13, 6], ['sharp', 15, 1.8], ['photo', 13, 8], ['ground', 14, 3]]
const REST = [
  ['photo', 10, 80], ['photo', 15, 2.6], ['ground', 12, 12], ['sharp', 16, 1.3], ['ground', 15, 2], ['photo', 11, 42], ['photo', 9, 160], ['photo', 8, 280], ['sharp', 14, 5],
  ['ground', 11, 24], ['ground', 10, 46], ['photo', 14, 7], ['photo', 13, 14], ['photo', 16, 1.6], ['ground', 16, 1], ['sharp', 17, 0.6], ['buildings', 14, 3],
]
const namesOf = (landfill, list) => list.flatMap(([kind, zoom, km]) => tilesAround(landfill, km, zoom).map(({ z, x, y }) => `tiles/${kind}/${z}/${x}/${y}`))

/** Enough to land on without a hole in the ground. */
export const firstPieces = (landfill) => [...new Set(namesOf(landfill, FIRST))]
/** Everything the whole flight needs, most important first. */
export const flightPieces = (landfill) => [...new Set(namesOf(landfill, [...FIRST, ...REST]))]
