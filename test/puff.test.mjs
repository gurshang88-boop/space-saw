import assert from 'node:assert/strict'
import test from 'node:test'
import { createPuff } from '../web/js/puff.js'
import { sampleLandfill } from './help/sample.mjs'

function fakeLayer() {
  const did = { shown: [], moves: [], clears: 0 }
  return { did, setShare: () => {}, show: (plumes) => did.shown.push(plumes), moveTo: (spot) => did.moves.push(spot), clear: () => { did.clears += 1 } }
}

test('a puff heading north has smoke that trails behind it, to the south', () => {
  const layer = fakeLayer()
  createPuff(layer, () => 100).start(sampleLandfill(), [0, 1])
  assert.equal(layer.did.shown[0][0].wind.from, 0)
})
test('it moves up and down with the hills, measured from where it started', () => {
  const layer = fakeLayer()
  const puff = createPuff(layer, () => 100)
  puff.start(sampleLandfill(), [1, 0])
  puff.moveTo([300, 40], 160)
  assert.deepEqual(layer.did.moves, [[300, 40, 60]])
  puff.stop()
  assert.equal(layer.did.clears, 1)
})
