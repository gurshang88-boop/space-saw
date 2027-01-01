/** Every rule the finder uses. The big gap rules were set before the final ranking was run. */
export const HOURS_PER_YEAR = 8760
export const KG_PER_TONNE = 1000

/** Only readings from this day on count, so an old leak that got fixed is not held against a landfill. */
export const READINGS_SINCE = '2023-01-01'

/**
 * A plume belongs to the nearest reporting landfill, if that landfill is this close to it.
 * EPA has two spots for most landfills, and either one counts. The second spot was added later, on December 25, 2026, because the first
 * one is wrong for 198 landfills and hid 44 that had been measured. No other rule changed.
 */
export const MATCH_KM = 2
/**
 * A landfill is judged by its latest report or its average over this many years, whichever is higher.
 * Added after a second check found one landfill whose 2023 report was a one-year dip. It only makes
 * the list harder to get on.
 */
export const REPORT_YEARS = 5

/** Landfills this close together are judged as one site, with their reports added up. */
export const SHARED_SITE_KM = 3

/** A big gap needs all three of these. */
export const MIN_DAYS_SEEN = 4
export const BIG_GAP_TIMES = 5
export const LOW_END_TIMES = 2

/**
 * Same gap, but too few measured days to be sure. This second list was added after seeing
 * the first ranking, so it is a to-do list for more passes, never a finding.
 */
export const MIN_DAYS_CLOSE = 2

/** The low and high ends of each average come from this many reshuffles. */
export const RESHUFFLES = 2000
export const LOW_QUANTILE = 0.05
export const HIGH_QUANTILE = 0.95
export const SEED = 20230718
