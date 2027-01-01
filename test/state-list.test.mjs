import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { surelyOver } from '../finder/priority.mjs'
import { rankIn, stateList, statesOf } from '../web/js/state-list.js'
import { fakePage } from './help/page.mjs'
import { sampleLandfill, underReport } from './help/sample.mjs'

const TODAY = 'December 25, 2026'
const { dumps, summary } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))
const enough = (over = {}) => sampleLandfill({ daysSeen: 5, ...over })

test('ranks by extra gas and people, and puts the ones that need more days last', () => {
  const list = [enough({ id: 1, near: { people: 10, schools: 0 } }), enough({ id: 2 }), sampleLandfill({ id: 3, daysSeen: 2, near: { people: 99999, schools: 0 } }), underReport({ id: 4 }), enough({ id: 5, state: 'TX' })]
  assert.deepEqual(rankIn(list, 'OR').map((l) => l.id), [2, 1, 3])
  assert.deepEqual(rankIn(list, 'UT'), [])
})
test('agrees with the list for the whole country', () => {
  const [top] = summary.inspect
  const state = dumps.find((l) => l.id === top.id).state
  assert.equal(rankIn(dumps, state)[0].id, top.id)
  assert.ok(rankIn(dumps, state).every((l) => surelyOver(l) > 0))
})
test('every state on the map can print its list, with no holes in it', (t) => {
  fakePage(t)
  const states = statesOf(dumps)
  assert.ok(states.length > 40)
  states.forEach(({ code, name }) => {
    const text = stateList({ state: code, landfills: dumps, office: null, today: TODAY }).textContent
    assert.ok(text.includes(name), code)
    assert.doesNotMatch(text, /undefined|null|NaN|\b1 landfills|\bdump/, code)
  })
})
test('names the office, and says a gap is not proof', (t) => {
  fakePage(t)
  const text = stateList({ state: 'OR', landfills: [enough()], office: { office: 'Oregon Department of Environmental Quality' }, today: TODAY }).textContent
  assert.match(text, /For the Oregon Department of Environmental Quality.*1 landfill in Oregon has a public measurement.*not proof/s)
})
