import test from 'node:test'
import assert from 'node:assert/strict'
import { townName } from '../scripts/places.mjs'
import { findPlaces, lettersOff } from '../server/places.mjs'

const first = async (typed) => { const [{ name, state }] = await findPlaces(typed); return `${name}, ${state}` }

test('shortens cities that joined with their county, and leaves other names alone', () => {
  assert.equal(townName('Nashville-Davidson metropolitan government (balance)'), 'Nashville')
  assert.equal(townName('Louisville/Jefferson County metro government (balance)'), 'Louisville')
  assert.equal(townName('Winston-Salem city'), 'Winston-Salem')
  assert.equal(townName('Urban Honolulu CDP'), 'Honolulu')
})
test('the biggest city with a name comes first', async () => {
  assert.equal(await first('anchorage'), 'Anchorage, AK')
  assert.equal(await first('Nashville'), 'Nashville, TN')
  assert.equal(await first('toronto'), 'Toronto, ON')
})
test('knows ZIP codes, and ignores a single letter', async () => {
  assert.equal((await findPlaces('97330'))[0].name, '97330')
  assert.deepEqual(await findPlaces('a'), [])
})
test('understands how people really write a city', async () => {
  const says = {
    NYC: 'New York, NY', Brooklyn: 'New York, NY', Philly: 'Philadelphia, PA', 'Corvallis, Oregon': 'Corvallis, OR', 'Corvallis,OR': 'Corvallis, OR', 'corvallis ore': 'Corvallis, OR',
    'Saint Louis': 'St. Louis, MO', 'Ft Worth': 'Fort Worth, TX', 'Winston Salem': 'Winston-Salem, NC', 'Wilkes Barre': 'Wilkes-Barre, PA', 'Montréal': 'Montreal, QC', LA: 'Los Angeles, CA',
  }
  for (const [typed, found] of Object.entries(says)) assert.equal(await first(typed), found, typed)
})
test('a letter or two wrong still finds the city, but nonsense finds nothing', async () => {
  assert.equal(await first('Corvalis'), 'Corvallis, OR')
  assert.equal(await first('Pittsburg'), 'Pittsburg, CA')
  assert.equal(await first('Cincinatti'), 'Cincinnati, OH')
  assert.deepEqual(await findPlaces('zzyzxqwerty'), [])
  assert.deepEqual(await findPlaces('99999999'), [])
})
test('counts letters that are off, and stops early', () => {
  assert.deepEqual([lettersOff('boise', 'boise', 2), lettersOff('boise', 'bose', 2), lettersOff('boise', 'chicago', 1)], [0, 1, 2])
})
