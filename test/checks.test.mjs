import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { aboutWhat, checksLines } from '../web/js/checks.js'

const { dumps } = JSON.parse(readFileSync(new URL('../web/data/world.json', import.meta.url), 'utf8'))

test('turns EPA codes into words, and leaves out the ones that say nothing', () => {
  assert.equal(aboutWhat('FACIL, VOLATILE ORGANIC COMPOUNDS (VOCS)'), 'gases that make smog')
  assert.equal(aboutWhat('Methane (Air), VOLATILE ORGANIC COMPOUNDS (VOCS)'), 'methane and gases that make smog')
  assert.deepEqual([aboutWhat('FACIL'), aboutWhat(null)], ['', ''])
})
test('no landfill on the map shows a code nobody could read', () => {
  const said = dumps.flatMap((l) => checksLines(l.checks)).join(' ')
  assert.doesNotMatch(said, /facil\b|admin\b|\(vocs\)|undefined|null/i)
})
test('an empty file is never called all clear', () => {
  const [big, small] = checksLines({ checks: 2, violations: 0, lastCheck: '2024-04-12', fines: 0 })
  assert.match(big, /on file/)
  assert.match(small, /State and local offices keep their own records/)
})
