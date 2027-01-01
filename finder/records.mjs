import { distanceKm } from './geo.mjs'

/** EPA's inspection list and its gas list are separate, so each landfill has to be matched by hand-checkable rules. */
export const SAME_PLACE_KM = 2
export const SAME_NAME_KM = 10
const SHORTEST_WORD = 3
const COMMON = new Set(('landfill landfills sanitary county city town waste management disposal recycling facility regional municipal solid inc llc ltd company corp corporation of the and at for center rdf lf '
  + 'environmental services service authority department dept public works systems system site area district division north south east west new republic allied usa msw sw swmf sdf complex park road rd street hwy highway station operations management wm bfi class subtitle recovery resource resources reclamation transfer sub region central').split(' '))
/** Plants that burn landfill gas for power sit next door and have their own records. */
const MAKES_POWER = /energy|power|electric|\blfg\b|\blfgte\b|renewable|ameresco|biogas|biofuel|generat|gas (plant|recovery|producers|company|to)|\bneo\b|gravel/i

export const wordsOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= SHORTEST_WORD && !COMMON.has(w))
const sharesWord = (a, b) => {
  const theirs = new Set(wordsOf(b))
  return wordsOf(a).some((w) => theirs.has(w))
}
const byChecks = (a, b) => Number(b.isLandfill) - Number(a.isLandfill) || b.checks - a.checks

/** The inspection record for a landfill, with how it was matched, or null when nothing fits safely. */
export function recordFor(landfill, records) {
  const landfills = records.filter((r) => !MAKES_POWER.test(r.name))
  // Next-door plants sometimes share the landfill's EPA number, so the number alone is not enough.
  const same = landfills.filter((r) => r.registryId && r.registryId === landfill.registryId && (r.isLandfill || sharesWord(landfill.name, r.name))).sort(byChecks)
  if (same.length) return { ...same[0], matchedBy: 'number' }
  const near = landfills.map((r) => ({ ...r, km: distanceKm(landfill, r) })).sort((a, b) => a.km - b.km)
  const named = near.filter((r) => r.km <= SAME_NAME_KM && sharesWord(landfill.name, r.name))
  if (named.length) return { ...named[0], matchedBy: 'name' }
  const placed = near.filter((r) => r.km <= SAME_PLACE_KM && r.isLandfill)
  return placed.length === 1 ? { ...placed[0], matchedBy: 'place' } : null
}
