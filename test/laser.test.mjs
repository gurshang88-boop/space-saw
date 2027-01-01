import assert from 'node:assert/strict'
import test from 'node:test'
import { cornersOf, laserTile, pictureOfHeights } from '../server/laser.mjs'
import { colorsOf } from '../server/level.mjs'
import { readPng } from '../server/read-png.mjs'
import { readFloats } from '../server/tiff.mjs'
import { lend } from './help/page.mjs'

const SHORT = 3
const LONG = 4
const EMPTY = -3.4e38

/** A tiny picture of heights, stored in square blocks the way the survey sends them. */
function heightFile(side, block, heightAt) {
  const across = Math.ceil(side / block)
  const blocks = across * across
  const blockBytes = block * block * 4
  const tags = [[256, SHORT, [side]], [257, SHORT, [side]], [258, SHORT, [32]], [259, SHORT, [1]], [322, SHORT, [block]], [323, SHORT, [block]], [324, LONG, null], [325, LONG, Array(blocks).fill(blockBytes)], [339, SHORT, [3]]]
  const listEnd = 8 + 2 + tags.length * 12 + 4
  const dataAt = listEnd + 2 * blocks * 4
  const file = Buffer.alloc(dataAt + blocks * blockBytes)
  file.write('II', 0, 'latin1')
  file.writeUInt16LE(42, 2)
  file.writeUInt32LE(8, 4)
  file.writeUInt16LE(tags.length, 8)
  let spare = listEnd
  tags.forEach(([tag, type, given], i) => {
    const values = given ?? Array.from({ length: blocks }, (_, n) => dataAt + n * blockBytes)
    const at = 10 + i * 12
    file.writeUInt16LE(tag, at)
    file.writeUInt16LE(type, at + 2)
    file.writeUInt32LE(values.length, at + 4)
    if (type === SHORT) return file.writeUInt16LE(values[0], at + 8)
    if (values.length === 1) return file.writeUInt32LE(values[0], at + 8)
    file.writeUInt32LE(spare, at + 8)
    values.forEach((value) => { spare = file.writeUInt32LE(value, spare) })
    return undefined
  })
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const n = Math.floor(y / block) * across + Math.floor(x / block)
      file.writeFloatLE(heightAt(x, y), dataAt + n * blockBytes + ((y % block) * block + (x % block)) * 4)
    }
  }
  return file
}
const heightOf = ([red, green, blue]) => red * 256 + green + blue / 256 - 32768

test('puts the blocks back in the right order', () => {
  const { width, values } = readFloats(heightFile(6, 4, (x, y) => y * 10 + x))
  assert.equal(width, 6)
  assert.deepEqual([values[0], values[5], values[6 * 5], values[35]], [0, 5, 50, 55])
})
test('says no to a file it cannot read', () => {
  const file = heightFile(4, 4, () => 1)
  file.writeUInt16LE(16, 10 + 2 * 12 + 8)
  assert.throws(() => readFloats(file), /Unexpected number file/)
})
test('the picture holds the real heights, to about a centimetre', () => {
  const { pixels } = readPng(pictureOfHeights({ width: 2, height: 1, values: Float32Array.from([115.43, -2.5]) }))
  assert.ok(Math.abs(heightOf(pixels.subarray(0, 3)) - 115.43) < 0.01)
  assert.equal(heightOf(pixels.subarray(3, 6)), -2.5)
})
test('a height turned into colors comes back the same', () => {
  assert.equal(heightOf(colorsOf(1234.5)), 1234.5)
})
test('a piece with any spot that was never measured is left out', () => {
  assert.equal(pictureOfHeights({ width: 2, height: 1, values: Float32Array.from([100, EMPTY]) }), null)
  assert.equal(pictureOfHeights({ width: 2, height: 1, values: Float32Array.from([100, NaN]) }), null)
})
test('the first piece covers the whole world, and pieces next to each other share an edge', () => {
  const [west, south, east, north] = cornersOf(0, 0, 0)
  assert.deepEqual([west, south], [-east, -north])
  assert.equal(cornersOf(16, 100, 50)[2], cornersOf(16, 101, 50)[0])
  assert.equal(cornersOf(16, 100, 50)[1], cornersOf(16, 100, 51)[3])
})
test('asks the survey for exactly this piece', async (t) => {
  const asked = []
  lend(t, 'fetch', async (url) => {
    asked.push(new URL(url))
    return new Response(heightFile(256, 128, (x) => 100 + x))
  })
  const { width, pixels } = readPng(await laserTile(15, 5167, 11826))
  assert.equal(width, 256)
  assert.equal(heightOf(pixels.subarray(3, 6)), 101)
  assert.equal(asked[0].searchParams.get('bbox'), cornersOf(15, 5167, 11826).join())
  assert.equal(asked[0].searchParams.get('size'), '256,256')
})
