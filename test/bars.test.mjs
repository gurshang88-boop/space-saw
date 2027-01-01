import test from 'node:test'
import assert from 'node:assert/strict'
import { barAt, barChart, playThrough } from '../web/js/bars.js'
import { fakeClock, settle } from './help/clock.mjs'
import { later } from './help/net.mjs'
import { fakePage } from './help/page.mjs'

const BOX = { left: 100, top: 0, width: 400, height: 50 }
const ITEMS = [0.1, 1, 0.5, 0].map((share, i) => ({ share, says: `day ${i}` }))

/** A chart of four bars, 100 pixels each, and a list of what was picked. */
function setUp(t, over = {}) {
  fakePage(t)
  const picked = []
  const chart = barChart({ items: ITEMS, start: 0, name: 'Pick a day', onPick: (at) => picked.push(at), ...over })
  chart.element.box = BOX
  const [slider] = chart.element.all('input')
  const bars = chart.element.all('span').filter((s) => s.classList.contains('bar'))
  return { chart, slider, bars, picked, lit: () => bars.map((b) => b.classList.contains('on')).indexOf(true) }
}

test('finds the bar under a finger', () => {
  assert.deepEqual([100, 199, 200, 499].map((x) => barAt(x, BOX, 4)), [0, 0, 1, 3])
})
test('a finger past either end stays on the last bar', () => {
  assert.deepEqual([-50, 99, 500, 9999].map((x) => barAt(x, BOX, 4)), [0, 0, 3, 3])
  assert.equal(barAt(300, BOX, 1), 0)
})

test('draws one bar for each thing, taller for more, with the first pick lit', (t) => {
  const { bars, chart, slider, lit } = setUp(t, { start: 2 })
  const heights = bars.map((b) => Number(/([\d.]+)%/.exec(b.all('i')[0].style.height)[1]))
  assert.deepEqual(heights, [10, 100, 50, 0])
  assert.deepEqual([lit(), chart.at(), chart.last, slider.value], [2, 2, 3, '2'])
})
test('tells a screen reader what each bar is', (t) => {
  const { chart, slider } = setUp(t)
  chart.set(3)
  assert.equal(slider.getAttribute('aria-label'), 'Pick a day')
  assert.equal(slider.getAttribute('aria-valuetext'), 'day 3')
})
test('shows a line, small arrows and labels only when asked', (t) => {
  const plain = setUp(t).chart.element
  const items = [{ share: 1, says: 'a', turn: 90, tick: 'Now' }, { share: 1, says: 'b', turn: 0 }, { share: 1, says: 'c', turn: null }]
  const { chart } = setUp(t, { items, lines: [{ share: 0.25, text: 'Reported 100' }] })
  assert.equal(plain.all('em').length + plain.all('small').length, 0)
  assert.deepEqual(chart.element.all('em').map((arrow) => arrow.style.rotate), ['90deg', '0deg'])
  assert.deepEqual(chart.element.all('small').map((s) => s.textContent), ['Now'])
  const mark = chart.element.all('div').find((d) => d.textContent === 'Reported 100')
  assert.equal(mark.style.bottom, '25%')
})
test('a line near the top has its words under it, unless a second line is there too', (t) => {
  const classOf = (lines) => setUp(t, { lines }).chart.element.all('div').find((d) => d.textContent === 'Reported 9').getAttribute('class')
  assert.equal(classOf([{ share: 1, text: 'Reported 9' }]), 'mark high')
  assert.equal(classOf([{ share: 0.2, text: 'Reported 9' }]), 'mark')
  assert.equal(classOf([{ share: 0.75, text: 'Reported 9' }, { share: 1, text: 'Other 12', isQuiet: true }]), 'mark')
})

test('dragging picks each new bar once', (t) => {
  const { chart, picked, lit } = setUp(t)
  chart.element.fire('pointermove', { clientX: 250, buttons: 1 })
  chart.element.fire('pointermove', { clientX: 260, buttons: 1 })
  chart.element.fire('pointermove', { clientX: 350, buttons: 1 })
  assert.deepEqual([picked, lit()], [[1, 2], 2])
})
test('a mouse passing over without a button down picks nothing', (t) => {
  const { chart, picked } = setUp(t)
  chart.element.fire('pointermove', { clientX: 350, buttons: 0 })
  assert.deepEqual([picked, chart.at()], [[], 0])
})
test('pressing always picks, even on the bar that is already lit', (t) => {
  const { chart, picked } = setUp(t)
  chart.element.fire('pointerdown', { clientX: 110, pointerId: 1 })
  assert.deepEqual(picked, [0])
  chart.element.fire('pointerdown', { clientX: 450, pointerId: 1 })
  assert.equal(picked.at(-1), 3)
})
test('arrow keys move the slider, and that picks too', (t) => {
  const { slider, picked, lit } = setUp(t)
  slider.value = 1
  slider.fire('input')
  assert.deepEqual([picked, lit()], [[1], 1])
})
test('setting a bar from code does not count as a pick', (t) => {
  const { chart, picked, lit } = setUp(t)
  chart.set(2)
  assert.deepEqual([picked, lit()], [[], 2])
})

/** A play button over the same four bars, and a list of what it showed. */
function setUpPlay(t, { start = 0, show = () => undefined } = {}) {
  const { chart } = setUp(t, { start })
  const clock = fakeClock(t)
  const shown = []
  const player = playThrough(chart, {
    label: 'Play all', ms: 1000,
    show(at) {
      shown.push(at)
      return show(at)
    },
  })
  return { ...player, chart, clock, shown }
}
test('plays from the next bar to the last, one at a time, then is ready to play again', async (t) => {
  const { button, clock, shown } = setUpPlay(t, { start: 1 })
  button.fire('click')
  await settle()
  assert.deepEqual([shown, button.textContent === 'Play all'], [[2], false])
  await clock.pass(900)
  assert.deepEqual(shown, [2])
  await clock.pass(1200)
  assert.deepEqual([shown, button.textContent], [[2, 3], 'Play all'])
})
test('playing from the last bar starts over from the first', async (t) => {
  const { play, clock, shown } = setUpPlay(t, { start: 3 })
  play()
  await clock.pass(5000)
  assert.deepEqual(shown, [0, 1, 2, 3])
})
test('a second click stops it where it is', async (t) => {
  const { button, chart, clock, shown } = setUpPlay(t)
  button.fire('click')
  await clock.pass(1500)
  button.fire('click')
  await clock.pass(5000)
  assert.deepEqual([shown, chart.at(), button.textContent], [[1, 2], 2, 'Play all'])
})
test('waits for a slow day to load before moving on', async (t) => {
  const { answer, arrive } = later()
  const { play, clock, shown } = setUpPlay(t, { show: (at) => (at === 1 ? answer : undefined) })
  play()
  await clock.pass(5000)
  assert.deepEqual(shown, [1])
  arrive()
  await clock.pass(1100)
  assert.deepEqual(shown, [1, 2])
})
test('playing twice does not leave two players running', async (t) => {
  const { play, clock, shown } = setUpPlay(t)
  play()
  await clock.pass(500)
  play()
  await clock.pass(5000)
  assert.deepEqual(shown, [1, 2, 3])
})

test('the days show the answer a landfill did not pick, only when it was higher and there is room', async () => {
  const { reportLines } = await import('../web/js/tab-gas.js')
  const reported = { kg: 150 }
  assert.deepEqual(reportLines({ reported, answers: { chosen: 105, other: 2468 } }, 6000).map((l) => l.text), ['Reported 150', 'Its other answer 2,468'])
  assert.equal(reportLines({ reported, answers: { chosen: 105, other: 90 } }, 6000).length, 1)
  assert.equal(reportLines({ reported, answers: { chosen: 105, other: 400 } }, 6000).length, 1)
  assert.equal(reportLines({ reported, answers: { chosen: 105, other: 7000 } }, 6000).length, 1)
  assert.equal(reportLines({ reported, answers: null }, 6000).length, 1)
})
