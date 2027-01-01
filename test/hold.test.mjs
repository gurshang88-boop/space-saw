import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeClock } from './help/clock.mjs'
import { fakePage } from './help/page.mjs'
import { makeHoldable, nextAmount } from '../web/js/hold.js'

/** A button to hold, and a list of everything it reported. */
function setUp(t, { isStill = false } = {}) {
  const button = fakePage(t).createElement('button')
  const clock = fakeClock(t)
  const seen = { amounts: [], letGo: 0, done: 0 }
  const held = makeHoldable(button, {
    isStill,
    onChange: (amount) => { seen.amounts = [...seen.amounts, amount] },
    onLetGo: () => { seen.letGo += 1 },
    onDone: () => { seen.done += 1 },
  })
  return { button, clock, seen, held, last: () => seen.amounts.at(-1) }
}
const isClose = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got} should be ${want}`)

test('fills in 2.6 seconds and drains faster than it fills', () => {
  isClose(nextAmount(0, true, 1300), 0.5)
  isClose(nextAmount(0.9, false, 1300), 0)
  isClose(nextAmount(1, false, 650), 0.55)
})
test('never goes past full or below empty', () => {
  assert.equal(nextAmount(0.9, true, 99_999), 1)
  assert.equal(nextAmount(0.1, false, 99_999), 0)
  assert.equal(nextAmount(0.5, true, 0), 0.5)
})

test('holding all the way finishes once, and holding again does nothing', async (t) => {
  const { button, clock, seen, held, last } = setUp(t)
  button.fire('pointerdown')
  await clock.pass(1300)
  isClose(last(), 0.5)
  isClose(held.amount(), 0.5)
  await clock.pass(2000)
  button.fire('pointerup')
  button.fire('pointerdown')
  await clock.pass(1000)
  assert.deepEqual([last(), seen.done, seen.letGo], [1, 1, 0])
})
test('letting go early says so once, drains to empty and stops drawing', async (t) => {
  const { button, clock, seen, last } = setUp(t)
  button.fire('pointerdown')
  await clock.pass(1300)
  button.fire('pointerup')
  button.fire('blur')
  await clock.pass(2000)
  assert.deepEqual([last(), seen.letGo, seen.done, clock.isDrawing()], [0, 1, 0, false])
})
test('taking hold again carries on from where it had drained to', async (t) => {
  const { button, clock, last } = setUp(t)
  button.fire('pointerdown')
  await clock.pass(1300)
  button.fire('pointercancel')
  await clock.pass(260)
  isClose(last(), 0.32)
  button.fire('pointerdown')
  await clock.pass(260)
  isClose(last(), 0.42)
})
test('space and enter work like a finger, and a key that repeats does not restart it', async (t) => {
  const { button, clock, seen, last } = setUp(t)
  const press = button.fire('keydown', { key: ' ', repeat: false })
  await clock.pass(1300)
  button.fire('keydown', { key: ' ', repeat: true })
  await clock.pass(1400)
  assert.equal(press.isStopped, true)
  assert.deepEqual([last(), seen.done], [1, 1])
})
test('other keys do nothing', async (t) => {
  const { button, clock, seen } = setUp(t)
  const press = button.fire('keydown', { key: 'a', repeat: false })
  await clock.pass(500)
  assert.deepEqual([press.isStopped, seen.amounts], [false, []])
})
test('a screen reader can only click, so its click holds. A click that ends a real press does not', async (t) => {
  const { button, clock, seen } = setUp(t)
  button.fire('click', { detail: 1 })
  await clock.pass(300)
  assert.deepEqual(seen.amounts, [])
  button.fire('click', { detail: 0 })
  await clock.pass(3000)
  assert.equal(seen.done, 1)
})
test('with less motion turned on, one press is enough', async (t) => {
  const { button, clock, seen } = setUp(t, { isStill: true })
  button.fire('pointerdown')
  await clock.pass(100)
  assert.deepEqual([seen.amounts, seen.done], [[1], 1])
})
test('nothing happens while the button is turned off', async (t) => {
  const { button, clock, seen, held } = setUp(t)
  button.disabled = true
  button.fire('pointerdown')
  held.hold()
  await clock.pass(3000)
  assert.deepEqual([seen.amounts, seen.done], [[], 0])
})
test('a long press never opens the phone\'s menu', (t) => {
  const { button } = setUp(t)
  assert.equal(button.fire('contextmenu').isStopped, true)
})
test('once stopped, it never calls back again, even in the middle of a hold', async (t) => {
  fakePage(t)
  const clock = fakeClock(t)
  const button = globalThis.document.createElement('button')
  const seen = []
  const held = makeHoldable(button, { isStill: false, onChange: (amount) => seen.push(amount), onLetGo() {}, onDone: () => seen.push('done') })
  held.hold()
  await clock.pass(500)
  const before = seen.length
  held.stop()
  await clock.pass(5000)
  held.hold()
  await clock.pass(5000)
  assert.ok(before > 0)
  assert.equal(seen.length, before)
})
