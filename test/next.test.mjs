import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { leadsFrom, nextView } from '../web/js/next.js'
import { fakePage } from './help/page.mjs'

const read = (name) => JSON.parse(readFileSync(new URL(`../web/data/${name}.json`, import.meta.url), 'utf8'))
const [next, others, { summary }] = ['next', 'others', 'world'].map(read)

function made(t, parts = {}) {
  fakePage(t)
  const [visited, lists] = [[], []]
  const view = nextView({ next, others, second: summary.secondSatellite, onVisit: (l) => visited.push(l), onPoint() {}, onList: (l) => lists.push(l), ...parts })
  return { ...view, visited, lists }
}

test('leads are only landfills where the satellite sees more than the report, biggest difference first', () => {
  const at = (id, reported, kg) => ({ id, reported, ...(kg ? { alsoSeen: { kg, give: 100 } } : {}) })
  assert.deepEqual(leadsFrom([at(1, 500, 400), at(2, 100, 900), at(3, 100), at(4, 100, 2000), at(5, 750, 900)]).map((l) => l.id), [4, 2])
})
test('starts on our guesses, and one button shows what the satellite sees', (t) => {
  const { element, lists, visited } = made(t)
  assert.match(element.textContent, /Our guesses.*predicted kilograms/s)
  element.button('A second satellite').fire('click')
  assert.match(element.textContent, /estimated kilograms.*spots with no landfill.*closer look/s)
  assert.doesNotMatch(element.textContent, /predicted kilograms|undefined|NaN/)
  assert.deepEqual(lists.at(-1), leadsFrom(others))
  element.all('ol')[0].all('button')[0].fire('click')
  assert.equal(visited[0].id, leadsFrom(others)[0].id)
})
test('without the satellite there is only one list, and no empty button', (t) => {
  const { element } = made(t, { others: [], second: null })
  assert.equal(element.button('A second satellite'), null)
  assert.match(element.textContent, /Check these first/)
})
