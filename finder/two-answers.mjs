import { kgPerHour } from './gap.mjs'

/**
 * The EPA has landfills with gas wells work out their leak two ways and pick one to report.
 * This splits the measured landfills by which one they picked, and compares each side with what was measured.
 */
const average = (list, read) => list.reduce((all, one) => all + read(one), 0) / list.length

const sideOf = (landfills) => (landfills.length
  ? { count: landfills.length, reported: Math.round(average(landfills, (l) => l.reported.kg)), measured: Math.round(average(landfills, (l) => l.seen.kg)) }
  : null)

export const pickedLower = ({ answers }) => Boolean(answers) && answers.chosen < answers.other
export const pickedHigher = ({ answers }) => Boolean(answers) && answers.chosen > answers.other

/**
 * The same question for landfills we have no plane or satellite measurement of, asked of a second satellite that had no part in finding this.
 * looked holds the ids of the ones that were checked. second is what the satellite says about each id.
 */
export const neverLooked = (landfills, looked, second) => landfills
  .filter((l) => l.answers && !looked.has(l.id) && Number.isFinite(second[l.id]?.kg))
  .map((l) => ({ state: l.state, answers: l.answers, reported: { kg: kgPerHour(l.answers.chosen) }, seen: { kg: second[l.id].kg } }))

/** Averages in kilograms an hour. A side is null when nobody is on it. */
export const splitByPick = (landfills) => ({ lower: sideOf(landfills.filter(pickedLower)), higher: sideOf(landfills.filter(pickedHigher)) })
export const timesFor = ({ reported, measured }) => measured / reported
