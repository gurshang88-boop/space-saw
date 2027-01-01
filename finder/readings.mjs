/**
 * Turns raw plumes into one honest number per day.
 * One "look" is one pass overhead. A look can catch several plumes, or none.
 */
const DATE_IN_NAME = /(20\d{2})(\d{2})(\d{2})t\d{6}/

/** "tan20261024t185621c84s4004-B" is plume B of look "tan20261024t185621c84s4004". */
export const lookOf = (plumeId) => plumeId.replace(/-[^-]*$/, '')

export function dateOf(look) {
  const found = DATE_IN_NAME.exec(look)
  return found ? `${found[1]}-${found[2]}-${found[3]}` : null
}

/** Adds up the plumes caught in each look. A look with no usable number keeps kg null. */
export function looksFrom(plumes, emptyLooks = []) {
  const caught = Map.groupBy(plumes, (p) => lookOf(p.id))
  const seen = [...caught].map(([look, group]) => {
    const measured = group.filter((p) => p.kg !== null)
    return {
      look, date: group[0].date, seen: true,
      kg: measured.length ? measured.reduce((sum, p) => sum + p.kg, 0) : null,
      sd: Math.hypot(...measured.map((p) => p.sd ?? 0)),
    }
  })
  const empty = [...new Set(emptyLooks)].filter((look) => !caught.has(look) && dateOf(look))
    .map((look) => ({ look, date: dateOf(look), seen: false, kg: 0, sd: 0 }))
  return [...seen, ...empty]
}

/**
 * Averages the looks of each day. Looks that saw nothing count as zero. If the only gas seen
 * that day has no published amount, the day is left out, because zero would be wrong.
 */
export function dailyReadings(looks, { from = '', until = '9999' } = {}) {
  const inRange = looks.filter((l) => l.date >= from && l.date < until)
  return [...Map.groupBy(inRange, (l) => l.date)]
    .map(([date, group]) => {
      const measured = group.filter((l) => l.kg !== null)
      const isUnknown = group.some((l) => l.kg === null) && !measured.some((l) => l.seen)
      if (isUnknown) return null
      return {
        date,
        kg: measured.reduce((sum, l) => sum + l.kg, 0) / measured.length,
        sd: Math.hypot(...measured.map((l) => l.sd)) / measured.length,
        seen: measured.some((l) => l.seen),
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))
}
