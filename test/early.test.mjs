import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEarly, isCareful } from '../web/js/early.js'
import { firstPieces, flightPieces, tileAt } from '../web/js/pieces.js'

const PLACE = { lat: 34.13, lon: -84.04 }
const OTHER = { lat: 44.7, lon: -123.23 }
const pause = (ms = 0) => new Promise((done) => setTimeout(done, ms))

/** A stand-in for the internet that answers only when told to. */
function slowNet() {
  const asked = []
  let open = []
  return {
    asked,
    load: (address) => new Promise((done) => {
      asked.push(address)
      open = [...open, () => done({ arrayBuffer: async () => null })]
    }),
    async answerAll() {
      while (open.length) {
        const now = open
        open = []
        now.forEach((answer) => answer())
        await pause()
      }
    },
  }
}

test('what a flight needs starts with what is on screen when it lands', () => {
  const [first, all] = [firstPieces(PLACE), flightPieces(PLACE)]
  assert.deepEqual(all.slice(0, first.length), first)
  assert.equal(new Set(all).size, all.length)
  const at = tileAt(PLACE, 15)
  assert.ok(first.includes(`tiles/sharp/15/${at.x}/${at.y}`))
})

test('a head start stays small enough to not be rude', () => {
  assert.ok(firstPieces(PLACE).length < 140, String(firstPieces(PLACE).length))
  assert.ok(flightPieces(PLACE).length < 700, String(flightPieces(PLACE).length))
})

test('never asks for the same piece twice', async () => {
  const net = slowNet()
  const early = createEarly({ load: net.load })
  early.maybe(PLACE)
  early.surely(PLACE)
  early.maybe(PLACE)
  await net.answerAll()
  assert.equal(new Set(net.asked).size, net.asked.length)
  assert.equal(net.asked.length, flightPieces(PLACE).length)
})

test('only a few at a time, and a place someone picked goes to the front', async () => {
  const net = slowNet()
  const early = createEarly({ load: net.load, atOnce: 3 })
  early.maybe(PLACE)
  assert.equal(net.asked.length, 3)
  early.surely(OTHER)
  await net.answerAll()
  assert.deepEqual(net.asked.slice(3, 3 + firstPieces(OTHER).length), firstPieces(OTHER))
})

test('waits for the ground, but not forever', async () => {
  const net = slowNet()
  const early = createEarly({ load: net.load })
  early.surely(PLACE)
  await early.ready(PLACE, 5)
  let isReady = false
  const wait = early.ready(PLACE, 5000).then(() => { isReady = true })
  assert.equal(isReady, false)
  await net.answerAll()
  await wait
  assert.equal(isReady, true)
})

test('a piece that fails does not hold up the rest', async () => {
  const early = createEarly({ load: async () => { throw new Error('offline') } })
  early.surely(PLACE)
  await early.ready(PLACE, 5000)
})

test('does not load ahead on slow or paid internet', () => {
  assert.deepEqual([isCareful(undefined), isCareful({ effectiveType: '4g' }), isCareful({ effectiveType: '3g' }), isCareful({ saveData: true })], [false, false, true, true])
})
