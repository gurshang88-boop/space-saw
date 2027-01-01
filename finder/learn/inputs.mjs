import { HOURS_PER_YEAR, KG_PER_TONNE } from '../constants.mjs'

/**
 * What the computer may look at before it guesses. Nothing here comes from the measuring: not the days,
 * not where the gas was seen, not even whether anyone looked.
 *
 * The ground columns in data/features.json are left out on purpose. They are read at the spot in the gas report, and that spot
 * is wrong for many landfills nobody has measured. It is never wrong for the measured ones, because the gas had to be found there.
 * So a test would never notice, and a landfill with a wrong spot would get a wrong guess.
 */
const KG_PER_HOUR = KG_PER_TONNE / HOURS_PER_YEAR
const KEPT_BY_SOIL = 0.1
const OLDEST = 1930
const NEWEST = 2023
const MOST_CHANGE = 1

const isMissing = (value) => value === null || value === undefined || Number.isNaN(value)
/** Big numbers are squeezed, so 100 to 200 counts the same as 1,000 to 2,000. */
const squeeze = (value) => (isMissing(value) ? null : Math.log1p(Math.max(0, value)))
const between = (value, low, high) => (isMissing(value) ? null : Math.min(high, Math.max(low, value)))
const kg = (tonnes) => (isMissing(tonnes) ? null : tonnes * KG_PER_HOUR)
const made = ({ site }) => kg(site.annual_modeled_ch4_generation)
/** A landfill with no gas collection catches nothing, so zero is true for it. */
const caught = ({ pipes }) => kg(pipes?.annual_qty_recoverd_ch4_eq_hh4 ?? 0)
/** EPA takes a tenth off for the gas that soil eats. */
const madeLessSoil = ({ site, pipes }) => kg(pipes?.equation_hh5_result ?? site.annual_modeled_ch4_generation * (1 - KEPT_BY_SOIL))

/** Kinds of inputs, in the order they get added. */
export const KINDS = ['reports', 'epa', 'weather', 'people', 'more']

const input = (kind) => (name, says, read) => ({ name, kind, says, read })
const [reports, epa, weather, people, more] = KINDS.map(input)

export const INPUTS = [
  reports('reported', 'Newest reported gas', ({ own }) => squeeze(own.reportedKg)),
  reports('average', 'Average reported gas', ({ own }) => squeeze(own.averageKg)),
  reports('higher', 'Higher of its two EPA answers', ({ own }) => squeeze(own.higherKg)),
  epa('made', 'Gas its trash makes, by EPA formula', (all) => squeeze(made(all))),
  epa('madeLessSoil', 'Gas its trash makes, less what soil eats', (all) => squeeze(madeLessSoil(all))),
  epa('notCaught', 'Gas made and not caught by the wells', (all) => squeeze(made(all) - caught(all))),
  epa('caught', 'Gas caught by the wells', (all) => squeeze(caught(all))),
  epa('flow', 'Gas flow in the pipes', ({ pipes }) => squeeze(pipes?.annual_landfill_gas_flow ?? 0)),
  epa('wells', 'Gas wells', ({ pipes }) => squeeze(pipes?.number_of_wells ?? 0)),
  epa('area', 'Area with trash', ({ site }) => squeeze(site.lndfil_surface_containing_wste)),
  epa('isOpen', 'Still open', ({ site }) => Number(site.is_landfill_open === 'Y')),
  epa('trashPerYear', 'Trash taken in per year', ({ listed }) => squeeze(listed?.trashPerYear)),
  epa('trashHeld', 'Trash in the landfill', ({ listed }) => squeeze(listed?.trashHeld)),
  weather('rain', 'Usual rain', ({ own }) => own.rainInches),
  weather('heat', 'Usual temperature', ({ own }) => own.tempF),
  people('peopleWide', 'People within 60 km', ({ own }) => squeeze(own.people60km)),
  people('peopleClosest', 'People who have no closer landfill', ({ own }) => squeeze(own.peopleClosest)),
  more('trend', 'How fast its report goes up', ({ own }) => between(own.trend, -MOST_CHANGE, MOST_CHANGE)),
  more('jumps', 'How much its report jumps around', ({ own }) => between(own.jumps, 0, MOST_CHANGE * 2)),
  more('isPublic', 'Owned by a city, county or state', ({ own }) => own.publicOwner),
  more('landfillsNear', 'Other landfills within 50 km', ({ own }) => own.landfillsNear),
  more('opened', 'Year it opened', ({ site }) => between(site.first_yr_lndfil_accepted_waste, OLDEST, NEWEST)),
  more('space', 'How much it is allowed to hold', ({ site }) => squeeze(site.landfill_capacity)),
]

/** Places in INPUTS used by each choice: reports alone, then reports and EPA numbers, and so on until everything is in. */
export const SETS = KINDS.map((kind, last) => ({
  name: kind, places: INPUTS.flatMap((i, at) => (KINDS.indexOf(i.kind) <= last ? [at] : [])),
}))

/** One landfill as a list of numbers, in the order of INPUTS. A missing number is null. */
export const numbersOf = (all) => INPUTS.map(({ read }) => {
  const value = read(all)
  return isMissing(value) ? null : value
})

const sumKnown = (values) => {
  const known = values.filter((v) => typeof v === 'number')
  return known.length ? known.reduce((a, b) => a + b, 0) : null
}

/** EPA's landfill list can hold several parts of one landfill, so they are added up by its reporting number. */
export function addUpListed(rows) {
  const byId = Map.groupBy(rows.filter((r) => typeof r['GHGRP ID'] === 'number'), (r) => r['GHGRP ID'])
  return new Map([...byId].map(([id, parts]) => [id, {
    trashPerYear: sumKnown(parts.map((p) => p['Annual Waste Acceptance Rate (tons per year)'])),
    trashHeld: sumKnown(parts.map((p) => p['Waste in Place (tons)'])),
    spots: parts.filter((p) => p.Latitude && p.Longitude).map((p) => ({ lat: p.Latitude, lon: p.Longitude })),
  }]))
}
