import { distanceKm } from './geo.mjs'

/** Who lives near a landfill, added up one census block at a time. A block counts when its middle point is this close. */
export const MILES = 3
const KM_PER_MILE = 1.609344
export const NEAR_KM = MILES * KM_PER_MILE
/** CDC leaves out a few tiny places. Past this point too much is missing to give a number at all. */
export const LEAST_COVERED = 0.95

/** Map squares this many degrees wide are always bigger than 3 miles, so looking one square over finds everything. */
const SQUARE = 0.25
const ONE_OVER = [-1, 0, 1]
const AROUND = ONE_OVER.flatMap((up) => ONE_OVER.map((over) => [up, over]))
const PERCENT = 100
const TRACT_DIGITS = 11
/** Connecticut swapped its counties for regions in 2022, so CDC and the 2020 Census only agree on the end of the code. */
const CONNECTICUT = '09'
const COUNTY_END = 5

const total = (values) => values.reduce((sum, v) => sum + v, 0)
const round = (value, digits) => Number(value.toFixed(digits))
const squareOf = ({ lat, lon }, up = 0, over = 0) => `${Math.floor(lat / SQUARE) + up},${Math.floor(lon / SQUARE) + over}`

/** Gives back a function that names every landfill near a point. Millions of blocks go through it, so it only measures to the few close by. */
export function nearFinder(landfills) {
  const squares = Map.groupBy(landfills.flatMap((l) => AROUND.map(([up, over]) => ({ square: squareOf(l, up, over), l }))), (e) => e.square)
  return (spot) => (squares.get(squareOf(spot)) ?? []).filter(({ l }) => distanceKm(l, spot) <= NEAR_KM).map(({ l }) => l.id)
}

/** A tract code both the 2020 Census and CDC agree on. Block codes start with their tract code. */
export function tractOf(code) {
  const tract = String(code).slice(0, TRACT_DIGITS)
  return tract.startsWith(CONNECTICUT) ? CONNECTICUT + tract.slice(COUNTY_END) : tract
}

/** Hands each landfill its own list of blocks. Landfills with nobody near them get an empty list. */
export function blocksByLandfill(landfills, blocks) {
  const lists = Map.groupBy(blocks.flatMap((block) => block.near.map((id) => ({ id, block }))), (e) => e.id)
  return new Map(landfills.map(({ id }) => [id, (lists.get(id) ?? []).map((e) => e.block)]))
}

/** Landfills close together share neighbors. This keeps each block once. */
export const onlyOnce = (blocks) => [...new Map(blocks.map((b) => [b.id, b])).values()]

/**
 * People, kids and adults with asthma in a list of blocks. Rates maps a tract to the percent of its adults with asthma.
 * Adults with no CDC rate are left out of the asthma count, and "covered" is the share that had one.
 */
export function addUp(blocks, rates) {
  const [people, adults] = [total(blocks.map((b) => b.people)), total(blocks.map((b) => b.adults))]
  const known = blocks.filter((b) => rates.has(tractOf(b.id)))
  const knownAdults = total(known.map((b) => b.adults))
  const covered = adults ? knownAdults / adults : 0
  const asthma = total(known.map((b) => (b.adults * rates.get(tractOf(b.id))) / PERCENT))
  const isEnough = knownAdults > 0 && covered >= LEAST_COVERED
  return {
    people, kids: people - adults, adults, covered: round(covered, 3),
    asthma: isEnough ? Math.round(asthma) : null, rate: isEnough ? round((asthma / knownAdults) * PERCENT, 1) : null,
  }
}

/** The share of all adults with asthma across many tracts, with big tracts counting more than small ones. */
export function averageRate(tracts) {
  const known = tracts.filter((t) => t.rate !== null && t.adults > 0)
  const adults = total(known.map((t) => t.adults))
  return adults ? round(total(known.map((t) => t.rate * t.adults)) / adults, 1) : null
}
