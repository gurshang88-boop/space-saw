import { SHARED_SITE_KM } from '../finder/constants.mjs'
import { kgPerHour } from '../finder/gap.mjs'
import { distanceKm } from '../finder/geo.mjs'
import { recordFor } from '../finder/records.mjs'
import { mean } from '../finder/stats.mjs'

/** What a landfill's own paperwork says: its gas reports, its two answers, its owner and its inspections. */
export const WIDE_KM = 50
const DAYS_PER_YEAR = 365.25
const MS_PER_DAY = 86_400_000
const PUBLIC = /\b(county|city|town|township|village|borough|parish|state|authority|district|commission|government|municipal|municipality|department|dept|agency|board)\b/i

/** Average change per year, as a share of the average report. 0.1 means going up by a tenth each year. */
export function trendOf(reports) {
  if (reports.length < 2) return null
  const [year, tonnes] = [mean(reports.map((r) => r.year)), mean(reports.map((r) => r.tonnes))]
  const spread = reports.reduce((sum, r) => sum + (r.year - year) ** 2, 0)
  const slope = reports.reduce((sum, r) => sum + (r.year - year) * (r.tonnes - tonnes), 0) / spread
  return tonnes > 0 ? slope / tonnes : null
}

/** How far the report usually moves from one year to the next, up or down, as a share of the average report. */
export function jumpsOf(reports) {
  const average = mean(reports.map((r) => r.tonnes))
  if (reports.length < 2 || average <= 0) return null
  return mean(reports.slice(1).map((r, i) => Math.abs(r.tonnes - reports[i].tonnes))) / average
}

export function reportColumns({ reports, answers }) {
  const newest = reports.at(-1).tonnes
  const higher = answers ? Math.max(answers.chosen, answers.other) : newest
  return {
    reportedKg: kgPerHour(newest), averageKg: kgPerHour(mean(reports.map((r) => r.tonnes))), highestKg: kgPerHour(Math.max(...reports.map((r) => r.tonnes))),
    trend: trendOf(reports), jumps: jumpsOf(reports), yearsReported: reports.length,
    twoAnswers: answers ? 1 : 0, otherKg: answers && kgPerHour(answers.other), higherKg: kgPerHour(higher),
    otherTimes: answers && answers.chosen > 0 ? answers.other / answers.chosen : null, choseLower: answers && Number(answers.chosen < answers.other),
  }
}

/** The same company is sometimes written with "US" at the end. */
const ownerKey = (owner) => owner.toLowerCase().replace(/ us$/, '')

export function ownerColumns(landfills) {
  const byOwner = Map.groupBy(landfills, (l) => ownerKey(l.owner))
  return ({ owner }) => ({ ownerLandfills: byOwner.get(ownerKey(owner)).length, publicOwner: Number(PUBLIC.test(owner)) })
}

export function neighborColumns(landfill, landfills) {
  const kms = landfills.filter((l) => l.id !== landfill.id).map((l) => distanceKm(landfill, l))
  return { landfillsBeside: kms.filter((km) => km <= SHARED_SITE_KM).length, landfillsNear: kms.filter((km) => km <= WIDE_KM).length }
}

const NO_RECORD = { inspections: null, violations: null, badQuarters: null, finesUsd: null, everViolated: null, yearsSinceInspection: null }

/** Years are counted back from the newest inspection in the whole list, so the answer does not change with the day this is run. */
export function inspectionColumns(landfill, records, newest) {
  const found = recordFor(landfill, records)
  if (!found) return NO_RECORD
  return {
    inspections: found.checks, violations: found.violations, badQuarters: found.badQuarters, finesUsd: found.fines, everViolated: Number(found.lastViolation !== null),
    yearsSinceInspection: found.lastCheck && (Date.parse(newest) - Date.parse(found.lastCheck)) / MS_PER_DAY / DAYS_PER_YEAR,
  }
}

export function ownColumns(landfills, records) {
  const newest = records.reduce((max, r) => (r.lastCheck > max ? r.lastCheck : max), '')
  const ownerOf = ownerColumns(landfills)
  return new Map(landfills.map((l) => [l.id, { ...reportColumns(l), ...ownerOf(l), ...neighborColumns(l, landfills), ...inspectionColumns(l, records, newest) }]))
}
