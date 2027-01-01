import { mkdir } from 'node:fs/promises'
import { inspectFirst } from '../finder/priority.mjs'
import { recordFor } from '../finder/records.mjs'
import { findGaps, kgPerHour } from '../finder/gap.mjs'
import * as rules from '../finder/constants.mjs'
import { quantile } from '../finder/stats.mjs'
import { matchToLandfills, neighborsOf } from '../finder/match.mjs'
import { sayName, sayTown } from '../finder/names.mjs'
import { looksFrom, lookOf } from '../finder/readings.mjs'
import { alsoSeen } from '../finder/second.mjs'
import { newerOf, stillBig, withNewer } from '../finder/newer.mjs'
import { pipesOf } from '../finder/pipes.mjs'
import { neverLooked, splitByPick } from '../finder/two-answers.mjs'
import { load, loadIfThere, loadRaw, save } from './files.mjs'

const MIDDLE = 0.5
const KM_PER_MILE = 1.609344
const SATELLITES = /tanager/i
const round = (value, digits = 0) => Number(value.toFixed(digits))
const seenBy = (platform) => (SATELLITES.test(platform) ? 'satellite' : platform === 'ISS' ? 'space station' : 'plane')

/** For each day, the one pass closest to that day's average. Its gas is what gets drawn. */
function pickLooks(gap, plumes) {
  const looks = looksFrom(plumes).filter((l) => l.kg !== null)
  return gap.days.filter((d) => d.seen).map((day) => {
    const best = looks.filter((l) => l.date === day.date).reduce((a, b) => (Math.abs(b.kg - day.kg) < Math.abs(a.kg - day.kg) ? b : a))
    const caught = plumes.filter((p) => lookOf(p.id) === best.look)
    return { date: day.date, look: best.look, ids: caught.map((p) => p.id), by: seenBy(caught[0].platform), noPicture: caught.every((p) => noPicture.has(p.id)) }
  })
}

/** People and schools are counted by scripts/near.mjs, which needs this list first. On the first run there is nothing to add yet. */
const nearOf = async (id) => {
  const near = await loadIfThere(`web/data/near/${id}.json`)
  return near && { id, people: near.people, schools: near.schools.length, blocks: near.blocks, names: near.schools.map((s) => `${s.name}/${s.lat}`) }
}
/** Landfills close together share neighbors, so each block and school is counted once. */
function countAll(nears) {
  const blocks = new Map(nears.flatMap((n) => n.blocks.map(([lon, lat, people]) => [`${lon},${lat}`, people])))
  return { people: [...blocks.values()].reduce((a, b) => a + b, 0), schools: new Set(nears.flatMap((n) => n.names)).size }
}

function checksOf(landfill, records) {
  const found = recordFor(landfill, records)
  if (!found) return null
  const { checks, lastCheck, violations, lastViolation, about, quarters, fines, lastFine, registryId } = found
  return { checks, lastCheck, violations, lastViolation, about, quarters, fines, lastFine, registryId }
}

function forWorld(gap, plumes, looks, near, checks) {
  const spots = plumes.filter((p) => p.date >= rules.READINGS_SINCE)
  const lookOn = new Map(looks.map((l) => [l.date, l]))
  return {
    id: gap.id, name: sayName(gap, names), city: sayTown(gap.city), state: gap.state, owner: gap.owner,
    lat: round(quantile(spots.map((p) => p.lat), MIDDLE), 5), lon: round(quantile(spots.map((p) => p.lon), MIDDLE), 5),
    reported: { year: gap.reported.year, firstYear: gap.reported.firstYear, usesAverage: gap.reported.usesAverage, kg: round(gap.reported.kg), sharedWith: neighborsOf(siteOf.get(gap.id), raw.landfills).map((l) => sayName(l, names)) },
    movedMiles: gap.movedKm ? round(gap.movedKm / KM_PER_MILE, 1) : null,
    answers: gap.answers && { chosen: round(kgPerHour(gap.answers.chosen)), other: round(kgPerHour(gap.answers.other)) },
    newer: newerById.get(gap.id) ?? null, pipes: pipesOf(gap.id, gasPipes),
    seen: { kg: round(gap.seen.mean), low: round(gap.seen.low), high: round(gap.seen.high) },
    times: round(gap.times, 1), daysSeen: gap.daysSeen, daysChecked: gap.daysChecked, list: gap.bigGap ? 'first' : gap.anotherLook ? 'again' : null,
    near: near && { people: near.people, schools: near.schools }, checks, ...(checks || !gap.registryId ? {} : { epaNumber: gap.registryId }), ...alsoSeen(second.landfills[gap.id], siteOf.get(gap.id), raw.landfills),
    days: gap.days.map((d) => ({ date: d.date, kg: round(d.kg), by: lookOn.get(d.date)?.by ?? null, ...(lookOn.get(d.date)?.noPicture ? { noPicture: true } : {}) })),
  }
}

const [raw, records, names, second, newer, sizes, systems] = await Promise.all([loadRaw(), load('data/raw/checks.json'), load('data/names.json'), load('data/second-satellite.json'), load('data/newer-reports.json'), load('data/more/epa-landfills.json'), load('data/more/epa-gas-systems.json')])
const gasPipes = { landfills: sizes, systems }
const noPicture = new Set(await loadIfThere('data/no-picture.json') ?? [])
const siteOf = new Map(raw.landfills.map((l) => [l.id, l]))
const gaps = findGaps(raw)
const newerGaps = findGaps({ ...raw, landfills: withNewer(raw.landfills, newer) })
const newerById = new Map(newerGaps.map((g) => [g.id, newerOf(g, newer.year)]))
const plumesOf = new Map(matchToLandfills(raw).map((m) => [m.landfill.id, m.plumes]))
const withGas = gaps.filter((g) => g.daysSeen > 0)
const looksOf = new Map(withGas.map((g) => [g.id, pickLooks(g, plumesOf.get(g.id))]))
const nears = (await Promise.all(withGas.map((g) => nearOf(g.id)))).filter(Boolean)
const nearById = new Map(nears.map((n) => [n.id, n]))
const shown = withGas.map((g) => forWorld(g, plumesOf.get(g.id), looksOf.get(g.id), nearById.get(g.id) ?? null, checksOf(siteOf.get(g.id), records)))
const judged = gaps.filter((g) => g.daysSeen >= rules.MIN_DAYS_SEEN)
const hadChoice = raw.landfills.filter((l) => l.answers)
/** Readings that count: at a landfill on the map, new enough, and with an amount. */
const usedReadings = withGas.flatMap((g) => plumesOf.get(g.id).filter((p) => p.date >= rules.READINGS_SINCE && p.kg !== null))
const summary = {
  reporting: raw.landfills.length, checked: gaps.length, shown: withGas.length, judged: judged.length,
  first: gaps.filter((g) => g.bigGap).length, again: gaps.filter((g) => g.anotherLook).length,
  overReport: judged.filter((g) => g.times > 1).length, middleTimes: round(quantile(judged.map((g) => g.times), MIDDLE), 2),
  hadChoice: hadChoice.length, choseLower: hadChoice.filter((l) => l.answers.chosen < l.answers.other).length,
  newer: { year: newer.year, reports: shown.filter((l) => l.newer).length, stillFirst: stillBig(gaps, newerGaps) },
  picked: splitByPick(shown), pickedBySecond: splitByPick(neverLooked(raw.landfills, new Set(gaps.map((g) => g.id)), second.landfills)),
  near: nears.length ? countAll(nears) : null, matchedChecks: shown.filter((l) => l.checks).length, inspect: inspectFirst(shown),
  readings: usedReadings.length, secondSatellite: second.fooled, newestReading: raw.plumes.reduce((max, p) => (p.date > max ? p.date : max), ''), rules: { ...rules },
}
await mkdir(new URL('../web/data/', import.meta.url), { recursive: true })
await Promise.all([
  save('data/gaps.json', gaps),
  save('data/looks.json', Object.fromEntries([...looksOf].flatMap(([id, looks]) => looks.map(({ date, look, ids }) => [`${id}/${date}`, { look, ids }])))),
  save('web/data/world.json', { summary, dumps: shown }),
])
const { rules: _, ...facts } = summary
process.stdout.write(`${JSON.stringify(facts)}\n`)
gaps.filter((g) => g.bigGap || g.anotherLook).forEach((g) => process.stdout.write(`${g.bigGap ? 'first' : 'again'} ${g.times.toFixed(1).padStart(5)}x (low ${g.lowTimes.toFixed(1)}) said ${g.reported.kg.toFixed(0)} saw ${g.seen.mean.toFixed(0)} | ${g.daysSeen}/${g.daysChecked} days | ${g.name}, ${g.state}\n`))
