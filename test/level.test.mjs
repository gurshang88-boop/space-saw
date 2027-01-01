import test from 'node:test'
import assert from 'node:assert/strict'
import { levelGround } from '../server/level.mjs'
import { toPng } from '../server/png.mjs'
import { readPng } from '../server/read-png.mjs'

const SIDE = 8
const metres = (height) => { const value = Math.round((height + 32768) * 256); return [value >> 16, (value >> 8) & 255, value & 255] }
const heightAt = ({ pixels, width }, x, y) => { const i = (y * width + x) * 3; return pixels[i] * 256 + pixels[i + 1] + pixels[i + 2] / 256 - 32768 }
/** A small piece of ground, with a height for every pixel. */
const ground = (heightOf) => toPng(Buffer.from(Array.from({ length: SIDE * SIDE }, (_, i) => metres(heightOf(i % SIDE, Math.floor(i / SIDE)))).flat()), SIDE, SIDE)

test('reads back exactly what was written', () => {
  const { width, height, pixels } = readPng(ground((x, y) => 100 + x + y))
  assert.deepEqual([width, height, pixels.length], [SIDE, SIDE, SIDE * SIDE * 3])
  assert.equal(heightAt({ pixels, width }, 3, 4), 107)
})
test('takes out one bad pixel and leaves the rest alone', () => {
  const fixed = readPng(levelGround(ground((x, y) => (x === 4 && y === 4 ? 180 : 100))))
  assert.equal(heightAt(fixed, 4, 4), 100)
  assert.equal(heightAt(fixed, 0, 0), 100)
})
test('takes out a hole the same way', () => assert.equal(heightAt(readPng(levelGround(ground((x, y) => (x === 2 && y === 5 ? 20 : 100)))), 2, 5), 100))
test('a real cliff stays a cliff', () => {
  const cliff = ground((x) => (x < 4 ? 100 : 160))
  assert.equal(levelGround(cliff), cliff)
})
test('smooth ground comes back untouched', () => {
  const slope = ground((x) => 100 + x * 5)
  assert.equal(levelGround(slope), slope)
})
test('says so when the file is not a plain PNG', () => assert.throws(() => readPng(Buffer.alloc(40)), /Not a PNG/))
