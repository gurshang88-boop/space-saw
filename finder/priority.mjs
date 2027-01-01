import { MIN_DAYS_SEEN } from './constants.mjs'

/** Gas over the reported amount, using the low end of the measurements so nobody is ranked up by one bad day. */
export const surelyOver = (landfill) => Math.max(0, landfill.seen.low - landfill.reported.kg)

/** Where an inspector should go first: the most extra gas next to the most people. */
export function inspectFirst(landfills, most = 10) {
  return landfills
    .filter((l) => l.daysSeen >= MIN_DAYS_SEEN && l.near && surelyOver(l) > 0)
    .map((l) => ({ id: l.id, over: surelyOver(l), people: l.near.people, score: surelyOver(l) * l.near.people }))
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
}
