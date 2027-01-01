/** A whole year of wind, hour by hour. No drawing here, so it can be tested. */
import { metresFrom } from './gas-math.js'
import { TOO_LIGHT, isInPath, towardOf } from './wind-math.js'

/** Direction and speed are each kept as one letter, so a year for one landfill is only about 17 KB. */
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
export const STEPS = LETTERS.length
const HOURS_A_DAY = 24
const FULL_TURN = 360
/** How far to each side one hour of wind counts, in steps. It is the same slice the rest of the app uses. */
const SIDE = STEPS / 16
/** The paint fades out over the last bit, so it has no hard edge. */
const EDGE = 0.08
const VALUE = new Map([...LETTERS].map((letter, at) => [letter, at]))

/** Back to hours: where the wind came from, how fast, and which day and hour of the year it was. */
export const unpackYear = ({ from, mph }) => Array.from(from, (letter, at) => ({ from: (VALUE.get(letter) * FULL_TURN) / STEPS, mph: VALUE.get(mph[at]), day: Math.floor(at / HOURS_A_DAY), hour: at % HOURS_A_DAY }))

/** The year starts on a Wednesday. 0 is Sunday. */
const FIRST_WEEKDAY = 3
const [SUNDAY, SATURDAY, DAYS_A_WEEK] = [0, 6, 7]
/** School is out in July and August, and on weekends. Holidays are not taken out. */
const SUMMER = { from: 181, to: 243 }
const SCHOOL_HOURS = { from: 8, to: 15 }
const MONTH_ENDS = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365]
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const DAYS = 365

export const monthOfDay = (day) => MONTHS[MONTH_ENDS.findIndex((end) => day < end)] ?? MONTHS.at(-1)
export function isSchoolDay(day) {
  const weekday = (FIRST_WEEKDAY + day) % DAYS_A_WEEK
  return weekday !== SUNDAY && weekday !== SATURDAY && !(day >= SUMMER.from && day < SUMMER.to)
}
const isSchoolHour = ({ day, hour }) => isSchoolDay(day) && hour >= SCHOOL_HOURS.from && hour < SCHOOL_HOURS.to

/** The school days when the wind blew from the landfill toward a place for at least one hour while kids were there. */
export function daysToward(landfill, place, hours) {
  const spot = metresFrom(landfill, [place.lon, place.lat])
  const isHit = Array.from({ length: DAYS }, () => false)
  hours.forEach((hour) => { if (hour.mph >= TOO_LIGHT && isSchoolHour(hour) && isInPath(spot, towardOf(hour.from))) isHit[hour.day] = true })
  return isHit
}
export const schoolDays = () => Array.from({ length: DAYS }, (_, day) => isSchoolDay(day)).filter(Boolean).length

/** Hours the wind blew each way, day by day, so a year can be played by adding days up. */
export const waysByDay = (hours) => hours.reduce((days, { from, mph, day }) => {
  if (mph >= TOO_LIGHT && days[day]) days[day][Math.round((from * STEPS) / FULL_TURN) % STEPS] += 1
  return days
}, Array.from({ length: DAYS }, () => new Float32Array(STEPS)))

/** For each spot on a square of ground: which way it is from the middle, in steps, and how much paint it can get. */
export function spotsAround(across, half) {
  return Array.from({ length: across ** 2 }, (_, at) => {
    const [east, north] = [at % across, Math.floor(at / across)].map((n) => ((n + 0.5) / across - 0.5) * 2 * half)
    const far = Math.hypot(east, north)
    // Wind named for where it comes from carries air the opposite way, so the spot is matched to the wind from behind the landfill.
    const from = (Math.atan2(-east, -north) / (2 * Math.PI) + 1) % 1
    return { way: from * STEPS, most: Math.min(1, Math.max(0, (half - far) / (half * EDGE))) }
  })
}
/** Adds up the hours that carried air over each spot, as a share of the busiest spot in the whole year. */
export function paintOf(ways, spots, most) {
  const wide = Float32Array.from({ length: STEPS }, (_, at) => {
    let sum = 0
    for (let n = -SIDE; n <= SIDE; n += 1) sum += ways[(at + n + STEPS) % STEPS]
    return sum
  })
  return Float32Array.from(spots, ({ way, most: cap }) => {
    const [low, part] = [Math.floor(way) % STEPS, way % 1]
    return (cap * (wide[low] * (1 - part) + wide[(low + 1) % STEPS] * part)) / most
  })
}
/** The most hours any one spot gets in the whole year. */
export const busiest = (ways) => ways.reduce((most, _, at) => Math.max(most, Array.from({ length: SIDE * 2 + 1 }, (_, n) => ways[(at + n - SIDE + STEPS) % STEPS]).reduce((a, b) => a + b, 0)), 1)
export const addWays = (total, day) => total.map((hours, at) => hours + day[at])

/** The usual wind speed in school hours when it blows from the landfill toward a place. Null when it never does. */
export function usualWind(landfill, place, hours) {
  const spot = metresFrom(landfill, [place.lon, place.lat])
  const speeds = hours.filter((hour) => hour.mph >= TOO_LIGHT && isSchoolHour(hour) && isInPath(spot, towardOf(hour.from))).map(({ mph }) => mph).sort((a, b) => a - b)
  return speeds.length ? speeds[Math.floor(speeds.length / 2)] : null
}
