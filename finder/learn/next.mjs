import { alsoSeen } from '../second.mjs'
import { INPUTS } from './inputs.mjs'
import { guessFrom } from './choose.mjs'
import { isNearAny } from './points.mjs'
import { reasonsFor } from './reasons.mjs'
import { pushesOf } from './ridge.mjs'
import { learnUsual } from './unlike.mjs'

/** Guesses for landfills nobody has measured, and the short list of where to look next. */

/** Any reading closer than this could be this landfill's, so it does not count as never measured. */
export const NOBODY_KM = 5
const SHOWN = 60
/** A guess is only good to about two digits. */
const DIGITS = 2
const rough = (kg) => Number(kg.toPrecision(DIGITS))

/** The pushes in the order of INPUTS, with zero for inputs the model does not use. */
function allPushes({ model, set }, row) {
  const pushes = pushesOf(model, set.places.map((p) => row[p]))
  return INPUTS.map((_, i) => (set.places.includes(i) ? pushes[set.places.indexOf(i)] : 0))
}

/**
 * A guess for every landfill in the table, highest first. The reasons say what sets it apart from the middle landfill
 * that reports, so typical holds the middle of each input and marks holds what it takes to stand out.
 */
export function guessAll(learned, table, learnedRows, { readings, typical, marks }) {
  const part = (row) => learned.set.places.map((p) => row[p])
  const { isUnlike } = learnUsual(learnedRows.map(part), learned.model.scale)
  const usual = allPushes(learned, typical)
  return table.map(({ id, landfill, row }) => {
    const level = guessFrom(learned, row)
    return {
      id, landfill, kg: Math.exp(level), low: Math.exp(level + learned.range.low), high: Math.exp(level + learned.range.high),
      isUnlike: isUnlike(part(row)), isMeasured: (landfill.spots ?? [landfill]).some((place) => isNearAny(place, readings, NOBODY_KM)),
      why: reasonsFor(row, allPushes(learned, row).map((push, i) => push - usual[i]), marks),
    }
  }).sort((a, b) => b.kg - a.kg)
}

/** Never measured, and close enough to what the model knows. */
export const canList = (guess) => !guess.isMeasured && !guess.isUnlike

function forPage(g, describe, people, second, landfills) {
  const near = people[g.id]?.people
  return {
    id: g.id, ...describe(g.landfill), lat: g.landfill.lat, lon: g.landfill.lon,
    ...(g.isUnlike ? {} : { guess: rough(g.kg), low: rough(g.low), high: rough(g.high), why: g.why }), ...(near === undefined ? {} : { people: near }), ...alsoSeen(second[g.id], g.landfill, landfills),
  }
}

/** The short list for the page. describe gives the name, town and reported gas of a landfill. */
export const shortList = (guesses, describe, people = {}, second = {}, landfills = []) => guesses.filter(canList).slice(0, SHOWN).map((g) => forPage(g, describe, people, second, landfills))

/** Every landfill with no public measurement, for people who live near one. The ones the model knows too little about get no guess. */
export const everyOther = (guesses, describe, people = {}, second = {}, landfills = []) => guesses.filter((g) => !g.isMeasured).map((g) => forPage(g, describe, people, second, landfills))
