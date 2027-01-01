import test from 'node:test'
import assert from 'node:assert/strict'
import { reportPage } from '../web/js/report.js'
import { fakePage } from './help/page.mjs'
import { sampleLandfill, sampleNear } from './help/sample.mjs'

const TODAY = 'December 25, 2026'
const HEALTH = { kids: 412, asthma: 168 }

/** The whole report as plain text. */
function made(t, parts = {}) {
  fakePage(t)
  return reportPage({ landfill: sampleLandfill(), near: sampleNear(), health: HEALTH, picture: null, today: TODAY, ...parts }).textContent
}

test('has the name, both amounts, the range and the date it was made', (t) => {
  const text = made(t)
  ;['Sample Hill Landfill', '100', '1,000', TODAY, 'Most likely between'].forEach((part) => assert.ok(text.includes(part), part))
})
test('rounds the estimates and keeps the counted people exact', (t) => {
  const text = made(t)
  assert.match(text, /1,200/)
  assert.match(text, /410/)
  assert.match(text, /170/)
})
test('leaves out who lives nearby when that did not load', (t) => assert.doesNotMatch(made(t, { near: null }), /within 3 miles|undefined|null/))
test('never says a gap is proof', (t) => assert.match(made(t), /not proof/))
