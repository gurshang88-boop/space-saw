/** Turns outside data into the few fields we trust. Anything malformed is dropped, not guessed. */
const finite = (value) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value))
const validPoint = (lat, lon) => lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
const SAME = 0.01
const KEEP_UPPER = new Set(['LLC', 'WM', 'II', 'III', 'IV', 'BFI', 'ADS', 'ETC', 'IESI', 'USA', 'MSW', 'NW', 'NE', 'SW', 'SE', 'RDF', 'CID'])
const KEEP_LOWER = new Set(['of', 'and', 'the', 'at', 'for'])

/** EPA cuts long names short and shortens some words. */
const spellOut = (name) => name.replace(/\bldfl\b/g, 'landfill').replace(/ roa$/, ' road').replace(/,? (incorporated|inc)\.?$/, '')

export function tidyName(raw) {
  return spellOut(String(raw ?? '').trim().toLowerCase()).split(/\s+/).map((word, i) => {
    const bare = word.replace(/[^a-z0-9]/g, '')
    if (KEEP_UPPER.has(bare.toUpperCase())) return word.toUpperCase()
    if (i > 0 && KEEP_LOWER.has(bare)) return word
    return word.replace(/(^|[-/(.&])([a-z])/g, (_, edge, letter) => edge + letter.toUpperCase())
  }).join(' ')
}

export function shapePlume(item) {
  const [lon, lat] = (item?.geometry_json?.coordinates ?? []).map(finite)
  const usable = item?.plume_id && item.scene_timestamp && validPoint(lat ?? null, lon ?? null)
  if (!usable) return null
  // Carbon Mapper sometimes sees gas but withholds the amount. That still counts as seen, with no number.
  const kg = item.hide_emission ? null : finite(item.emission_auto)
  return {
    id: item.plume_id, date: item.scene_timestamp.slice(0, 10), publishedAt: item.published_at?.slice(0, 10) ?? null, lat, lon,
    kg: kg !== null && kg > 0 ? kg : null, sd: finite(item.emission_uncertainty_auto), platform: item.platform ?? '',
  }
}

export function shapeSource(feature) {
  const [lon, lat] = (feature?.geometry?.coordinates ?? []).map(finite)
  if (!validPoint(lat ?? null, lon ?? null)) return null
  return { lat, lon, emptyLooks: feature.properties?.null_detect_scene_names ?? [] }
}

/**
 * EPA has landfills with gas pipes work out their leak two ways and report the one that "best represents"
 * the landfill (40 CFR 98.346). Returns both, or null when the rule left them no choice.
 */
export function twoAnswers(rows, reportedTonnes) {
  if (rows.length !== 1) return null
  const [six, eight, input, recovered] = ['equation_hh6_result', 'equation_hh8_result', 'ch4_gen_input_to_equation_hh6', 'annual_qty_recoverd_ch4_eq_hh4'].map((key) => finite(rows[0][key]))
  const hadNoChoice = input !== null && recovered !== null && Math.abs(input - recovered) <= SAME * recovered
  if (six === null || eight === null || hadNoChoice) return null
  const isReported = (answer) => Math.abs(answer - reportedTonnes) <= SAME * Math.max(reportedTonnes, 1)
  if (isReported(six) === isReported(eight)) return null
  return isReported(six) ? { chosen: six, other: eight } : { chosen: eight, other: six }
}

export function shapeLandfills(facilities, reports, gasSystems = []) {
  const systemsOf = Map.groupBy(gasSystems, (r) => r.facility_id)
  const reportsOf = Map.groupBy(reports, (r) => r.facility_id)
  return facilities.map((f) => {
    const lat = finite(f.latitude)
    const lon = finite(f.longitude)
    if (!validPoint(lat, lon)) return null
    const filed = (reportsOf.get(f.facility_id) ?? []).filter((r) => r.ghg_name === 'METHANE' && finite(r.ghg_quantity) !== null)
      .map((r) => ({ year: r.reporting_year, tonnes: Number(r.ghg_quantity) })).sort((a, b) => a.year - b.year)
    return {
      id: f.facility_id, name: tidyName(f.facility_name), city: tidyName(f.city), state: f.state, lat, lon,
      owner: tidyName(String(f.parent_company ?? '').replace(/\s*\([\d.]+%\).*$/, '')), registryId: f.frs_id ?? null,
      reports: filed, answers: twoAnswers(systemsOf.get(f.facility_id) ?? [], filed.at(-1)?.tonnes ?? 0),
    }
  }).filter((l) => l && l.reports.length)
}
