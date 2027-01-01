import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { neverLooked, splitByPick, timesFor } from '../finder/two-answers.mjs'
import { choiceLine, factLines } from '../web/js/words.js'

const landfill = (chosen, other, reported, seen) => ({ answers: chosen === null ? null : { chosen, other }, reported: { kg: reported }, seen: { kg: seen } })

test('landfills are split by which answer they picked, and each side is averaged', () => {
  const split = splitByPick([landfill(100, 500, 100, 300), landfill(200, 900, 300, 500), landfill(800, 100, 800, 700)])
  assert.deepEqual(split, { lower: { count: 2, reported: 200, measured: 400 }, higher: { count: 1, reported: 800, measured: 700 } })
  assert.equal(timesFor(split.lower), 2)
})
test('a landfill with one answer, or two that are the same, is on neither side', () => {
  assert.deepEqual(splitByPick([landfill(null, null, 100, 300), landfill(100, 100, 100, 300)]), { lower: null, higher: null })
})
test('the numbers on screen are the ones the landfills on the map give', () => {
  const { summary, dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url)))
  assert.deepEqual(summary.picked, splitByPick(dumps))
  assert.ok(timesFor(summary.picked.lower) > timesFor(summary.picked.higher))
})
test('a landfill that picked the lower answer says how that side did, and that it is allowed', () => {
  const { summary, dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url)))
  const lower = dumps.find((l) => choiceLine(l))
  assert.match(factLines(lower, summary).join(' '), /169 measured landfills that picked the lower answer.*469.*896.*allowed/s)
  assert.doesNotMatch(factLines(dumps.find((l) => l.answers && !choiceLine(l)), summary).join(' '), /picked the lower answer/)
})
test('the second look leaves out landfills a plane checked, and ones the satellite has no number for', () => {
  const of = (id, answers) => ({ id, state: 'OH', answers })
  const list = neverLooked([of(1, { chosen: 8.76, other: 90 }), of(2, { chosen: 8.76, other: 90 }), of(3, null), of(4, { chosen: 8.76, other: 90 })], new Set([2]), { 1: { kg: 50 }, 2: { kg: 50 }, 3: { kg: 50 } })
  assert.equal(list.length, 1)
  assert.equal(list[0].seen.kg, 50)
  assert.ok(Math.abs(list[0].reported.kg - 1) < 0.01)
})
test('a satellite that had no part in it sees the same split', () => {
  const { summary } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url)))
  const { lower, higher } = summary.pickedBySecond
  assert.ok(lower.reported < higher.reported && timesFor(lower) > 1 && timesFor(higher) < 1)
})
