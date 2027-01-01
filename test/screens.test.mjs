import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { insideSteps } from '../web/js/inside.js'
import { minutesLabel } from '../web/js/school-view.js'
import { closeBy, harms } from '../web/js/tab-why.js'
import { ROWS, TOOLS, createOthers } from '../web/js/demo/others.js'
import { fakePage } from './help/page.mjs'
import { sampleLandfill, sampleNear } from './help/sample.mjs'

const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))

test('says what methane does with this landfill\'s own numbers', () => {
  const [heat, smog, smell] = harms(sampleLandfill({ seen: { kg: 1945, low: 1456, high: 2547 } }))
  assert.match(heat.more, /100,000 cars/)
  assert.equal(smog.figure, '68')
  assert.match(smog.more, /in the world/)
  assert.match(smell.more, /A link, not proof/)
})
test('one emergency is not "emergencies", and a small leak never says zero', () => {
  const [, smog] = harms(sampleLandfill({ seen: { kg: 5, low: 1, high: 9 } }))
  assert.equal(smog.figure, '1')
  assert.match(smog.more, /^asthma emergency a year/)
})
test('says who lives close, and leaves out what nobody knows', () => {
  assert.match(closeBy(sampleNear(), { kids: 312, asthma: 95 }), /1,200 people.*about 310 of them kids\. About 100 adults here have asthma/)
  assert.equal(closeBy(sampleNear(), null), '1,200 people live within 3 miles.')
  assert.match(closeBy(sampleNear({ people: 0 }), null), /Nobody lives/)
})
test('the inside has four steps that build on each other', () => {
  const steps = insideSteps(sampleLandfill({ pipes: { wells: 395, share: 0.92 } }))
  assert.deepEqual(steps.map((step) => step.name), ['Trash', 'Gas', 'Pipes', 'Leaks'])
  assert.match(steps[0].small, /Our drawing/)
  assert.match(steps[2].small, /395 wells catch about 92%/)
  steps.slice(1).forEach((step, at) => Object.keys(steps[at].shows).forEach((name) => assert.ok(step.shows[name], `${step.name} loses ${name}`)))
})
test('a landfill with no pipes says so, and one the EPA file skips does not guess', () => {
  assert.match(insideSteps(sampleLandfill({ pipes: { wells: 0, share: 0 } }))[2].big, /no pipes/)
  assert.match(insideSteps(sampleLandfill({ pipes: null }))[2].small, /does not say/)
})
test('no landfill on the map says anything broken about its inside', () => {
  const said = dumps.flatMap((l) => insideSteps(l).flatMap(({ big, small }) => [big, small])).join(' ')
  assert.doesNotMatch(said, /undefined|NaN|null|\b0%/)
})
test('minutes sound like minutes', () => {
  assert.deepEqual([0.4, 1.2, 13.6].map(minutesLabel), ['less than a minute', '1 minute', '14 minutes'])
})
test('the table has an answer for every tool, links to each one, and shows what ours does not do', (t) => {
  fakePage(t)
  ROWS.forEach(([what, ...has]) => assert.equal(has.length, TOOLS.length + 1, what))
  assert.ok(ROWS.some((row) => row.at(-1) === false), 'a table where we win everything is not fair')
  const { element, lasts } = createOthers()
  assert.equal(element.all('a').length, TOOLS.length)
  assert.equal(element.all('i').length, ROWS.length * (TOOLS.length + 1))
  assert.match(element.textContent, /did not find it on their site/)
  assert.ok(lasts > 0)
})
