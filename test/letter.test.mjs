import test from 'node:test'
import assert from 'node:assert/strict'
import { letterText, openLetter } from '../web/js/letter.js'
import { fakeClock, settle } from './help/clock.mjs'
import { fakePage, lend } from './help/page.mjs'
import { oneDay, sampleLandfill, sampleNear, underReport } from './help/sample.mjs'

const TODAY = 'December 25, 2026'
const BLAME = /\blie[ds]?\b|\blying\b|illegal|broke the law|cheat|fraud|guilty|violat/i
const has = (text, parts) => parts.forEach((part) => assert.ok(text.includes(part), `should say "${part}": ${text}`))

test('says who it is about, both amounts, and the highest day', () => {
  const text = letterText(sampleLandfill(), sampleNear(), TODAY)
  has(text, [TODAY, 'Oregon', 'Sample Hill Landfill', 'Smalltown', '100 kilograms', '1,000', '4 days', 'June 10, 2024', '2,000', '2023'])
})
test('asks for an inspection without blaming anyone', () => {
  [sampleLandfill(), underReport(), oneDay()].forEach((landfill) => {
    const text = letterText(landfill, sampleNear(), TODAY)
    assert.match(text, /inspection/)
    assert.match(text, /not prove/)
    assert.doesNotMatch(text, BLAME)
    assert.doesNotMatch(text, /\bdump\b|undefined|null|NaN/i)
  })
})
test('leaves the name and address for the person to fill in', () => {
  has(letterText(sampleLandfill(), null, TODAY), ['[Your name]', '[Your address]'])
})
test('a landfill measured once is not given an average', () => {
  const text = letterText(oneDay(), null, TODAY)
  has(text, ['March 5, 2024', '1,000'])
  assert.doesNotMatch(text, /averaged|1 days/)
})
test('says when the reported number is an average of years', () => {
  const reported = { ...sampleLandfill().reported, usesAverage: true }
  has(letterText(sampleLandfill({ reported }), null, TODAY), ['average of 100', '2019 to 2023'])
})
test('counts people and schools when we know them, and skips the line when we do not', () => {
  has(letterText(sampleLandfill(), sampleNear(), TODAY), ['1,200 people and 2 schools', '3 miles'])
  assert.doesNotMatch(letterText(sampleLandfill(), sampleNear({ schools: [] }), TODAY), /school/)
  assert.doesNotMatch(letterText(sampleLandfill(), null, TODAY), /miles|\n\n\n/)
})
test('mentions the two ways to report only when there were two', () => {
  assert.match(letterText(sampleLandfill({ answers: { chosen: 100, other: 590 } }), null, TODAY), /590.*allowed/)
  assert.doesNotMatch(letterText(sampleLandfill(), null, TODAY), /allowed/)
})

/** Opens the letter on a pretend page, with a pretend clipboard. */
function open(t, { copy }) {
  const page = fakePage(t)
  const clock = fakeClock(t)
  lend(t, 'navigator', { clipboard: { writeText: copy } })
  openLetter({ landfill: sampleLandfill(), near: sampleNear(), office: null })
  const [panel] = page.body.children
  return { page, clock, panel, text: panel.all('textarea')[0] }
}
test('copies what is in the box, including anything the person changed', async (t) => {
  const copied = []
  const { clock, panel, text } = open(t, { copy: async (words) => { copied.push(words) } })
  assert.ok(panel.isOpen && text.value.includes('Sample Hill Landfill'))
  text.value = 'My own words'
  const button = panel.button('Copy')
  button.fire('click')
  await settle()
  assert.deepEqual([copied, button.textContent], [['My own words'], 'Copied'])
  await clock.pass(2100)
  assert.equal(button.textContent, 'Copy')
})
test('when copying is blocked, selects the text so keys can do it', async (t) => {
  const { panel, text } = open(t, { copy: () => Promise.reject(new Error('blocked')) })
  const button = panel.button('Copy')
  button.fire('click')
  await settle()
  assert.equal(text.isSelected, true)
  assert.doesNotMatch(button.textContent, /Copied/)
})
test('prints, and closes for good', (t) => {
  const { page, panel } = open(t, { copy: async () => {} })
  panel.button('Print').fire('click')
  assert.equal(page.printed, 1)
  panel.button('Close').fire('click')
  assert.equal(page.body.children.length, 0)
})
test('clicking beside the letter closes it, clicking inside does not', (t) => {
  const { page, panel, text } = open(t, { copy: async () => {} })
  text.fire('click')
  assert.equal(page.body.children.length, 1)
  panel.fire('click')
  assert.equal(page.body.children.length, 0)
})

const OFFICE = { office: 'Oregon Department of Environmental Quality', page: 'https://www.oregon.gov/deq', what: 'File a complaint', phone: '1-888-997-7888' }
test('writes to the real office when one is known, and to the state when it is not', () => {
  assert.match(letterText(sampleLandfill(), null, 'today', OFFICE), new RegExp(`To the ${OFFICE.office}:`))
  assert.doesNotMatch(letterText(sampleLandfill(), null, 'today'), /undefined|null/)
})
