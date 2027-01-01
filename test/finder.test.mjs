import test from 'node:test'
import assert from 'node:assert/strict'
import { distanceKm, nearest } from '../finder/geo.mjs'
import { dailyReadings, dateOf, lookOf, looksFrom } from '../finder/readings.mjs'
import { averageWithRange, quantile, randomFrom } from '../finder/stats.mjs'
import { fairReport, findGaps, isBigGap, kgPerHour, latestReport, needsAnotherLook } from '../finder/gap.mjs'
import { knownBefore, laterCheck, rankOn } from '../finder/proof.mjs'

const HOME = { lat: 44.7, lon: -123.23 }
const dump = (over = {}) => ({ id: 1, name: 'Test Dump', city: 'Town', state: 'OR', owner: 'Someone', ...HOME, reports: [{ year: 2022, tonnes: 876 }, { year: 2023, tonnes: 876 }], ...over })
const plume = (id, kg, over = {}) => ({ id, date: dateOf(lookOf(id)), publishedAt: dateOf(lookOf(id)), ...HOME, kg, sd: 0, platform: 'x', ...over })
const fourDays = (kg, year = 2024) => [1, 2, 3, 4].map((d) => plume(`tan${year}010${d}t100000p0000-A`, kg))

test('measures one degree of latitude as about 111 km', () => {
  assert.ok(Math.abs(distanceKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }) - 111.2) < 0.2)
})
test('nearest returns null when everything is too far away', () => {
  assert.equal(nearest(HOME, [{ lat: 45.7, lon: -123.23 }], 2), null)
  assert.equal(nearest(HOME, [], 2), null)
})
test('reads the look and the day out of a plume name', () => {
  assert.equal(lookOf('tan20261024t185621c84s4004-B'), 'tan20261024t185621c84s4004')
  assert.equal(dateOf('GAO20230713t171650p0000'), '2023-07-13')
  assert.equal(dateOf('nonsense'), null)
})
test('adds plumes caught in the same look', () => {
  const [look] = looksFrom([plume('tan20240101t100000p0000-A', 100, { sd: 3 }), plume('tan20240101t100000p0000-B', 50, { sd: 4 })])
  assert.equal(look.kg, 150)
  assert.equal(look.sd, 5)
})
test('averages several looks from one day instead of adding them', () => {
  const [day] = dailyReadings(looksFrom([plume('tan20240101t100000p0000-A', 100), plume('tan20240101t120000p0000-A', 300)]))
  assert.equal(day.kg, 200)
})
test('counts a look that saw nothing as zero', () => {
  const days = dailyReadings(looksFrom([plume('tan20240101t100000p0000-A', 100)], ['tan20240102t100000p0000']))
  assert.deepEqual(days.map((d) => [d.kg, d.seen]), [[100, true], [0, false]])
})
test('ignores an empty look when gas was caught in that same look', () => {
  assert.equal(looksFrom([plume('tan20240101t100000p0000-A', 100)], ['tan20240101t100000p0000', 'bad name']).length, 1)
})
test('leaves out days where gas was seen but the amount was withheld', () => {
  assert.equal(dailyReadings(looksFrom([plume('tan20240101t100000p0000-A', null)])).length, 0)
})
test('reads the day from plane names that have a number in them', () => {
  assert.equal(dateOf('av320240914t184512s006'), '2024-09-14')
})
test('never turns a withheld amount into zero because another look was empty', () => {
  const looks = looksFrom([plume('tan20240101t100000p0000-A', null)], ['tan20240101t120000p0000'])
  assert.equal(dailyReadings(looks).length, 0)
})
test('quantile finds the middle and the ends', () => {
  assert.equal(quantile([3, 1, 2], 0.5), 2)
  assert.equal(quantile([1, 3], 0.5), 2)
  assert.equal(quantile([5], 0.95), 5)
})
test('the random source repeats for the same seed', () => {
  assert.equal(randomFrom(7)(), randomFrom(7)())
  assert.notEqual(randomFrom(7)(), randomFrom(8)())
})
test('the range surrounds the average', () => {
  const range = averageWithRange([{ kg: 100, sd: 10 }, { kg: 300, sd: 10 }, { kg: 200, sd: 10 }])
  assert.equal(range.mean, 200)
  assert.ok(range.low < 200 && range.high > 200)
})
test('turns tonnes a year into kg an hour', () => assert.equal(kgPerHour(876), 100))
test('latestReport respects the year limit and skips zeros', () => {
  assert.equal(latestReport(dump(), 2022).year, 2022)
  assert.equal(latestReport(dump({ reports: [{ year: 2023, tonnes: 0 }] })), null)
})
test('a one-year dip in the report cannot create a gap', () => {
  const dipped = dump({ reports: [{ year: 2010, tonnes: 99999 }, { year: 2021, tonnes: 876 }, { year: 2022, tonnes: 876 }, { year: 2023, tonnes: 88 }] })
  const fair = fairReport(dipped)
  assert.equal(fair.usesAverage, true)
  assert.equal(Math.round(fair.tonnes), 613)
  assert.equal(fairReport(dump()).usesAverage, false)
  assert.equal(fairReport(dump({ reports: [] })), null)
  assert.ok(findGaps({ landfills: [dipped], plumes: fourDays(300), sources: [] })[0].times < 5)
})
test('flags a dump seen at ten times its report on four days', () => {
  const [gap] = findGaps({ landfills: [dump()], plumes: fourDays(1000), sources: [] })
  assert.equal(gap.times, 10)
  assert.equal(gap.bigGap, true)
  assert.equal(gap.hiddenKg, 900)
})
test('does not flag with only three days, or when the low end is weak', () => {
  assert.equal(isBigGap({ times: 10, lowTimes: 5, daysSeen: 3 }), false)
  assert.equal(isBigGap({ times: 10, lowTimes: 1.5, daysSeen: 9 }), false)
  assert.equal(isBigGap({ times: 4.9, lowTimes: 4, daysSeen: 9 }), false)
})
test('a big gap with two or three days goes on the other list, never both', () => {
  const gap = { times: 10, lowTimes: 5, daysSeen: 3 }
  assert.equal(needsAnotherLook(gap), true)
  assert.equal(needsAnotherLook({ ...gap, daysSeen: 1 }), false)
  assert.equal(needsAnotherLook({ ...gap, daysSeen: 4 }), false)
})
test('counts days where gas was seen without a number', () => {
  const [gap] = findGaps({ landfills: [dump()], plumes: [...fourDays(1000), plume('tan20240301t100000p0000-A', null)], sources: [] })
  assert.deepEqual([gap.daysSeen, gap.daysWithoutNumber], [4, 1])
})
test('adds up the reports of two dumps side by side', () => {
  const next = dump({ id: 2, name: 'Next Door', lat: 44.72 })
  const [gap] = findGaps({ landfills: [dump(), next], plumes: fourDays(1000), sources: [] })
  assert.equal(gap.times, 5)
  assert.deepEqual(gap.reported.sharedWith, ['Next Door'])
})
test('ignores old readings and gas from somewhere else', () => {
  const far = fourDays(1000).map((p) => ({ ...p, lat: 45 }))
  assert.equal(findGaps({ landfills: [dump()], plumes: [...far, ...fourDays(1000, 2021)], sources: [] }).length, 0)
})
test('a dump checked but never caught shows zero, not a gap', () => {
  const [gap] = findGaps({ landfills: [dump()], plumes: [], sources: [{ ...HOME, emptyLooks: ['tan20240102t100000p0000'] }] })
  assert.equal(gap.times, 0)
  assert.equal(gap.bigGap, false)
})
test('checks readings from the same year as the report', () => {
  const [gap] = findGaps({ landfills: [dump()], plumes: [...fourDays(1000), plume('tan20230505t100000p0000-A', 300)], sources: [] })
  assert.deepEqual(gap.sameYear, { days: 1, times: 3 })
})
test('the proof never peeks at readings published later', () => {
  const late = fourDays(1000).map((p) => ({ ...p, publishedAt: '2025-01-01' }))
  assert.equal(knownBefore({ plumes: late }, '2024-06-01').plumes.length, 0)
  assert.equal(rankOn({ landfills: [dump()], plumes: late, sources: [] }, 1, '2024-06-01').rank, null)
  assert.deepEqual(rankOn({ landfills: [dump()], plumes: fourDays(1000), sources: [] }, 1, '2024-06-01'), { day: '2024-06-01', judged: 1, rank: 1, times: 10, flagged: true })
})
test('the later check compares flags with readings taken afterwards', () => {
  const data = { landfills: [dump()], plumes: [...fourDays(1000), ...fourDays(600, 2025)], sources: [] }
  const [row] = laterCheck(data, '2024-06-01')
  assert.deepEqual([row.before, row.after, row.daysAfter], [10, 6, 4])
})
