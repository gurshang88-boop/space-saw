/** Turns UTM metres into longitude and latitude on the WGS84 ellipsoid. */
const A = 6378137
const E2 = 0.00669437999014
const K0 = 0.9996
const EP2 = E2 / (1 - E2)
const E1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2))
const DEG = 180 / Math.PI

export function utmToLonLat(east, north, zone, isSouth = false) {
  const x = east - 500000
  const mu = (isSouth ? north - 10000000 : north) / K0 / (A * (1 - E2 / 4 - (3 * E2 ** 2) / 64 - (5 * E2 ** 3) / 256))
  const foot = mu + ((3 * E1) / 2 - (27 * E1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * E1 ** 2) / 16 - (55 * E1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * E1 ** 3) / 96) * Math.sin(6 * mu)
  const [sin, cos, tan] = [Math.sin(foot), Math.cos(foot), Math.tan(foot)]
  const c = EP2 * cos ** 2
  const t = tan ** 2
  const n = A / Math.sqrt(1 - E2 * sin ** 2)
  const r = (A * (1 - E2)) / (1 - E2 * sin ** 2) ** 1.5
  const d = x / (n * K0)
  const lat = foot - ((n * tan) / r) * (d ** 2 / 2 - ((5 + 3 * t + 10 * c - 4 * c ** 2 - 9 * EP2) * d ** 4) / 24)
  const lon = (d - ((1 + 2 * t + c) * d ** 3) / 6 + ((5 - 2 * c + 28 * t - 3 * c ** 2 + 8 * EP2 + 24 * t ** 2) * d ** 5) / 120) / cos
  return [lon * DEG + zone * 6 - 183, lat * DEG]
}
