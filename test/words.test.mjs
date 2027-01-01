import test from 'node:test'
import assert from 'node:assert/strict'
import * as words from '../web/js/words.js'
import { oneDay, sampleLandfill, underReport } from './help/sample.mjs'

const { averageLine, awayLines, carsFor, choiceLine, count, dayLine, dayOf, factGroups, factLines, hourOf, milesBetween, milesLabel, monthOf, nearestLandfill, number, placeLine, stateName, timesOf, weekdayOf, whenOf } = words
const SUMMARY = { newestReading: '2026-11-24' }
const TWO_ANSWERS = { chosen: 100, other: 590 }
/** Words that would blame someone. A gap is a reason to inspect, not proof. */
const BLAME = /\blie[ds]?\b|\blying\b|illegal|broke the law|cheat|hid(e|ing|den)?\b|fraud|guilty/i

test('writes numbers the way people do', () => {
  assert.deepEqual([1234567, 999.5, 0, 0.4].map(number), ['1,234,567', '1,000', '0', '0'])
  assert.deepEqual([count(1, 'day'), count(2, 'day'), count(0, 'day'), count(1200, 'person', 'people'), count(1, 'person', 'people')], ['1 day', '2 days', '0 days', '1,200 people', '1 person'])
})
test('writes dates without slipping a day', () => {
  assert.equal(dayOf('2024-01-01'), 'January 1, 2024')
  assert.equal(dayOf('2024-12-31'), 'December 31, 2024')
  assert.equal(monthOf('2025-07-04'), 'July 2025')
})
test('small ratios keep one decimal, big ones do not', () => {
  assert.match(timesOf(2.54), /^2\.5\D*$/)
  assert.match(timesOf(15.7), /^16\D*$/)
})
test('spells out states, and leaves a code it does not know alone', () => {
  assert.deepEqual(['OR', 'DC', 'PR', 'ZZ'].map(stateName), ['Oregon', 'District of Columbia', 'Puerto Rico', 'ZZ'])
})

test('tells the hour at midnight, noon and in between', () => {
  assert.deepEqual(['00', '01', '11', '12', '13', '23'].map((h) => hourOf(`2026-12-25T${h}:00`)), ['12 AM', '1 AM', '11 AM', '12 PM', '1 PM', '11 PM'])
})
test('knows the day of the week', () => assert.deepEqual(['2026-12-25T23:00', '2024-02-29T00:00'].map(weekdayOf), ['Friday', 'Thursday']))
test('today turns into tomorrow at midnight, even across a new year', () => {
  const first = '2026-12-31T22:00'
  const said = ['2026-12-31T22:00', '2026-12-31T23:00', '2027-01-01T00:00', '2027-01-01T21:00', '2027-01-02T00:00'].map((at) => whenOf(at, first))
  assert.deepEqual(said, ['Right now', 'Today at 11 PM', 'Tomorrow at 12 AM', 'Tomorrow at 9 PM', 'Saturday at 12 AM'])
})

test('measures miles between places', () => {
  assert.ok(Math.abs(milesBetween({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 69.09) < 0.01)
  assert.ok(Math.abs(milesBetween({ lat: 45.5152, lon: -122.6784 }, { lat: 44.9429, lon: -123.0351 }) - 43.18) < 0.01)
  assert.equal(milesBetween({ lat: 5, lon: 5 }, { lat: 5, lon: 5 }), 0)
})
test('finds the closest landfill', () => {
  const [near, far] = [sampleLandfill({ id: 1 }), sampleLandfill({ id: 2, lat: 40 })]
  assert.equal(nearestLandfill({ lat: 44, lon: -123.23 }, [far, near]).landfill.id, 1)
  assert.equal(nearestLandfill({ lat: 41, lon: -123.23 }, [far, near]).landfill.id, 2)
})
test('says how far in whole miles, and never "0 miles"', () => {
  assert.deepEqual([0, 0.9, 1, 1.4, 12.6].map(milesLabel), ['less than a mile', 'less than a mile', '1 mile', '1 mile', '13 miles'])
})
test('a landfill far from the city comes with the reason why', () => {
  const [near, far] = [awayLines(12), awayLines(300)]
  assert.match(near[0], /12 miles/)
  assert.equal(near[1], '')
  assert.match(far[0], /300 miles/)
  assert.match(far[1], /measured/)
})
test('names the place, and the way from the city only when there is one', () => {
  assert.equal(placeLine(sampleLandfill()), 'Smalltown, Oregon')
  const line = placeLine(sampleLandfill(), { name: 'Salem' }, 21.2)
  assert.ok(line.startsWith('Smalltown, Oregon') && line.includes('21 miles') && line.endsWith('Salem'), line)
})

test('turns gas into cars with two honest digits', () => {
  // 100 kg x 8,760 hours x 28 / 1,000 / 4.6 tons a car = 5,332.
  assert.equal(carsFor(100), 5300)
  assert.equal(carsFor(1000), 53000)
  assert.equal(carsFor(0), 0)
})

test('a landfill at or below its report never says a gap', () => {
  const level = sampleLandfill({ seen: { kg: 100 }, times: 1 })
  ;[underReport(), level, oneDay({ seen: { kg: 50 }, times: 0.5 })].forEach((landfill) => {
    assert.doesNotMatch(averageLine(landfill), /\d×|\bgap\b|\babove\b|\btimes\b/i)
  })
})
test('a landfill above its report says how many times', () => assert.match(averageLine(sampleLandfill()), /10×/))
test('one measured day is called one day, not an average', () => {
  const line = averageLine(oneDay())
  assert.match(line, /one day/)
  assert.match(line, /March 5, 2024/)
  assert.doesNotMatch(line, /average/i)
})
test('warns while there are fewer than four measured days', () => {
  const days = sampleLandfill().days.slice(0, 3)
  assert.match(averageLine(sampleLandfill({ days, daysChecked: 3 })), /3 days.*More days/)
  assert.doesNotMatch(averageLine(sampleLandfill()), /More days/)
})
test('a day line says what saw it, or that no gas was seen', () => {
  assert.match(dayLine({ date: '2024-03-05', kg: 5, by: 'plane' }), /March 5, 2024.*plane/)
  assert.match(dayLine({ date: '2024-03-05', kg: 5, by: 'space station' }), /space station/)
  assert.doesNotMatch(dayLine({ date: '2024-03-05', kg: 5, by: 'balloon' }), /undefined|balloon/)
  assert.match(dayLine({ date: '2024-03-05', kg: 0, by: null }), /No gas/)
})

test('talks about the two ways to report only when the lower one was picked, and says that is allowed', () => {
  const line = choiceLine(sampleLandfill({ answers: TWO_ANSWERS }))
  assert.ok(['100', '590', '2023', 'allowed'].every((part) => line.includes(part)), line)
  assert.equal(choiceLine(sampleLandfill({ answers: null })), null)
  assert.equal(choiceLine(sampleLandfill({ answers: { chosen: 590, other: 100 } })), null)
  assert.equal(choiceLine(sampleLandfill({ answers: { chosen: 100, other: 100 } })), null)
})
test('the facts always say what the numbers cannot prove', () => {
  const said = factLines(sampleLandfill(), SUMMARY).join(' ')
  assert.match(said, /not prove/)
  assert.match(said, /our drawing/)
  assert.match(said, /not proof of cause/)
  assert.match(said, /3 of the 4 days/)
})
test('the facts credit everyone whose data is used', () => {
  const said = factLines(sampleLandfill(), SUMMARY).join(' ')
  ;['Carbon Mapper', 'EPA', 'Census', 'OpenStreetMap', 'Open-Meteo', 'Mataloni', 'November 24, 2026'].forEach((name) => assert.ok(said.includes(name), name))
})
test('the facts come in short groups with a title each, and nothing is lost', () => {
  const groups = factGroups(sampleLandfill(), SUMMARY)
  assert.deepEqual(groups.map((g) => g.title), ['Reported', 'Measured', 'What a gap means', 'Health', 'The 3D view', 'Our own math', 'Where it all comes from'])
  assert.ok(groups.every((g) => g.lines.length && g.lines.every((line) => typeof line === 'string' && line.length)))
  assert.deepEqual(groups.flatMap((g) => g.lines), factLines(sampleLandfill(), SUMMARY))
})
test('the facts mention an average, a neighbor or two answers only when there is one', () => {
  const plain = factLines(sampleLandfill(), SUMMARY)
  const reported = { ...sampleLandfill().reported, usesAverage: true, sharedWith: ['Next Door Landfill'] }
  const more = factLines(sampleLandfill({ reported, answers: TWO_ANSWERS }), SUMMARY)
  assert.doesNotMatch(plain.join(' '), /next door\.|average from/)
  assert.match(more.join(' '), /2019 to 2023/)
  assert.match(more.join(' '), /Next Door Landfill/)
  assert.equal(more.length, plain.length + 2)
  assert.ok([...plain, ...more].every((line) => typeof line === 'string' && line.length))
})
test('nothing on a landfill screen blames anyone, or says "dump"', () => {
  const landfills = [sampleLandfill({ answers: TWO_ANSWERS }), underReport(), oneDay()]
  const said = landfills.flatMap((l) => [averageLine(l), choiceLine(l) ?? '', ...factLines(l, SUMMARY), ...l.days.map(dayLine)]).join(' ')
  assert.doesNotMatch(said, BLAME)
  assert.doesNotMatch(said, /\bdumps?\b|undefined|NaN|null/i)
})
