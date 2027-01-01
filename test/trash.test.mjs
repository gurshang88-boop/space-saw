import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { ACROSS as CELLS, CELL, NAMES, cellsOf } from '../finder/trash/cells.mjs'
import { askForest, dice, growForest } from '../finder/trash/forest.mjs'
import { answersFor, bestSquare, foldsOf, pile, smooth } from '../finder/trash/learn.mjs'
import { PHOTO } from '../finder/trash/photo.mjs'
import { ACROSS, SQUARE_M, packSure, pilesIn, trashIn, unpackSure } from '../web/js/trash-math.js'

const flat = (value) => new Float32Array(ACROSS ** 2).fill(value)
const withPile = (sure, cells, value) => sure.map((old, at) => (cells.includes(at) ? value : old))
const at = (row, column) => row * ACROSS + column

test('what the AI saw fits in one letter a square, and comes back almost the same', () => {
  const sure = Float32Array.from({ length: ACROSS ** 2 }, (_, n) => (n % 100) / 100)
  const back = unpackSure(packSure(sure))
  assert.ok(back.every((value, n) => Math.abs(value - sure[n]) < 0.01))
  assert.throws(() => unpackSure('ABC'), /not complete/)
  assert.throws(() => unpackSure(undefined), /not complete/)
})
test('says nothing when it is not sure enough', () => {
  assert.equal(trashIn(flat(0.3)), null)
  assert.equal(trashIn(withPile(flat(0.1), [at(5, 5)], 0.9)), null, 'one square alone is a truck, not a pile')
})
test('outlines the pile it is most sure about, and knows where that is', () => {
  const [good, weaker] = [[at(29, 29), at(29, 30), at(30, 29), at(30, 30)], [at(3, 3), at(3, 4), at(4, 3)]]
  const found = trashIn(withPile(withPile(flat(0.1), good, 0.95), weaker, 0.93))
  assert.deepEqual([...found.cells].sort(), [...good].sort())
  assert.equal(found.metres, 4 * SQUARE_M ** 2)
  found.spot.forEach((metres) => assert.ok(Math.abs(metres) < 0.001, 'a pile in the middle is zero metres away'))
  const [east, north] = trashIn(withPile(flat(0.1), [at(0, 57), at(0, 58), at(0, 59)], 0.9)).spot
  assert.ok(east > 0 && north > 0, 'the first row is north, and the last column is east')
})
test('piles do not wrap around the side of the photo', () => {
  const piles = pilesIn(withPile(flat(0), [at(4, ACROSS - 1), at(5, 0)], 1), 0.5, 1)
  assert.equal(piles.length, 2)
})

test('the same seed always rolls the same numbers', () => {
  const [one, two] = [dice(7), dice(7)]
  assert.deepEqual(Array.from({ length: 5 }, one), Array.from({ length: 5 }, two))
  assert.notEqual(dice(7)(), dice(8)())
})
test('a forest learns a rule it was only shown examples of', () => {
  const roll = dice(1)
  const [width, count] = [3, 400]
  const rows = Float32Array.from({ length: width * count }, roll)
  const isYes = Uint8Array.from({ length: count }, (_, n) => Number(rows[n * width + 1] > 0.6))
  const forest = growForest({ rows, width, isYes }, { trees: 15, deepest: 5, smallest: 3, tries: 3, cuts: 6, each: 200, seed: 3 })
  const fresh = Float32Array.from({ length: width * count }, roll)
  const sure = askForest(forest, { rows: fresh, width })
  const right = Array.from(sure).filter((value, n) => (value > 0.5) === (fresh[n * width + 1] > 0.6)).length
  assert.ok(right / count > 0.93, `only ${right} of ${count} right`)
})
test('no landfill is ever tested by a forest that has seen it', () => {
  const list = Array.from({ length: 47 }, (_, n) => n)
  const folds = foldsOf(list, 6)
  folds.forEach(({ test: held, train }) => assert.ok(held.every((n) => !train.includes(n))))
  assert.deepEqual(folds.flatMap((fold) => fold.test).sort((a, b) => a - b), list)
})
test('half-trash squares and unclear spots teach nothing', () => {
  const whole = new Uint8Array(CELLS ** 2).fill(1)
  const answers = answersFor({ trash: [[2, 2, 4, 4]], unsure: [[8, 8, 9, 9]] }, whole)
  const says = (x, y) => answers[Math.floor((y * 100) / CELL) * CELLS + Math.floor((x * 100) / CELL)]
  assert.equal(says(3, 3), 1)
  assert.equal(says(6, 6), 0)
  assert.equal(says(4.1, 3), 2)
  assert.equal(says(8.5, 8.5), 2)
  const cells = { width: 1, rows: Float32Array.from({ length: CELLS ** 2 }, (_, n) => n) }
  const kept = pile([{ cells, answers }])
  assert.equal(kept.rows.length, answers.filter((answer) => answer !== 2).length)
  assert.equal(kept.isYes.reduce((a, b) => a + b, 0), answers.filter((answer) => answer === 1).length)
})
test('smoothing keeps an even picture even, and calms a single loud square', () => {
  assert.ok(smooth(flat(0.4)).every((value) => Math.abs(value - 0.4) < 1e-6))
  const calm = smooth(withPile(flat(0), [at(10, 10)], 1))
  assert.ok(calm[at(10, 10)] < 0.3 && calm[at(10, 11)] > 0)
  assert.equal(bestSquare(calm), at(10, 10))
  assert.notEqual(bestSquare(calm, (n) => n !== at(10, 10)), at(10, 10))
})
test('a photo becomes clues a computer can use: grass is green, gravel is not', () => {
  const dots = PHOTO.side ** 2 * 3
  const isLeft = (i) => Math.floor(i / 3) % PHOTO.side < PHOTO.side / 2
  const color = Uint8Array.from({ length: dots }, (_, i) => (isLeft(i) ? [60, 90, 50][i % 3] : 170))
  const infrared = Uint8Array.from({ length: dots }, (_, i) => (isLeft(i) ? 200 : 170))
  const { width, rows, isWhole } = cellsOf({ color, infrared })
  const green = (row, column) => rows[(row * CELLS + column) * width + 1 + NAMES.indexOf('green')]
  assert.ok(green(10, 5) > 0.4)
  assert.ok(Math.abs(green(10, CELLS - 5)) < 0.01)
  assert.ok(isWhole.every(Boolean))
})

test('every landfill the AI looked at has a full picture and a date, and the test it passed is written down', () => {
  const folder = new URL('../web/data/trash/', import.meta.url)
  const files = readdirSync(folder)
  assert.ok(files.length > 250)
  files.forEach((name) => {
    const { box, date, sure } = JSON.parse(readFileSync(new URL(name, folder), 'utf8'))
    assert.equal(unpackSure(sure).length, ACROSS ** 2, name)
    assert.match(date, /^20\d\d-/, name)
    assert.ok(box.west < box.east && box.south < box.north, name)
  })
  const { hits, landfills, luck } = JSON.parse(readFileSync(new URL('../web/data/trash-test.json', import.meta.url), 'utf8'))
  assert.ok(hits / landfills > luck * 10, 'it has to beat luck by a lot to be worth showing')
})
