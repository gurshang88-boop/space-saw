import assert from 'node:assert/strict'
import test from 'node:test'
import { createFader } from '../web/js/fader.js'
import { styleFor } from '../web/js/world-style.js'
import { lend } from './help/page.mjs'

/** A pretend screen that draws a frame only when told to. */
function screen(t) {
  let waiting = []
  lend(t, 'requestAnimationFrame', (draw) => { waiting = [...waiting, draw] })
  return { frame(time) {
    const due = waiting
    waiting = []
    due.forEach((draw) => draw(time))
  } }
}
function setUp(t, options) {
  const values = []
  return { values, fader: createFader((value) => values.push(value), options), ...screen(t) }
}

test('the map never fades colors by itself, because it would leave pieces of ground stuck halfway', () => {
  assert.equal(styleFor('http://localhost').transition.duration, 0)
})
test('a big change goes there in small steps and ends exactly on it', (t) => {
  const { values, fader, frame } = setUp(t)
  fader.to(0.6)
  ;[0, 100, 200, 300, 500, 600].forEach(frame)
  assert.equal(values.at(-1), 0.6)
  assert.ok(values.length >= 4)
  assert.deepEqual(values, [...values].sort((a, b) => a - b))
})
test('small changes happen at once, so holding a button does not lag', (t) => {
  const { values, fader } = setUp(t)
  fader.to(0.05)
  fader.to(0.1)
  assert.deepEqual(values, [0.05, 0.1])
})
test('a new change takes over from the one before', (t) => {
  const { values, fader, frame } = setUp(t)
  fader.to(1)
  ;[0, 210].forEach(frame)
  fader.to(0)
  ;[220, 420, 700].forEach(frame)
  assert.equal(values.at(-1), 0)
})
test('people who turned motion off get it at once', (t) => {
  const { values, fader } = setUp(t, { isStill: true })
  fader.to(0.8)
  assert.deepEqual(values, [0.8])
})
