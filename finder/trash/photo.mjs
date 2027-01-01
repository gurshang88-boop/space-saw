/** One square photo of a landfill: how big it is, and how to get from its dots to places on the ground. */
export const PHOTO = { side: 1200, metres: 1200 }
const METRES_PER_DEGREE = 111_195
const wideAt = (lat) => METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)

/** The square around a spot, north up. */
export function boxAround({ lat, lon }, metres = PHOTO.metres) {
  const [tall, wide] = [metres / 2 / METRES_PER_DEGREE, metres / 2 / wideAt(lat)]
  return { west: lon - wide, east: lon + wide, south: lat - tall, north: lat + tall }
}

/** The place under a dot, counted from the top left. */
export const placeOf = (box, x, y) => ({ lon: box.west + (x / PHOTO.side) * (box.east - box.west), lat: box.north - (y / PHOTO.side) * (box.north - box.south) })
