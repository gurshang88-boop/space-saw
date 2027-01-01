/** What the satellite says about each landfill, and how often it is wrong about spots with none. */
const SURE = 3
/** The first false alarm test, with 800 spots that were farther from towns than landfills are. Both tests are added up on screen, so the better one is never shown alone. */
const FIRST_TEST = { spots: 756, clear: 3 }
const ALL = 100

const isSure = ({ value, error }) => value !== null && value / error >= SURE
/** Both ways of working it out have to be at least 3 times their own error. This was decided before the empty spots were looked at. */
export const isClear = ({ followed, followedAlone }) => isSure(followed) && isSure(followedAlone)

const share = (list) => ({ spots: list.length, clear: list.filter(isClear).length, percent: Number(((ALL * list.filter(isClear).length) / list.length).toFixed(1)) })

/** rows come from estimate.mjs. groups names the lists to count, each one a test on a landfill number. */
export function resultOf(rows, { from, to, groups }) {
  const known = rows.filter((r) => r.followedAlone.value !== null)
  const [landfills, empty] = [known.filter((r) => !groups.empty(r.id)), known.filter((r) => groups.empty(r.id))]
  const { empty: _, ...others } = groups
  return {
    from, to,
    fooled: { spots: empty.length + FIRST_TEST.spots, times: share(empty).clear + FIRST_TEST.clear },
    counts: { empty: share(empty), landfills: share(landfills), ...Object.fromEntries(Object.entries(others).map(([name, test]) => [name, share(landfills.filter((r) => test(r.id)))])) },
    landfills: Object.fromEntries(landfills.map((r) => [r.id, { kg: Math.round(r.followedAlone.value), give: Math.round(r.followedAlone.error), clear: isClear(r) }])),
  }
}
