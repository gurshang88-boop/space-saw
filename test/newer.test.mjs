import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { newerOf, stillBig, tonnesFrom, withNewer } from '../finder/newer.mjs'
import { factLines, newerLine } from '../web/js/words.js'
import { sampleLandfill } from './help/sample.mjs'

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'))
const SUMMARY = { newestReading: '2026-11-24' }
const row = (id, amount, over = {}) => ({ 'GHGRP ID': id, 'Municipal Landfills': amount, ...over })

test('takes the methane out of the spreadsheet, in tons of methane instead of tons of carbon dioxide', () => {
  assert.deepEqual(tonnesFrom([row(7, 2800), row(8, 14)]), { 7: 100, 8: 0.5 })
})
test('skips rows with no landfill amount, and anything that is not a number', () => {
  assert.deepEqual(tonnesFrom([row(7, undefined), row(8, 0), row(9, 'n/a'), row('x', 28), row(10, 28)]), { 10: 1 })
})
test('says so when the spreadsheet has no landfills in it, instead of saving nothing', () => {
  assert.throws(() => tonnesFrom([]), /no landfills/)
})
test('adds the newer report without changing the landfill it was given', () => {
  const landfill = { id: 7, reports: [{ year: 2023, tonnes: 90 }] }
  const [plus, same] = withNewer([landfill, { id: 8, reports: [] }], { year: 2024, tonnes: { 7: 100 } })
  assert.deepEqual(plus.reports, [{ year: 2023, tonnes: 90 }, { year: 2024, tonnes: 100 }])
  assert.equal(landfill.reports.length, 1)
  assert.deepEqual(same.reports, [])
})
test('the newer amount is only there when the newest report really is that year', () => {
  const gap = (year) => ({ reported: { year, latestKg: 146.6 } })
  assert.deepEqual(newerOf(gap(2024), 2024), { year: 2024, kg: 147 })
  assert.equal(newerOf(gap(2023), 2024), null)
  assert.equal(newerOf(undefined, 2024), null)
})
test('counts how many of the biggest gaps are still big with the newer report', () => {
  const [before, after] = [[{ id: 1, bigGap: true }, { id: 2, bigGap: true }, { id: 3, bigGap: false }], [{ id: 1, bigGap: true }, { id: 2, bigGap: false }, { id: 3, bigGap: true }]]
  assert.equal(stillBig(before, after), 1)
})
test('the facts say what the newer report is, who got it, and that the big numbers do not use it', () => {
  const said = newerLine(sampleLandfill({ newer: { year: 2024, kg: 200 } }))
  assert.match(said, /2024.*200 kilograms an hour/)
  assert.match(said, /5\.0×/)
  assert.match(said, /EPA has not published/)
  assert.match(said, /Environmental Integrity Project/)
  assert.ok(factLines(sampleLandfill({ newer: { year: 2024, kg: 200 } }), SUMMARY).includes(said))
})
test('a landfill with no newer report says nothing about it', () => {
  assert.equal(newerLine(sampleLandfill()), null)
  assert.doesNotMatch(factLines(sampleLandfill(), SUMMARY).join(' '), /2024 it told/)
})
test('the numbers in the app come from the saved 2024 reports', () => {
  const [{ summary, dumps }, saved] = [read('web/data/world.json'), read('data/newer-reports.json')]
  assert.equal(saved.year, 2024)
  assert.equal(summary.newer.reports, dumps.filter((d) => d.newer).length)
  assert.ok(summary.newer.reports > dumps.length * 0.95)
  assert.ok(summary.newer.stillFirst > 0 && summary.newer.stillFirst <= summary.first)
  const coffin = dumps.find((d) => d.id === 1007054)
  assert.equal(coffin.newer.kg, Math.round((saved.tonnes[1007054] * 1000) / 8760))
})
