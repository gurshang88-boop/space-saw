import { randomFrom } from '../stats.mjs'

/** Splits landfills into groups for testing. A whole state always lands in one group, so neighbors never leak into the test. */
function shuffle(list, random) {
  return list.map((item) => ({ item, at: random() })).sort((a, b) => a.at - b.at).map(({ item }) => item)
}

/** Gives back a group number for every landfill. Each state goes to whichever group is smallest so far. */
export function splitByState(states, groups, seed) {
  const order = shuffle([...new Set(states)].sort(), randomFrom(seed))
  const sizes = new Array(groups).fill(0)
  const groupOf = new Map(order.map((state) => {
    const smallest = sizes.indexOf(Math.min(...sizes))
    sizes[smallest] += states.filter((s) => s === state).length
    return [state, smallest]
  }))
  return states.map((state) => groupOf.get(state))
}

/** Places of the landfills inside and outside one group. */
export function sidesOf(groupOf, group) {
  const places = groupOf.map((_, i) => i)
  return { train: places.filter((i) => groupOf[i] !== group), test: places.filter((i) => groupOf[i] === group) }
}

/** The part of the data at these places. */
export const partOf = ({ rows, targets, weights, states }, places) => ({
  rows: places.map((i) => rows[i]), targets: places.map((i) => targets[i]), weights: places.map((i) => weights[i]), states: places.map((i) => states[i]),
})
