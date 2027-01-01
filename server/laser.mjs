import { getBytes } from '../scripts/http.mjs'
import { colorsOf } from './level.mjs'
import { toPng } from './png.mjs'
import { readFloats } from './tiff.mjs'

/** The ground as lasers on planes measured it: USGS 3DEP, about 1 metre a pixel in most of the US, free and with no key. */
const LASER_MAP = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
export const LASER = { min: 15, max: 16 }
const SIDE = 256
const OPTIONS = { tries: 2, timeoutMs: 15_000 }
/** Half the way around the Earth in the units web maps use. */
const HALF_WORLD = 20_037_508.342789244
/** No ground on Earth is outside these. The survey marks empty spots with a huge number. */
const LOWEST_M = -450
const HIGHEST_M = 8900
/** Heights are kept to 1/64 of a metre. Finer than that is only noise, and it makes the files bigger. */
const STEPS_A_METRE = 64

/** The corners of one map piece: west, south, east, north. */
export function cornersOf(z, x, y) {
  const side = (2 * HALF_WORLD) / 2 ** z
  return [x * side - HALF_WORLD, HALF_WORLD - (y + 1) * side, (x + 1) * side - HALF_WORLD, HALF_WORLD - y * side]
}

function addressOf(z, x, y) {
  const ask = { bbox: cornersOf(z, x, y).join(), bboxSR: 3857, imageSR: 3857, size: `${SIDE},${SIDE}`, format: 'tiff', pixelType: 'F32', interpolation: 'RSP_BilinearInterpolation', f: 'image' }
  return `${LASER_MAP}?${new URLSearchParams(ask)}`
}

/** The heights as a picture the map can read. Null when any part was never measured, so the coarser ground is used there. */
export function pictureOfHeights({ width, height, values }) {
  if (!values.every((metres) => metres > LOWEST_M && metres < HIGHEST_M)) return null
  const pixels = Buffer.alloc(width * height * 3)
  values.forEach((metres, i) => pixels.set(colorsOf(Math.round(metres * STEPS_A_METRE) / STEPS_A_METRE), i * 3))
  return toPng(pixels, width, height)
}

export const laserTile = async (z, x, y) => pictureOfHeights(readFloats(await getBytes(addressOf(z, x, y), OPTIONS)))
