import test from 'node:test'
import assert from 'node:assert/strict'
import { sayName, sayTown } from '../finder/names.mjs'

const say = (name) => sayName({ id: 1, name })

test('uses the name from the EPA landfill list when there is one', () => {
  assert.equal(sayName({ id: 7, name: 'Mccarty Road Landfill Tx' }, { 7: 'McCarty Road LF' }), 'McCarty Road Landfill')
  assert.equal(sayName({ id: 8, name: 'Cgs Services' }, { 7: 'McCarty Road LF' }), 'Cgs Services')
})
test('spells out the short forms of landfill', () => {
  assert.equal(say('Pine Ridge LF'), 'Pine Ridge Landfill')
  assert.equal(say('Badlands SLF'), 'Badlands Landfill')
  assert.equal(say('Deans Bridge Rd MSW Landfill'), 'Deans Bridge Road Landfill')
})
test('drops company endings, codes and state letters', () => {
  assert.equal(say('Hickory Meadows Landfill, LLC'), 'Hickory Meadows Landfill')
  assert.equal(say('Noble Road Landfill (0370000134)'), 'Noble Road Landfill')
  assert.equal(say('Summit Landfill TX'), 'Summit Landfill')
})
test('keeps two letters at the end when they are not after the word landfill', () => assert.equal(say('Clean Land OR'), 'Clean Land OR'))
test('tidies town names', () => {
  assert.equal(sayTown('Agoura (Unincorp. La County)'), 'Agoura')
  assert.equal(sayTown('Ft. Pierce'), 'Fort Pierce')
  assert.equal(sayTown('Mcdonald'), 'McDonald')
  assert.equal(sayTown('Canton Twp'), 'Canton')
})
test('calls every kind of site a landfill, once', () => {
  assert.equal(say('Atascocita RDF'), 'Atascocita Landfill')
  assert.equal(say('South Dade Solid Waste Disposal Facility'), 'South Dade Landfill')
  assert.equal(say('Newby Island Landfill Phases I, II, and III'), 'Newby Island Landfill')
  assert.equal(say('Pine View Landfill Landfill'), 'Pine View Landfill')
})
