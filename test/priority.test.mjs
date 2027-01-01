import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectFirst, surelyOver } from '../finder/priority.mjs'

const site = (id, { low = 300, told = 100, people = 10, days = 4 } = {}) => ({ id, seen: { low, kg: 9999 }, reported: { kg: told }, near: { people }, daysSeen: days })

test('counts only the gas we are sure about, and never less than none', () => {
  assert.equal(surelyOver(site(1, { low: 300, told: 100 })), 200)
  assert.equal(surelyOver(site(1, { low: 40, told: 100 })), 0)
})
test('more people nearby can matter more than more gas', () => {
  const moreGas = site(1, { low: 300, people: 10 })
  const morePeople = site(2, { low: 150, people: 100 })
  assert.deepEqual(inspectFirst([moreGas, morePeople]), [
    { id: 2, over: 50, people: 100, score: 5000 },
    { id: 1, over: 200, people: 10, score: 2000 },
  ])
})
test('leaves out landfills measured on too few days', () => {
  assert.deepEqual(inspectFirst([site(1, { days: 3 }), site(2, { days: 1 })]), [])
})
test('leaves out landfills that may be at or under their report', () => {
  assert.deepEqual(inspectFirst([site(1, { low: 100 }), site(2, { low: 20 })]), [])
})
test('leaves out landfills where nobody has counted the people yet', () => {
  assert.deepEqual(inspectFirst([{ ...site(1), near: null }]), [])
})
test('gives the top ten unless asked for fewer, and copes with an empty list', () => {
  const twelve = Array.from({ length: 12 }, (_, i) => site(i, { people: i + 1 }))
  assert.equal(inspectFirst(twelve).length, 10)
  assert.deepEqual(inspectFirst(twelve, 2).map((l) => l.id), [11, 10])
  assert.deepEqual(inspectFirst([]), [])
})
test('leaves the list it was given in the same order', () => {
  const list = Object.freeze([site(1, { people: 1 }), site(2, { people: 5 })])
  inspectFirst(list)
  assert.deepEqual(list.map((l) => l.id), [1, 2])
})
