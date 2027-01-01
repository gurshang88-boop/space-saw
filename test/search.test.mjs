import test from 'node:test'
import assert from 'node:assert/strict'
import { searchBox } from '../web/js/search.js'
import { fakeClock } from './help/clock.mjs'
import { fakeNet, json, later, refused } from './help/net.mjs'
import { fakePage } from './help/page.mjs'

const TOWNS = [{ name: 'Portland', state: 'OR' }, { name: 'Port Arthur', state: 'TX' }, { name: '97201', state: '' }]

/** A search box, a pretend server, and everything that was picked or went wrong. */
function setUp(t, answer = () => json(TOWNS)) {
  const page = fakePage(t)
  const clock = fakeClock(t)
  const asked = fakeNet(t, answer)
  const [picked, problems] = [[], []]
  const { element, input } = searchBox({ onPick: (place) => picked.push(place), onProblem: (words) => problems.push(words) })
  page.body.append(element)
  const [list] = element.all('ul')
  const key = (name) => input.fire('keydown', { key: name })
  return {
    clock, asked, picked, problems, input, list, key,
    type(text) {
      input.value = text
      input.fire('input')
    },
    offered: () => (list.hidden ? [] : list.children.map((li) => li.textContent)),
    chosen: () => list.children.findIndex((li) => li.getAttribute('aria-selected') === 'true'),
  }
}

test('typing offers places, with the state when there is one', async (t) => {
  const { type, clock, offered, input, asked } = setUp(t)
  type('port')
  await clock.pass(200)
  assert.deepEqual(offered(), ['Portland, OR', 'Port Arthur, TX', '97201'])
  assert.equal(input.getAttribute('aria-expanded'), 'true')
  assert.match(asked[0], /q=port$/)
})
test('fast typing asks once, for the last thing typed', async (t) => {
  const { type, clock, asked } = setUp(t)
  ;['p', 'po', 'st. p&'].forEach(type)
  await clock.pass(300)
  assert.equal(asked.length, 1)
  assert.equal(new URL(asked[0], 'http://localhost').searchParams.get('q'), 'st. p&')
})
test('an old answer that arrives late never replaces a newer one', async (t) => {
  const slow = later()
  const { type, clock, offered } = setUp(t, (address) => (address.endsWith('q=po') ? slow.answer : json([TOWNS[1]])))
  type('po')
  await clock.pass(200)
  type('port a')
  await clock.pass(200)
  slow.arrive(json(TOWNS))
  await clock.pass(200)
  assert.deepEqual(offered(), ['Port Arthur, TX'])
})
test('arrow keys go around the list, and enter picks', async (t) => {
  const { type, clock, key, chosen, picked, offered, input } = setUp(t)
  type('port')
  await clock.pass(200)
  const steps = ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp'].map((name) => {
    key(name)
    return chosen()
  })
  await key('Enter')
  assert.deepEqual(steps, [1, 2, 0, 2, 1])
  assert.deepEqual(picked, [TOWNS[1]])
  assert.deepEqual([offered(), input.value], [[], ''])
})
test('arrow keys do nothing while the list is empty', (t) => {
  const { key, chosen } = setUp(t)
  assert.equal(key('ArrowDown').isStopped, false)
  assert.equal(chosen(), -1)
})
test('pressing enter before the list shows up still finds the first place', async (t) => {
  const { type, clock, key, picked, asked } = setUp(t)
  type('portland')
  key('Enter')
  await clock.pass(300)
  assert.deepEqual([picked, asked.length], [[TOWNS[0]], 1])
})
test('says so in the list when there is no such city, and stays quiet about an empty box', async (t) => {
  const { type, clock, key, list, offered, picked, problems } = setUp(t, () => json([]))
  key('Enter')
  await clock.pass(200)
  assert.deepEqual(offered(), [])
  type(' Zzyzx ')
  key('Enter')
  await clock.pass(200)
  assert.match(offered()[0], /"Zzyzx"/)
  list.children[0].fire('pointerdown')
  assert.deepEqual([picked, problems], [[], []])
})
test('typing more and pressing enter right away never picks from the old list', async (t) => {
  const [corpus, corvallis] = [{ name: 'Corpus Christi', state: 'TX' }, { name: 'Corvallis', state: 'OR' }]
  const { type, clock, key, picked } = setUp(t, (address) => json(address.endsWith('q=cor') ? [corpus, corvallis] : [corvallis]))
  type('cor')
  await clock.pass(200)
  type('corvallis')
  key('Enter')
  await clock.pass(200)
  assert.deepEqual(picked, [corvallis])
})
test('says so when the search is not working', async (t) => {
  const { type, clock, problems } = setUp(t, () => refused(500))
  type('port')
  await clock.pass(200)
  assert.equal(problems.length, 1)
  assert.match(problems[0], /not working/)
})
test('clicking a place picks it, and clicking between them does not', async (t) => {
  const { type, clock, list, picked } = setUp(t)
  type('port')
  await clock.pass(200)
  list.fire('pointerdown')
  assert.deepEqual(picked, [])
  const press = list.children[0].fire('pointerdown')
  assert.equal(press.isStopped, true)
  assert.deepEqual(picked, [TOWNS[0]])
})
test('an answer that arrives after escape does not open the list again', async (t) => {
  const slow = later()
  const { type, clock, key, offered } = setUp(t, () => slow.answer)
  type('port')
  await clock.pass(200)
  key('Escape')
  slow.arrive(json(TOWNS))
  await clock.pass(200)
  assert.deepEqual(offered(), [])
})
test('escape or leaving the box puts the list away', async (t) => {
  const { type, clock, key, input, offered } = setUp(t)
  type('port')
  await clock.pass(200)
  assert.equal(key('Escape').isKept, true, 'the landfill behind the box should not hear this')
  assert.deepEqual(offered(), [])
  type('port')
  await clock.pass(200)
  input.blur()
  assert.deepEqual([offered(), input.getAttribute('aria-expanded')], [[], 'false'])
})
