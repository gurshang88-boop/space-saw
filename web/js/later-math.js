import { carsFor, visitsFor } from './words.js'

/** What waiting costs, if the leak stays the same size. No drawing here, so it can be tested. */
export const [NOW, LAST] = [2027, 2050]
const HOURS_A_YEAR = 8760
const KG_PER_TON = 1000
/** One cubic metre of methane weighs this many kilograms at room temperature. */
const KG_PER_M3 = 0.656

/** All the extra gas that gets out if nobody fixes the leak until a year starts. */
export function costOf(extraKg, year) {
  const years = Math.max(0, year - NOW)
  const kg = extraKg * HOURS_A_YEAR * years
  return { years, tons: kg / KG_PER_TON, ballM: Math.cbrt((3 * kg) / KG_PER_M3 / (4 * Math.PI)), carYears: carsFor(extraKg) * years, visits: visitsFor(extraKg) * years }
}
