import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createBar } from '../web/js/demo/bar.js'
import { PARTS, makeMoments } from '../web/js/demo/moments.js'
import { createBars } from '../web/js/demo/pieces/bars.js'
import { createDuel } from '../web/js/demo/pieces/duel.js'
import { createList } from '../web/js/demo/pieces/list.js'
import { gridFor, pickKids } from '../web/js/demo/pieces/people.js'
import { STOPPED, createRun } from '../web/js/demo/run.js'
import { createStage } from '../web/js/demo/stage.js'
import { NEXT_STEPS } from '../web/js/demo/story/end.js'
import { createWords } from '../web/js/demo/words.js'
import { costOf } from '../web/js/later-math.js'
import { demoRoom, roomTaken } from '../web/js/room.js'
import { fakePage, lend } from './help/page.mjs'
import { fastFrames } from './help/world.mjs'

const load = (name) => JSON.parse(readFileSync(new URL(`../web/data/${name}.json`, import.meta.url), 'utf8'))
const [{ dumps, summary }, health, next, leaks, trash, past] = ['world', 'health', 'next', 'leaks', 'trash-test', 'past'].map(load)
const DATA = { summary, landfills: dumps, health, next, leaks, trash }
const SCHOOL = { name: 'Hill School', lat: 34.1, lon: -84, miles: 1 }

/** Plays every moment against a stand-in for the app that is always ready, and writes down what the audience sees. */
async function playAll(t, data = DATA) {
  fakePage(t)
  lend(t, 'requestAnimationFrame', () => 0)
  const seen = []
  let [at, extra, covered] = [null, null, null]
  const later = (at) => ({ year: Math.round(at), ...costOf(1794, at) })
  let year = 2049.6
  const extras = {
    leak: { name: 'leak', found: () => leaks.spots[at] }, trash: { name: 'trash', found: () => ({ found: { spot: [0, 0] }, date: '2024-06-24' }) },
    year: { name: 'year', month: () => 'March', found: () => ({ first: { school: SCHOOL, total: 58 }, days: 217 }) }, amount: { name: 'amount', found: () => ({ times: 5.5 }) },
    later: { name: 'later', first: 2027, last: 2050, now: () => later(year), jump: (to) => { year = to } }, ride: { name: 'ride', ride: { minutes: 4, place: SCHOOL }, hasArrived: () => true },
  }
  const show = Object.fromEntries(Object.entries(extras).map(([name, one]) => [name, () => { extra = one }]))
  const screen = { months: past.months, jump() {}, show, near: async () => ({ schools: [SCHOOL] }) }
  const note = (what) => seen.push(what)
  const words = createWords({ isStill: true })
  const actions = {
    isStill: true, app: () => ({ showPast() {}, world: { camera: { face() {} } } }), screen: () => screen, near: screen.near, extra: () => extra,
    goTo: async (id) => { at = id }, home: async () => {}, wait: async () => {}, find: () => ({}), closePanel() {}, press: async () => {}, openTab: async () => {},
    poke: async (says) => { extra = says.startsWith('Ride') ? extras.ride : extra },
    until: async (get) => { const got = get(); assert.ok(got, `nothing to wait for: ${get}`); return got },
    follow: async (step) => { assert.ok(step(), 'never ends') },
    pour: async (_, onChange) => [0, 0.5, 1].forEach(onChange),
    say(what) { words.say(what); note(words.element.children.at(-1).textContent) },
    setFigure: (text) => { words.setFigure(text); note(String(text)) },
    cover: (piece) => { covered = piece }, look: (how) => assert.match(how, /^(full|window)$/),
    title: async (name, work) => { note(name); await work?.() },
  }
  const moments = makeMoments(data)
  for (const { play } of moments) {
    await play(actions)
    note(`${covered?.textContent ?? ''} ${words.element.children.at(-1)?.textContent ?? ''}`)
  }
  return { moments, seen, text: seen.join('\n') }
}

test('every part of the demo has something to show, in order', async (t) => {
  const { moments } = await playAll(t)
  const parts = moments.map(({ part }) => part)
  assert.deepEqual([...new Set(parts)], [...PARTS.keys()])
  assert.deepEqual(parts, [...parts].sort((a, b) => a - b))
})
test('the demo says only finished sentences, with real numbers from the data', async (t) => {
  const { text } = await playAll(t)
  assert.doesNotMatch(text, /undefined|NaN|null|\[object|Infinity/)
  ;['151', '1,945', '18.6 million', '4.2 million', '62%', '11%', '68%', '19 of 21', '1,125', '61'].forEach((number) => assert.ok(text.includes(number), `${number} is missing`))
})
test('everything judges score has its own part, and so do the next steps', async (t) => {
  const { text } = await playAll(t)
  ;['Health impact', 'Evidence', 'Originality', 'It works', "What's next"].forEach((name) => assert.ok(PARTS.includes(name)))
  assert.match(text, /If we had more time/)
  NEXT_STEPS.forEach(({ name }) => assert.ok(text.includes(name), name))
})
test('jumping to the next steps goes back to the Earth first, so nothing from a landfill is left standing', async (t) => {
  fakePage(t)
  const did = []
  const nextSteps = makeMoments(DATA).find(({ part }) => PARTS[part] === "What's next")
  await nextSteps.play({ title: (_, work) => work(), home: async () => did.push('home'), look() {}, cover() {}, say() {}, wait: async () => {}, app: () => ({ world: { camera: { face: () => did.push('face') } } }) })
  assert.deepEqual(did, ['home', 'face'])
})
test('there is always something to read before a flight, even after skipping ahead', async (t) => {
  fakePage(t)
  for (const [at, { play }] of makeMoments(DATA).entries()) {
    let isUp = false
    const NEVER = new Promise(() => {})
    const flight = () => { assert.ok(isUp, `moment ${at} flies with an empty screen`); return NEVER }
    play({ isStill: true, look() {}, find: () => null, openTab: () => NEVER, app: () => ({ showPast() {} }), home: flight, goTo: flight, until: () => NEVER, wait: () => NEVER, press: () => NEVER,
      say: () => { isUp = true }, cover: (piece) => { isUp = isUp || Boolean(piece) }, title: () => { isUp = true; return NEVER } })
    await Promise.resolve()
    assert.ok(isUp, `moment ${at} starts empty`)
  }
})
test('the total for 2050 is the whole way to 2050, the same as the app says', async (t) => {
  const { text } = await playAll(t)
  assert.match(text, /361,000tons by 2050/)
})
test('the demo keeps its promises about being careful', async (t) => {
  const { text } = await playAll(t)
  ;[/A link, not proof/, /This is an estimate/, /not how much gas was in it/, /an area, not the exact crack/, /The AI can be wrong/, /Both picks are allowed/, /The company is appealing/, /if the leak stays the same/].forEach((care) => assert.match(text, care))
  assert.doesNotMatch(text, /\blied\b|broke the law|cheated|first ever|only ones|\bdump/i)
})
test('the demo still plays without the list of guesses', async (t) => {
  const { text } = await playAll(t, { ...DATA, next: null })
  assert.doesNotMatch(text, /undefined|first 50 picks/)
})

test('words: a new line replaces the old one, and only the huge number can be changed', (t) => {
  fakePage(t)
  const words = createWords({ isStill: true })
  words.say({ lines: [{ text: 'old' }] })
  words.say({ lines: [{ text: { to: 1234, format: (n) => `${n}!` }, size: 'huge', look: 'gas' }, null, { text: 'small', size: 'small' }], proof: [['EPA', 'https://www.epa.gov/']] })
  const now = words.element.children.at(-1)
  assert.match(now.textContent, /^1234!small/)
  words.setFigure('9')
  assert.match(now.textContent, /^9small/)
  assert.equal(now.all('a')[0].getAttribute('href'), 'https://www.epa.gov/')
  assert.ok(words.element.children[0].classList.contains('out'))
})
test('the stage hides the app\'s own words only when the 3D world fills the screen', (t) => {
  const page = fakePage(t)
  let fits = 0
  const app = { body: page.createElement('body') }
  app.body.parentElement = page.createElement('html')
  const stage = createStage({ isStill: true, frame: { contentDocument: app, contentWindow: { spaceSaw: { world: { camera: { fit: () => { fits += 1 } } } } } } })
  stage.look('full', { left: 0.4 })
  assert.equal(app.body.dataset.bare, '0.4 0')
  stage.look('window')
  assert.equal('bare' in app.body.dataset, false)
  assert.equal(app.body.parentElement.style.fontSize, '116%')
  assert.equal(fits, 2)
  stage.cover(page.createElement('div'))
  assert.ok(page.body.hasAttribute('data-covered'))
  const title = stage.title('Health impact')
  assert.equal(stage.elements[2].textContent, 'Healthimpact')
  assert.equal(title.open(), 0)
  stage.clear()
  assert.ok(!page.body.hasAttribute('data-covered') && !stage.elements[2].children.length)
})
test('inside the demo, the camera keeps the space the big words need', (t) => {
  const page = fakePage(t, { width: 1000, height: 500 })
  assert.equal(demoRoom(), null)
  page.body.dataset.bare = '0.4 0.2'
  assert.deepEqual(roomTaken(), { top: 45, left: 400, right: 0, bottom: 100 })
})
test('the bar marks where we are and jumps to any part', (t) => {
  fakePage(t)
  const went = []
  const bar = createBar({ parts: ['One', 'Two', 'Three'], onPart: (at) => went.push(at), onPlay: () => went.push('play'), onLive: () => went.push('live') })
  // The stand-in page has no selectors, so give each button the one it needs.
  const names = bar.element.all('nav')[0].all('button')
  names.forEach((button) => { button.querySelector = () => button.children[0] })
  bar.mark(1, 0.5)
  assert.deepEqual(names.map((button) => button.children[0].style.scale), ['1 1', '0.5 1', '0 1'])
  assert.equal(names[1].getAttribute('aria-current'), 'step')
  names[2].fire('click')
  bar.element.button('Pause').fire('click')
  bar.element.button('Try it live').fire('click')
  assert.deepEqual(went, [2, 'play', 'live'])
  bar.setPlaying(false)
  assert.ok(bar.element.button('Play'))
})

test('the crowd has the right number of kids, and fills the screen', () => {
  const kids = pickKids(1861, 422)
  assert.equal(kids.size, 422)
  assert.deepEqual(pickKids(1861, 422), kids, 'the same every time')
  const { columns, rows, wide, tall } = gridFor(1861, 1440, 844)
  assert.ok(columns * rows >= 1861 && columns * (rows - 1) < 1861)
  assert.ok(Math.abs(columns * wide - 1440) < 1e-6 && Math.abs(rows * tall - 844) < 1e-6)
})
test('bars and the duel are to scale', (t) => {
  fakePage(t)
  const bars = createBars({ most: 200, isStill: true, groups: [{ rows: [{ label: 'a', value: 50, look: 'white', format: String }, { label: 'b', value: 200, look: 'gas', format: String }] }] })
  bars.start()
  assert.deepEqual(bars.element.all('i').map((bar) => bar.style['--share']), ['0.25', '1'])
  assert.match(bars.element.textContent, /a50b200/)
  const duel = createDuel({ reported: 100, measured: 400 })
  assert.match(duel.element.textContent, /\?/)
  duel.set(0.5)
  assert.match(duel.element.textContent, /They said100Space saw250/)
  assert.deepEqual(duel.element.all('i').map((bar) => bar.style['--share']), ['0.25', '0.625'])
})
test('a list takes longer the more lines it has', (t) => {
  fakePage(t)
  const rows = [{ name: 'One', more: 'first' }, { name: 'Two', more: 'second' }]
  assert.ok(createList({ title: 'List', rows }).lasts > createList({ title: 'List', rows: rows.slice(1) }).lasts)
  assert.match(createList({ title: 'List', rows, isChecked: true }).element.textContent, /ListOnefirstTwosecond/)
})
test('a stopped run gives up on everything it was waiting for', async (t) => {
  lend(t, 'requestAnimationFrame', fastFrames())
  const run = createRun()
  let frames = 0
  await run.follow(() => (frames += 1) >= 3)
  assert.equal(frames, 3)
  const waiting = run.follow(() => false)
  run.stop()
  await assert.rejects(waiting, (error) => error === STOPPED)
})
