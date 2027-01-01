import assert from 'node:assert/strict'
import test from 'node:test'
import { landfillView } from '../web/js/landfill.js'
import { packSure, ACROSS } from '../web/js/trash-math.js'
import { acresLine, gapLine } from '../web/js/trash-view.js'
import { LETTERS } from '../web/js/year-math.js'
import { fakePage, lend } from './help/page.mjs'
import { sampleLandfill, sampleNear } from './help/sample.mjs'
import { fakeWorld, fastFrames } from './help/world.mjs'

const HOURS_A_YEAR = 8760
const HILL = { name: 'Hill School', lat: 44.73, lon: -123.23, miles: 2.1 }
const CREEK = { name: 'Creek School', lat: 44.69, lon: -123.23, miles: 0.7 }
const NEAR = sampleNear({ schools: [CREEK, HILL] })
const START = [-123.23, 44.7, 400]
const SPOT = { lon: -123.23, lat: 44.7, metres: 200, days: 3, of: 4, starts: [{ date: '2024-03-05', spots: [START] }, { date: '2024-06-10', spots: [START, [-123.2, 44.7, 900]] }] }
const LEAKS = { spots: { 7: SPOT }, test: { landfills: 81, days: 510, metres: 200, hits: 315, epaHits: 54 } }
const BOX = { west: -123.24, east: -123.22, south: 44.69, north: 44.71 }
const PILE = [1770, 1771, 1830, 1831]
const photo = (sure) => ({ box: BOX, date: '2024-06-24', isTest: false, sure: packSure(Float32Array.from({ length: ACROSS ** 2 }, (_, at) => (PILE.includes(at) ? sure : 0.1))) })
/** Wind from the south every hour of the year, so the school to the north is always downwind. */
const YEAR = { from: LETTERS[32].repeat(HOURS_A_YEAR), mph: LETTERS[8].repeat(HOURS_A_YEAR) }
const settle = () => new Promise((done) => setTimeout(done, 12))

function open(t, { landfill = sampleLandfill(), trash = photo(0.95), leaks = LEAKS, year = YEAR, near = NEAR, isStill = true } = {}) {
  const page = fakePage(t)
  Object.assign(globalThis.window, { dispatchEvent() {} })
  lend(t, 'requestAnimationFrame', fastFrames())
  const answers = [[/data\/near/, near], [/data\/leaks/, leaks], [/data\/trash-test/, { hits: 32, landfills: 47, luck: 0.01 }], [/data\/trash\//, trash], [/data\/year/, year], [/api\/gas/, []], [/data\/offices/, {}]]
  lend(t, 'fetch', async (address) => {
    const found = answers.find(([pattern]) => pattern.test(address))
    return { ok: Boolean(found?.[1]), json: async () => found[1] }
  })
  const [world, problems] = [fakeWorld(), []]
  const view = landfillView({ landfill, summary: {}, town: null, world, isStill, onProblem: (message) => problems.push(message), onList() {} })
  page.body.append(view.element)
  t.after(() => view.leave())
  const press = async (words) => {
    const button = view.element.all('button').find((one) => one.textContent.startsWith(words))
    assert.ok(button, `no button says "${words}"`)
    button.fire('click')
    await settle()
  }
  return { view, world, problems, press, says: () => view.element.all('h2')[0].textContent, all: () => view.element.textContent }
}

test('the pin says how many days started there, and that it is an area', async (t) => {
  const { view, world, says, all } = open(t)
  await view.show.leak()
  assert.equal(says(), 'Check here first')
  assert.match(all(), /3 of 4 days/)
  assert.match(all(), /not the exact crack/)
  assert.match(all(), /62%.*11%/)
  assert.equal(view.extra().found().days, 3)
  const [[, posts]] = world.calls('shapes.show')
  assert.deepEqual(posts.map(({ color }) => color), ['orange', 'orange', 'gray', 'white'])
})
test('a landfill with no steady spot does not get a pin', async (t) => {
  const { view, all } = open(t, { landfill: sampleLandfill({ id: 8 }) })
  await view.go(0)
  await settle()
  assert.equal(await view.show.leak(), null)
  assert.doesNotMatch(all(), /Find the leak/)
})
test('leaving a screen halfway cleans up everything it drew', async (t) => {
  const { view, world, press } = open(t, { isStill: false })
  await view.show.leak()
  await press('Back')
  assert.ok(world.calls('shapes.clear').length && world.calls('paint.hide').length)
  assert.equal(view.extra(), null)
})

test('the AI outlines open trash, and always says it can be wrong and how old the photo is', async (t) => {
  const { view, world, says, all } = open(t)
  await view.show.trash()
  await settle()
  assert.equal(says(), 'The AI found open trash')
  assert.match(all(), /It can be wrong/)
  assert.match(all(), /June 2024/)
  assert.match(all(), /68%/)
  assert.equal(world.calls('paint.show')[0][0].picked.size, PILE.length)
  assert.equal(view.extra().found().date, '2024-06-24')
})
test('when the AI is not sure it says so, and outlines nothing', async (t) => {
  const { view, world, says } = open(t, { trash: photo(0.4) })
  await view.show.trash()
  await settle()
  assert.equal(says(), 'The AI cannot tell here')
  assert.equal(world.calls('paint.show')[0][0].picked.size, 0)
})
test('sizes and distances read like normal words', () => {
  assert.equal(acresLine(1000), 'Less than an acre')
  assert.equal(acresLine(4047), 'About 1 acre')
  assert.equal(acresLine(16_200), 'About 4 acres')
  const middle = { lat: 44.7, lon: -123.23 }
  assert.match(gapLine(middle, { spot: [0, 0] }, SPOT), /right here/)
  assert.match(gapLine(middle, { spot: [0, 300] }, SPOT), /about 1,000 feet/)
  assert.equal(gapLine(middle, null, SPOT), '')
})

test('the year counts school days, puts the most first, and says it is not an amount', async (t) => {
  const { view, says, all } = open(t)
  await view.show.year()
  await settle()
  const { first, days } = view.extra().found()
  assert.equal(first.school.name, 'Hill School')
  assert.equal(first.total, days, 'the wind blew there every single day')
  assert.match(says(), /school days at Hill School/)
  assert.match(all(), /not how much gas/)
  assert.match(all(), /Creek School0 days/)
})
test('a year with no school close by still works', async (t) => {
  const { view, all } = open(t, { near: sampleNear({ schools: [] }) })
  await view.show.year()
  await settle()
  assert.match(all(), /no school within 3 miles/)
})
test('the amount at a school is called an estimate, and other schools are one press away', async (t) => {
  const { view, says, all, press } = open(t)
  await view.show.amount(HILL)
  await settle()
  assert.match(says(), /^About .*× normal air/)
  assert.match(all(), /estimate.*off by double or half/)
  assert.match(all(), /not dangerous to breathe/)
  await press('Creek School')
  assert.equal(view.extra().found().school.name, 'Creek School')
  assert.equal(view.extra().found().days, 0)
})
test('a year that will not load says so instead of breaking', async (t) => {
  const { view, says, problems } = open(t, { year: null })
  await view.show.year()
  await settle()
  assert.equal(says(), 'That did not load')
  assert.equal(problems.length, 1)
})

test('fixing it now costs nothing, and waiting grows the ball', async (t) => {
  const { view, world, all, press } = open(t)
  await view.show.later()
  await settle()
  const later = view.extra()
  assert.equal(later.now().year, later.last)
  assert.match(all(), /If the leak stays the same/)
  assert.match(all(), /whole world/)
  await press('Fix it now')
  assert.equal(later.now().tons, 0)
  assert.deepEqual(world.calls('shapes.grow').at(-1), [[0]])
  await press('In 10 years')
  assert.equal(later.now().years, 10)
})
test('a landfill at or under its report has nothing extra to wait for', async (t) => {
  const { view, all } = open(t, { landfill: sampleLandfill({ seen: { kg: 50, low: 20, high: 80 }, times: 0.5, list: null }) })
  await view.go(3)
  await settle()
  assert.doesNotMatch(all(), /Fix it now or later/)
})
