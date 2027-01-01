/**
 * Reports for a year EPA has not published. The Environmental Integrity Project got them from EPA through a records
 * request. They are shown next to the published ones and never change the main numbers, so everything big on screen
 * can still be checked on EPA's own site.
 */
const CO2_PER_METHANE = 28
const NUMBER = 'GHGRP ID'
const AMOUNT = 'Municipal Landfills'

const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0

/** Tons of methane for each landfill. The spreadsheet has it as tons of carbon dioxide. */
export function tonnesFrom(rows) {
  const found = rows.filter((row) => Number.isInteger(row[NUMBER]) && isAmount(row[AMOUNT]))
  if (!found.length) throw new Error('There are no landfills in the 2024 spreadsheet. Its columns may have changed.')
  return Object.fromEntries(found.map((row) => [row[NUMBER], Number((row[AMOUNT] / CO2_PER_METHANE).toFixed(2))]))
}

export const withNewer = (landfills, { year, tonnes }) => landfills.map((landfill) => (tonnes[landfill.id]
  ? { ...landfill, reports: [...landfill.reports, { year, tonnes: tonnes[landfill.id] }] }
  : landfill))

/** What a landfill reported for the newer year, or null when it is not in there. */
export const newerOf = (gap, year) => (gap?.reported.year === year ? { year, kg: Math.round(gap.reported.latestKg) } : null)

/** How many of the biggest gaps are still that big when the newer report is used instead. */
export function stillBig(before, after) {
  const big = new Set(after.filter((gap) => gap.bigGap).map((gap) => gap.id))
  return before.filter((gap) => gap.bigGap && big.has(gap.id)).length
}
