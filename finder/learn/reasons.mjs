import { INPUTS } from './inputs.mjs'

/**
 * Up to three plain reasons for a guess. A reason is only said when both are true: it really pushed this guess up,
 * and the landfill really stands out for it among all the landfills that report.
 */
const MOST_REASONS = 3
/** Pushes the guess up by at least about 5 percent. */
const LEAST_PUSH = Math.log(1.05)
/** Stands out means more than three quarters of all reporting landfills. */
export const STANDS_OUT = 0.75
const DOUBLE = Math.log(2)

const TOPICS = [
  {
    inputs: ['reported', 'average', 'higher'],
    say({ stands, value }) {
      if (!stands('higher')) return null
      const shown = Math.max(value('reported'), value('average'))
      return value('higher') - shown >= DOUBLE ? 'EPA’s other way of counting gives it a much higher number' : 'Its numbers at EPA are already high'
    },
  },
  { inputs: ['made', 'madeLessSoil', 'notCaught', 'caught', 'flow', 'wells'], say: ({ stands }) => (stands('made') ? 'Its trash makes a lot of gas, going by EPA’s formula' : null) },
  {
    inputs: ['trashPerYear', 'trashHeld'],
    say({ stands }) {
      if (stands('trashPerYear')) return 'Has taken in a lot of trash every year'
      return stands('trashHeld') ? 'Holds a lot of trash' : null
    },
  },
  { inputs: ['rain'], say: ({ stands }) => (stands('rain') ? 'Rainy place, so trash rots faster' : null) },
  { inputs: ['heat'], say: ({ stands }) => (stands('heat') ? 'Warm place, so trash rots faster' : null) },
  { inputs: ['peopleWide', 'peopleClosest'], say: ({ stands }) => (stands('peopleWide') ? 'A lot of people live around it, so there is a lot of trash' : null) },
]

const placeOf = new Map(INPUTS.map(({ name }, i) => [name, i]))

/** pushes and row are both in the order of INPUTS, and pushes say how far each input moved the guess from the middle landfill. highMarks holds the "stands out" mark of each input. Strongest reason first. */
export function reasonsFor(row, pushes, highMarks) {
  const value = (name) => row[placeOf.get(name)] ?? 0
  const stands = (name) => value(name) > highMarks[placeOf.get(name)]
  return TOPICS
    .map(({ inputs, say }) => ({ push: inputs.reduce((sum, name) => sum + pushes[placeOf.get(name)], 0), text: say({ stands, value }) }))
    .filter(({ push, text }) => text && push >= LEAST_PUSH)
    .sort((a, b) => b.push - a.push)
    .slice(0, MOST_REASONS)
    .map(({ text }) => text)
}
