import { BIG_GAP_TIMES, HOURS_PER_YEAR, KG_PER_TONNE, LOW_END_TIMES, MIN_DAYS_CLOSE, MIN_DAYS_SEEN, READINGS_SINCE, REPORT_YEARS } from './constants.mjs'
import { matchToLandfills, neighborsOf } from './match.mjs'
import { dailyReadings, looksFrom } from './readings.mjs'
import { averageWithRange, mean } from './stats.mjs'

export const kgPerHour = (tonnesPerYear) => (tonnesPerYear * KG_PER_TONNE) / HOURS_PER_YEAR

/** The newest report a landfill had filed, up to a given year. */
export function latestReport(landfill, throughYear = Infinity) {
  const filed = landfill.reports.filter((r) => r.year <= throughYear && r.tonnes > 0)
  return filed.length ? filed.reduce((a, b) => (b.year > a.year ? b : a)) : null
}

/** The kinder of two numbers: the latest report, or the average of recent years. */
export function fairReport(landfill, throughYear = Infinity) {
  const latest = latestReport(landfill, throughYear)
  if (!latest) return null
  const recent = landfill.reports.filter((r) => r.year <= latest.year && r.year > latest.year - REPORT_YEARS && r.tonnes > 0)
  const average = mean(recent.map((r) => r.tonnes))
  const usesAverage = average > latest.tonnes
  return { year: latest.year, firstYear: Math.min(...recent.map((r) => r.year)), latest: latest.tonnes, tonnes: usesAverage ? average : latest.tonnes, usesAverage }
}

/** Two landfills side by side are judged against both reports added together. */
function reportedAt(landfill, landfills, throughYear) {
  const own = fairReport(landfill, throughYear)
  if (!own) return null
  const neighbors = neighborsOf(landfill, landfills)
  const extra = neighbors.map((n) => fairReport(n, own.year)?.tonnes ?? 0).reduce((a, b) => a + b, 0)
  return { ...own, kg: kgPerHour(own.tonnes + extra), latestKg: kgPerHour(own.latest + extra), sharedWith: neighbors.map((n) => n.name) }
}

const isFarAbove = ({ times, lowTimes }) => times >= BIG_GAP_TIMES && lowTimes >= LOW_END_TIMES

export const isBigGap = (gap) => isFarAbove(gap) && gap.daysSeen >= MIN_DAYS_SEEN

/** Looks just as bad, but needs another pass overhead before anyone should lean on it. */
export const needsAnotherLook = (gap) => isFarAbove(gap) && gap.daysSeen >= MIN_DAYS_CLOSE && gap.daysSeen < MIN_DAYS_SEEN

/** Days gas was seen but no amount was published for any of it. */
const daysWithoutNumber = (looks, days, { from, until }) => {
  const measured = new Set(days.map((d) => d.date))
  return new Set(looks.filter((l) => l.seen && l.date >= from && l.date < until && !measured.has(l.date)).map((l) => l.date)).size
}

/** Same-year check: readings from the report's own year against that report. */
function sameYear(days, reported) {
  const matching = days.filter((d) => d.date.startsWith(String(reported.year)))
  return matching.length ? { days: matching.length, times: mean(matching.map((d) => d.kg)) / reported.latestKg } : null
}

function compare({ landfill, plumes, emptyLooks }, landfills, { from, until, throughYear }) {
  const reported = reportedAt(landfill, landfills, throughYear)
  const looks = looksFrom(plumes, emptyLooks)
  const days = dailyReadings(looks, { from, until })
  if (!reported || !days.length) return null
  const seen = averageWithRange(days)
  const gap = {
    times: seen.mean / reported.kg, lowTimes: seen.low / reported.kg,
    hiddenKg: seen.mean - reported.kg, daysSeen: days.filter((d) => d.seen).length, daysChecked: days.length,
    daysWithoutNumber: daysWithoutNumber(looks, days, { from, until }),
  }
  const { reports, spots, ...place } = landfill
  return { ...place, reported, seen, ...gap, bigGap: isBigGap(gap), anotherLook: needsAnotherLook(gap), sameYear: sameYear(days, reported), days }
}

/** Compares every landfill that has been checked from above. Biggest gap first. */
export function findGaps(data, { from = READINGS_SINCE, until = '9999', throughYear = Infinity } = {}) {
  return matchToLandfills(data)
    .map((match) => compare(match, data.landfills, { from, until, throughYear }))
    .filter(Boolean)
    .sort((a, b) => b.times - a.times)
}
