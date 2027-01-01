import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { chooseRide, ease, lineTo, rideMs } from '../web/js/ride-math.js'
import { milesBetween } from '../web/js/words.js'
import { sampleLandfill, sampleNear } from './help/sample.mjs'

const read = (name) => JSON.parse(readFileSync(new URL(`../web/data/${name}`, import.meta.url), 'utf8'))
const landfill = sampleLandfill()
const hour = (from, mph = 12) => ({ at: '2026-12-25T10:00', from, mph })
/** A landfill with fewer neighbors than this and no school has nowhere to ride to. */
const FEW_PEOPLE = 20
const FROM_SOUTH = 180
const FROM_NORTH = 0
const NORTH_SCHOOL = { name: 'North School', lat: 44.73, lon: -123.23, miles: 2.1 }

test('rides to the closest school the wind is heading for', () => {
  const near = sampleNear({ schools: [NORTH_SCHOOL, { name: 'South School', lat: 44.68, lon: -123.23, miles: 1.4 }] })
  const ride = chooseRide({ landfill, near, hours: [hour(FROM_SOUTH)] })
  assert.equal(ride.place.name, 'North School')
  assert.ok(ride.isSchool)
})
test('the time is the real distance at the real speed', () => {
  const near = sampleNear({ schools: [NORTH_SCHOOL] })
  const { minutes, miles } = chooseRide({ landfill, near, hours: [hour(FROM_SOUTH, 12)] })
  assert.equal(miles, milesBetween(landfill, NORTH_SCHOOL))
  assert.ok(Math.abs(minutes - (miles / 12) * 60) < 1e-9)
})
test('waits for the next hour a school is downwind, starting from the hour someone picked', () => {
  const near = sampleNear({ schools: [NORTH_SCHOOL] })
  const hours = [hour(FROM_SOUTH), hour(FROM_NORTH), hour(FROM_NORTH), hour(FROM_SOUTH)]
  assert.equal(chooseRide({ landfill, near, hours, from: 1 }).at, 3)
  assert.equal(chooseRide({ landfill, near, hours: hours.slice(0, 3), from: 1 }).at, 0)
})
test('skips hours with almost no wind, because nobody can say where that air goes', () => {
  const near = sampleNear({ schools: [NORTH_SCHOOL] })
  assert.equal(chooseRide({ landfill, near, hours: [hour(FROM_SOUTH, 1), hour(FROM_SOUTH, 8)] }).at, 1)
})
test('with no school downwind it goes to the closest homes, and with nobody at all there is no ride', () => {
  const homes = sampleNear({ schools: [], blocks: [[-123.23, 44.72, 40], [-123.23, 44.715, 3]] })
  const ride = chooseRide({ landfill, near: homes, hours: [hour(FROM_SOUTH)] })
  assert.deepEqual([ride.place.name, ride.place.lat, ride.isSchool], ['the closest homes', 44.72, false])
  assert.equal(chooseRide({ landfill, near: sampleNear({ schools: [] }), hours: [hour(FROM_SOUTH)] }), null)
})
test('a school right next door still gets a ride when it is the only one', () => {
  const near = sampleNear({ schools: [{ name: 'Next Door', lat: 44.703, lon: -123.23, miles: 0.2 }] })
  assert.equal(chooseRide({ landfill, near, hours: [hour(FROM_SOUTH)] }).place.name, 'Next Door')
})
test('the line starts at the landfill and ends at the school', () => {
  const line = lineTo(landfill, NORTH_SCHOOL)
  const [start, end] = [line.at(0), line.at(line.metres)]
  assert.ok(milesBetween(start, landfill) < 0.001)
  assert.ok(milesBetween(end, NORTH_SCHOOL) < 0.01)
  assert.ok(line.at(-500).lat < landfill.lat)
})
test('the ride starts and lands gently, and never gets boring', () => {
  assert.deepEqual([ease(0), ease(0.5), ease(1)], [0, 0.5, 1])
  assert.ok(rideMs(1) < rideMs(3))
  assert.equal(rideMs(50), 14_500)
})
test('every landfill with neighbors has a ride when the wind goes all the way around', () => {
  const hours = Array.from({ length: 24 }, (_, i) => hour(i * 15))
  const isAlone = (near) => near.schools.length === 0 && near.people < FEW_PEOPLE
  const stuck = read('world.json').dumps.filter((l) => {
    const near = read(`near/${l.id}.json`)
    return !chooseRide({ landfill: l, near, hours }) && !isAlone(near)
  })
  assert.deepEqual(stuck.map((l) => l.name), [])
})
