import { load, loadLandfills } from '../files.mjs'

/** Where to look: every reporting landfill, and just as important, spots with no landfill, to see how often the satellite is fooled. */
const FIRST_EMPTY_ID = 9_000_000
export const emptyId = (at) => FIRST_EMPTY_ID + at
export const isEmptySpot = (id) => id >= FIRST_EMPTY_ID

/** The empty spots are chosen once, by empty-spots.mjs, and saved. */
export async function loadPlaces() {
  const [landfills, empty] = await Promise.all([loadLandfills(), load('data/empty-spots.json')])
  return [...landfills, ...empty]
}
