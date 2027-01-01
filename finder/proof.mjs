import { MIN_DAYS_SEEN, READINGS_SINCE } from './constants.mjs'
import { findGaps, isBigGap } from './gap.mjs'

/** Only what anyone could have downloaded before a given day. */
export const knownBefore = (data, day) => ({
  ...data, plumes: data.plumes.filter((p) => p.publishedAt !== null && p.publishedAt < day && p.date < day),
})

/** EPA put the 2023 reports out in October 2024. Before that, only the 2022 ones could be used. */
const NEW_REPORTS_OUT = '2024-11-01'
const newestReportOn = (day) => (day >= NEW_REPORTS_OUT ? 2023 : 2022)

/** The ranking exactly as it would have looked on a given day, among landfills measured often enough to judge. */
export const listOn = (data, day) => findGaps(knownBefore(data, day), { from: READINGS_SINCE, until: day, throughYear: newestReportOn(day) }).filter((g) => g.daysSeen >= MIN_DAYS_SEEN)

/** Where one landfill ranked on a given day. */
export function rankOn(data, id, day) {
  const judged = listOn(data, day)
  const at = judged.findIndex((g) => g.id === id)
  return { day, judged: judged.length, rank: at < 0 ? null : at + 1, times: judged[at]?.times ?? null, flagged: at >= 0 && isBigGap(judged[at]) }
}

/**
 * The fair test: flag landfills using only old readings, then look at readings taken afterwards.
 * If the flags were luck, the later readings would not back them up.
 */
export function laterCheck(data, day) {
  const flagged = findGaps(knownBefore(data, day), { until: day }).filter((g) => g.bigGap)
  const later = new Map(findGaps(data, { from: day }).map((g) => [g.id, g]))
  return flagged.filter((g) => later.has(g.id)).map((g) => ({
    id: g.id, name: g.name, state: g.state, before: g.times, after: later.get(g.id).times, daysAfter: later.get(g.id).daysChecked,
  }))
}
