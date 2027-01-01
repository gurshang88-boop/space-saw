import test from 'node:test'
import assert from 'node:assert/strict'
import { whichFit } from '../web/js/labels.js'

const box = (left, top, width = 100, height = 20) => ({ left, top, width, height, right: left + width, bottom: top + height })

test('keeps the first name and hides one that would cover it', () => {
  assert.deepEqual(whichFit([box(0, 0), box(50, 10), box(0, 40)]), [true, false, true])
})
test('a hidden name does not push away the next one', () => {
  assert.deepEqual(whichFit([box(0, 0), box(90, 0), box(150, 0)]), [true, false, true])
})
test('keeps clear of the buttons', () => assert.deepEqual(whichFit([box(0, 0), box(300, 0)], [box(320, 5)]), [true, false]))
test('names with nothing in them never count', () => assert.deepEqual(whichFit([box(0, 0, 0), box(0, 0)]), [false, true]))
