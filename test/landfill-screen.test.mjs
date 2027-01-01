import assert from 'node:assert/strict'
import test from 'node:test'
import { landfillView } from '../web/js/landfill.js'
import { fakePage, lend } from './help/page.mjs'
import { sampleLandfill, sampleNear } from './help/sample.mjs'
import { fakeWorld, fastFrames } from './help/world.mjs'

const FROM_SOUTH = 180
const HOURS = Array.from({ length: 6 }, (_, i) => ({ at: `2026-12-25T1${i}:00`, from: FROM_SOUTH, mph: 12 }))
const HILL = { name: 'Hill School', lat: 44.73, lon: -123.23, miles: 2.1 }
const CREEK = { name: 'Creek School', lat: 44.69, lon: -123.23, miles: 0.7 }
const NEAR = sampleNear({ schools: [CREEK, HILL], blocks: [[-123.23, 44.72, 900]] })
const HEALTH = { landfills: { 7: { kids: 312, asthma: 95 } } }
const settle = () => new Promise((done) => setTimeout(done, 5))

/** Answers what the app asks its server for. */
function server(t, { near = NEAR, isWindOut = false } = {}) {
  const answers = [[/data\/near/, near], [/api\/wind/, { hours: HOURS, isOld: false }], [/data\/health/, HEALTH], [/api\/gas/, []], [/data\/offices/, {}]]
  lend(t, 'fetch', async (address) => {
    const found = answers.find(([pattern]) => pattern.test(address))
    const isOk = Boolean(found) && !(isWindOut && address.includes('wind'))
    return { ok: isOk, json: async () => found[1] }
  })
}
function open(t, { landfill = sampleLandfill({ pipes: { wells: 40, share: 0.8 } }), isStill = false, ...rest } = {}) {
  const page = fakePage(t)
  const told = []
  Object.assign(globalThis.window, { dispatchEvent: (event) => told.push(event.detail) })
  lend(t, 'requestAnimationFrame', fastFrames())
  lend(t, 'cancelAnimationFrame', () => {})
  server(t, rest)
  const world = fakeWorld()
  const problems = []
  const view = landfillView({ landfill, summary: {}, town: null, world, isStill, onProblem: (message) => problems.push(message), onList: () => told.push('list') })
  page.body.append(view.element)
  t.after(() => view.leave())
  const press = async (words) => {
    const button = view.element.button(words)
    assert.ok(button, `no button says "${words}"`)
    button.fire('click')
    await settle()
  }
  return { view, world, told, problems, press, says: () => view.element.all('h2')[0].textContent, at: () => view.element.dataset.tab }
}

test('there are four big buttons, and the lit one is the open one', async (t) => {
  const { view, press, at } = open(t)
  await view.go(0)
  const lit = () => view.element.all('nav')[0].all('button').filter((button) => button.getAttribute('aria-pressed') !== null).filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.textContent)
  for (const [words, id] of [['Who it reaches', 'wind'], ['Why it matters', 'why'], ['Fix it', 'fix'], ['See it', 'gas']]) {
    await press(words)
    assert.deepEqual([at(), lit()], [id, [words]])
  }
})
test('"Cut it open" slices the ground, starts at the trash, and Back goes back', async (t) => {
  const { view, world, told, press, says, at } = open(t)
  await view.go(0)
  await press('Cut it open')
  assert.deepEqual([at(), says()], ['inside', 'Trash gets buried here'])
  assert.equal(world.calls('cut.start').length, 1)
  assert.ok(told.includes('cut'))
  await press('Leaks')
  assert.equal(says(), 'The rest leaks into the air')
  assert.equal(world.calls('cut.set').at(-1)[0].leak, 1)
  await press('Back')
  assert.equal(at(), 'gas')
  assert.ok(world.calls('cut.stop').length >= 1)
})
test('"Ride the wind" flies the puff to the school that is downwind, and lands there', async (t) => {
  const { view, world, told, press, says, at } = open(t)
  await view.go(1)
  await press('Ride the wind')
  await new Promise((done) => setTimeout(done, 1100))
  assert.equal(at(), 'school')
  assert.match(says(), /^The air reaches Hill School in \d+ minutes$/)
  assert.ok(world.calls('puff.moveTo').length > 0 && world.calls('camera.look').length > 0)
  assert.deepEqual(world.calls('camera.toSchool').at(-1)[0], HILL)
  assert.ok(told.includes('ride') && told.includes('school'))
})
test('leaving in the middle of a ride stops the puff and never jumps to the school', async (t) => {
  const { view, world, press, at } = open(t)
  await view.go(1)
  await press('Ride the wind')
  await press('Why it matters')
  await new Promise((done) => setTimeout(done, 1100))
  assert.equal(at(), 'why')
  assert.ok(world.calls('puff.stop').length > 0)
  assert.equal(world.calls('camera.toSchool').length, 0)
})
test('people who turned motion off get the answer without the flight', async (t) => {
  const { view, world, press, says } = open(t, { isStill: true })
  await view.go(1)
  await press('Ride the wind')
  assert.match(says(), /^The air reaches Hill School/)
  assert.equal(world.calls('puff.start').length, 0)
})
test('with no school around, the ride goes to homes, and there is no school button', async (t) => {
  const { view, press, says } = open(t, { near: sampleNear({ schools: [], blocks: [[-123.23, 44.72, 900]] }), isStill: true })
  await view.go(1)
  assert.equal(view.element.button('School view'), null)
  await press('Ride the wind')
  assert.match(says(), /^The air reaches the closest homes/)
})
test('with nobody around there is no ride to offer', async (t) => {
  const { view } = open(t, { near: sampleNear({ people: 0, schools: [], blocks: [] }) })
  await view.go(1)
  assert.equal(view.element.button('Ride the wind'), null)
})
test('"School view" stands at a school, and another school is one press away', async (t) => {
  const { view, world, press, says } = open(t)
  await view.go(1)
  await press('School view')
  assert.equal(says(), 'Creek School')
  await press('Hill School2.1 mi')
  assert.equal(says(), 'Hill School')
  assert.deepEqual(world.calls('camera.toSchool').at(-1)[0], HILL)
})
test('"Why it matters" says what methane is, with three numbers and who is close', async (t) => {
  const { view, says } = open(t)
  await view.go(2)
  assert.equal(says(), 'Rotting trash makes methane')
  assert.equal(view.element.all('b').length, 3)
  assert.match(view.element.textContent, /1,200 people live within 3 miles, about 310 of them kids/)
})
test('past inspections open from "Fix it" and go back to it', async (t) => {
  const { view, press, says, at } = open(t)
  await view.go(3)
  await press('Past inspections')
  assert.deepEqual([at(), says()], ['checks', 'We found no inspection record'])
  await press('Back')
  assert.equal(at(), 'fix')
})
test('when the wind cannot load it says so, and the other buttons still work', async (t) => {
  const { view, problems, press, says } = open(t, { isWindOut: true })
  await view.go(1)
  assert.equal(says(), 'That did not load')
  assert.equal(problems.length, 1)
  await press('Why it matters')
  assert.equal(says(), 'Rotting trash makes methane')
})
test('a landfill at or under its report has nothing to fix, and points to the list', async (t) => {
  const { view, told, press, says } = open(t, { landfill: sampleLandfill({ seen: { kg: 50, low: 20, high: 80 }, times: 0.5, list: null }) })
  await view.go(3)
  assert.equal(says(), 'No extra gas to fix here')
  await press('See where to inspect first')
  assert.ok(told.includes('list'))
})
