import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { askText } from '../web/js/guess.js'
import { closerOne, isTooFar } from '../web/js/words.js'

const TOWN = { name: 'Townville', lat: 40, lon: -80 }
const at = (id, lat, over = {}) => ({ id, name: `L${id}`, city: 'Townville', state: 'OH', lat, lon: -80, reported: 300, ...over })

test('names a closer landfill only when it is clearly closer', () => {
  const near = at(1, 40.1, { guess: 500 })
  assert.equal(closerOne(TOWN, 60, [near, at(2, 41, { guess: 9 })]).landfill.id, 1)
  assert.equal(closerOne(TOWN, 8, [near]), null)
  assert.equal(closerOne(TOWN, 60, []), null)
})
test('a landfill with no guess is only named when nothing measured is around', () => {
  const quiet = at(1, 40.1)
  assert.equal(closerOne(TOWN, 30, [quiet]), null)
  assert.equal(closerOne(TOWN, 90, [quiet]).landfill.id, 1)
})
test('a measured landfill across an ocean is too far', () => assert.deepEqual([isTooFar(100), isTooFar(2388)], [false, true]))
test('the letter only talks about a prediction when there is one', () => {
  const withGuess = askText(at(1, 40, { guess: 500, low: 200, high: 900 }), null, 'Today')
  const without = askText(at(1, 40), null, 'Today')
  assert.match(withGuess, /predicts about 500.*This is a prediction/s)
  assert.doesNotMatch(without, /predict|undefined|NaN/)
  assert.match(without, /reported 300/)
})
test('the list of other landfills has a place and a report for each, and never a measured one', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../web/data/${name}.json`, import.meta.url), 'utf8'))
  const [others, measured] = [read('others'), new Set(read('world').dumps.map((d) => d.id))]
  assert.ok(others.length > 600)
  assert.ok(others.every((l) => l.name && l.city && l.state && Number.isFinite(l.lat) && Number.isFinite(l.lon) && l.reported >= 0))
  assert.deepEqual(others.filter((l) => measured.has(l.id)), [])
  assert.ok(others.every((l) => l.guess === undefined || (l.low < l.guess && l.guess < l.high)))
})
