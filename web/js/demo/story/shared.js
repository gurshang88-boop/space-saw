import { number } from '../../words.js'

/** Things more than one part of the demo needs. */
export const COFFIN_BUTTE = 1007054
const MILLION = 1_000_000
/** "18.6 million" is easier to say than every digit. */
export const millions = (value) => `${(value / MILLION).toFixed(1)} million`
export const counted = (to, format = number) => ({ to, format })
export const percent = (value) => `${Math.round(value)}%`
export const byId = (landfills, id) => landfills.find((l) => l.id === id)

/** Shorter ways to write one strip. */
export const huge = (text, look) => ({ text, size: 'huge', look })
export const tall = (text, look) => ({ text, size: 'tall', look })
export const big = (text, look) => ({ text, size: 'big', look })
export const small = (text, look) => ({ text, size: 'small', look })
