import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stateName } from '../web/js/words.js'

const ROOT = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8')
const FIELDS = ['office', 'page', 'phone', 'rating', 'what']
const RATINGS = ['sure', 'likely']
const PHONE = /^1-\d{3}-\d{3}-\d{4}$/
const EMAIL = /[\w.+-]+@[\w-]+\.\w+|mailto:/i
/** State sites end in .gov, or in the older style like state.mn.us. */
const OFFICIAL = /(\.gov|\.state\.[a-z]{2}\.us)$/
const LONGEST_WHAT = 70

const text = read('web/data/offices.json')
const offices = JSON.parse(text)
const table = read('docs/offices.md')
const states = [...new Set(JSON.parse(read('web/data/world.json')).dumps.map(({ state }) => state))]
/** The states whose office breaks a rule, so a failing test says which ones. */
const breaking = (isFine) => Object.entries(offices).filter(([code, office]) => !isFine(office, code)).map(([code]) => code)

test('every state with a landfill has an office', () => {
  const missing = states.filter((code) => !offices[code])
  assert.ok(states.length > 0)
  assert.deepEqual(missing, [])
})
test('every office has the same fields', () => {
  assert.deepEqual(breaking((office) => Object.keys(office).sort().join() === FIELDS.join()), [])
})
test('every office is named after its own state', () => {
  assert.deepEqual(breaking(({ office }, code) => office.startsWith(stateName(code))), [])
})
test('every page is https on an official site', () => {
  const isOfficial = ({ page }) => new URL(page).protocol === 'https:' && OFFICIAL.test(new URL(page).hostname)
  assert.deepEqual(breaking(isOfficial), [])
})
test('no two states share a page', () => {
  const pages = Object.values(offices).map(({ page }) => page)
  assert.equal(new Set(pages).size, pages.length)
})
test('every phone is a full number, or left out on purpose', () => {
  assert.deepEqual(breaking(({ phone }) => phone === null || PHONE.test(phone)), [])
})
test('what you can do there is short and there is always a rating', () => {
  assert.deepEqual(breaking(({ what }) => what.length > 0 && what.length <= LONGEST_WHAT && !what.endsWith('.')), [])
  assert.deepEqual(breaking(({ rating }) => RATINGS.includes(rating)), [])
})
test('there are no emails and nobody says dump', () => {
  assert.doesNotMatch(text, EMAIL)
  assert.doesNotMatch(table, EMAIL)
  assert.doesNotMatch(text + table, /\bdump/i)
})
test('the table in the docs says the same as the app', () => {
  const rowOf = (code) => table.split('\n').find((line) => line.startsWith(`| ${code} |`)) ?? ''
  const isSame = ({ office, page, what, phone, rating }, code) => [`[${office}](${page})`, what, phone ?? 'None.', `| ${rating} |`].every((part) => rowOf(code).includes(part))
  assert.deepEqual(breaking(isSame), [])
})
