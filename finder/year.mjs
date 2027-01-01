import { LETTERS, STEPS } from '../web/js/year-math.js'

/** Packs a year of hourly wind small enough to ship one for every landfill. */
const HOURS_A_DAY = 24
const FULL_TURN = 360
const daysIn = (year) => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000

const turnLetter = (from) => LETTERS[Math.round((from * STEPS) / FULL_TURN) % STEPS]
const speedLetter = (mph) => LETTERS[Math.min(STEPS - 1, Math.max(0, Math.round(mph)))]

export const isWholeYear = ({ time, wind_speed_10m: speeds, wind_direction_10m: turns }, year) => [time, speeds, turns].every((list) => list?.length === daysIn(year) * HOURS_A_DAY)

/** An hour with no reading counts as no wind, so it never adds to anyone's days. */
export function packYear({ time, wind_speed_10m: speeds, wind_direction_10m: turns }, year) {
  const isRead = (at) => Number.isFinite(speeds[at]) && Number.isFinite(turns[at])
  return { year, from: time.map((_, at) => (isRead(at) ? turnLetter(turns[at]) : LETTERS[0])).join(''), mph: time.map((_, at) => (isRead(at) ? speedLetter(speeds[at]) : LETTERS[0])).join('') }
}
