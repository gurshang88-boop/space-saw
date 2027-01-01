import assert from 'node:assert/strict'
import test from 'node:test'
import { cardOnly, roomTaken } from '../web/js/room.js'
import { numbers } from '../web/js/meter.js'
import { fakePage } from './help/page.mjs'

const PAGE = { heights: { '.top': 60, '.dock': 500, '.names': 70 }, widths: { '.dock': 400 }, edge: 20 }
const LANDFILL = { reported: { kg: 150 }, seen: { kg: 1500 } }

test('on a laptop the words are a card on the left, and the map keeps the rest', (t) => {
  fakePage(t, PAGE)
  assert.deepEqual(roomTaken(), { top: 60, left: 440, right: 0, bottom: 90 })
  assert.deepEqual(cardOnly(), { top: 0, left: 440, right: 0, bottom: 0 })
})
test('on a phone the words sit under the map', (t) => {
  fakePage(t, { ...PAGE, width: 390, height: 844 })
  assert.deepEqual(roomTaken(), { top: 60, left: 0, right: 0, bottom: 500 })
  assert.deepEqual(cardOnly(), { top: 0, left: 0, right: 0, bottom: 0 })
})
test('saves some room for words that are not on the page yet', (t) => {
  fakePage(t, { width: 1000, height: 800 })
  assert.equal(roomTaken().left, 300)
  fakePage(t, { width: 400, height: 1000 })
  assert.equal(roomTaken().bottom, 340)
})
test('both amounts get a bar on the same scale, and a day over the average makes both shrink', (t) => {
  fakePage(t)
  const shown = numbers(LANDFILL)
  const widths = () => shown.element.all('i').map((bar) => bar.style.width)
  shown.show(null)
  assert.deepEqual(widths(), ['10.00%', '0.00%'])
  shown.show(1500)
  assert.deepEqual(widths(), ['10.00%', '100.00%'])
  shown.show(3000)
  assert.deepEqual(widths(), ['5.00%', '100.00%'])
})
