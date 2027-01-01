import test from 'node:test'
import assert from 'node:assert/strict'
import { dollars, isoDate, shapeRecord } from '../scripts/shape-record.mjs'

const ROW = {
  SourceID: 'OR0001', RegistryID: '110', AIRName: 'COFFIN BUTTE', FacLat: '44.698', FacLong: '-123.229', AIRNAICS: '221112 562212', AIREvalCnt: '7', AIRLastEvalDate: '04/02/2026',
  AIRRecentViolCnt: '2', AIRLastViolDate: '07/30/2005', AIRPollRecentViol: 'Methane', AIR3yrComplQtrsHistory: '____VV______', AIRQtrsWithViol: '2', AIRPenalties: '$1,234,567', AIRLastPenaltyDate: '09/08/2008',
}

test('turns a US date around so it sorts', () => {
  assert.equal(isoDate('04/02/2026'), '2026-04-02')
  assert.equal(isoDate('2026-04-02'), null)
  assert.equal(isoDate('4/2/2026'), null)
  assert.equal(isoDate(null), null)
  assert.equal(isoDate(undefined), null)
})
test('reads dollars with signs and commas, and takes a blank as none', () => {
  assert.equal(dollars('$1,234,567'), 1234567)
  assert.equal(dollars('$0'), 0)
  assert.equal(dollars(null), 0)
  assert.equal(dollars('--'), 0)
})
test('keeps the fields we show', () => {
  assert.deepEqual(shapeRecord(ROW), {
    id: 'OR0001', registryId: '110', name: 'COFFIN BUTTE', lat: 44.698, lon: -123.229, isLandfill: true, checks: 7, lastCheck: '2026-04-02', violations: 2, lastViolation: '2005-07-30',
    about: 'Methane', quarters: '____VV______', badQuarters: 2, fines: 1234567, lastFine: '2008-09-08',
  })
})
test('blank fields become none or unknown, never a guess', () => {
  assert.deepEqual(shapeRecord({ SourceID: 'X', FacLat: '1', FacLong: '2' }), {
    id: 'X', registryId: null, name: '', lat: 1, lon: 2, isLandfill: false, checks: 0, lastCheck: null, violations: 0, lastViolation: null,
    about: null, quarters: null, badQuarters: 0, fines: 0, lastFine: null,
  })
})
test('drops rows with no number or no place', () => {
  assert.equal(shapeRecord({ ...ROW, SourceID: '' }), null)
  assert.equal(shapeRecord({ ...ROW, FacLat: null }), null)
  assert.equal(shapeRecord({ ...ROW, FacLong: 'west' }), null)
  assert.equal(shapeRecord(null), null)
  assert.equal(shapeRecord({}), null)
})
test('a place on the equator is still a place', () => assert.equal(shapeRecord({ ...ROW, FacLat: '0' }).lat, 0))
