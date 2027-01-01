import { toPng } from './png.mjs'
import { readPng } from './read-png.mjs'

/** Takes single bad pixels out of the ground heights. A few survey errors stand up like towers when seen from the ground. */
const SEA = 32768
const STICKS_OUT_M = 14
const REACH = 2
const HALF = 0.5

const heightAt = (pixels, i) => pixels[i * 3] * 256 + pixels[i * 3 + 1] + pixels[i * 3 + 2] / 256 - SEA
/** One height as the three colors the map reads it from. */
export function colorsOf(metres) {
  const value = Math.round((metres + SEA) * 256)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

/** The middle height of everything around one pixel. */
function middleAround(heights, width, height, x, y) {
  const near = []
  for (let row = Math.max(0, y - REACH); row <= Math.min(height - 1, y + REACH); row += 1) {
    for (let column = Math.max(0, x - REACH); column <= Math.min(width - 1, x + REACH); column += 1) near.push(heights[row * width + column])
  }
  return near.sort((a, b) => a - b)[Math.floor(near.length * HALF)]
}

/** Cheap first look: does this pixel differ a lot from any pixel right next to it? Nearly none do, so this keeps it fast. */
function isSteep(heights, width, height, x, y) {
  const i = y * width + x
  return [x > 0 && i - 1, x < width - 1 && i + 1, y > 0 && i - width, y < height - 1 && i + width].some((other) => other !== false && Math.abs(heights[other] - heights[i]) > STICKS_OUT_M)
}

/** Returns the same picture, byte for byte, when nothing sticks out. */
export function levelGround(file) {
  const { width, height, pixels } = readPng(file)
  const heights = Float64Array.from({ length: width * height }, (_, i) => heightAt(pixels, i))
  const fixes = []
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isSteep(heights, width, height, x, y)) continue
      const middle = middleAround(heights, width, height, x, y)
      if (Math.abs(middle - heights[y * width + x]) > STICKS_OUT_M) fixes.push([y * width + x, middle])
    }
  }
  if (!fixes.length) return file
  const fixed = Buffer.from(pixels)
  fixes.forEach(([i, metres]) => {
    fixed.set(colorsOf(metres), i * 3)
  })
  return toPng(fixed, width, height)
}
