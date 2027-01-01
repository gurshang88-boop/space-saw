import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { firstGases, gasesFor } from '../scripts/keep.mjs'
import { dayGas, typicalDay } from '../web/js/day-gas.js'
import { dayLine, pictureLine } from '../web/js/words.js'
import { sampleLandfill } from './help/sample.mjs'

const DRAWN = { date: '2024-03-05', kg: 500, by: 'plane' }
const PLAIN = { date: '2024-06-10', kg: 1000, by: 'plane', noPicture: true }
const both = sampleLandfill({ days: [DRAWN, PLAIN] })
const none = sampleLandfill({ days: [PLAIN] })
const LOOKS = { '7/2024-03-05': { ids: ['a'] }, '7/2024-06-10': { ids: ['b'] } }

test('starts on a day that has a picture, even when another day is closer to the average', () => {
  assert.equal(typicalDay(both).date, DRAWN.date)
  assert.equal(typicalDay(none).date, PLAIN.date)
})
test('a day with no picture clears the last one instead of asking for a file that does not exist', async () => {
  const [done, problems] = [[], []]
  const layer = { clear: () => done.push('clear'), show: () => done.push('show'), setShare: () => {} }
  await dayGas({ landfill: both, layer, onProblem: (text) => problems.push(text) }).showDay(PLAIN)
  assert.deepEqual([done, problems], [['clear'], []])
})
test('says plainly when there is only an amount', () => {
  assert.match(dayLine(PLAIN), /not a picture/)
  assert.doesNotMatch(dayLine(DRAWN), /picture/)
  assert.match(pictureLine(none), /not a picture/)
  assert.equal(pictureLine(both), '')
})
test('saving for no wifi does not look for pictures that do not exist', () => {
  assert.deepEqual(gasesFor([both], LOOKS), [['a']])
  assert.deepEqual(firstGases([both, none], LOOKS), [['a']])
})
test('nearly every landfill on the map has a picture to show', () => {
  const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url)))
  assert.ok(dumps.some((l) => l.days.some((day) => day.noPicture)))
  assert.ok(dumps.filter((l) => pictureLine(l)).length <= 3)
})
