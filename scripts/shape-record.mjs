/** Turns one EPA inspection row into the few fields we show. */
const US_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/
const LANDFILL_CODE = '562212'

export function isoDate(text) {
  const found = US_DATE.exec(text ?? '')
  return found ? `${found[3]}-${found[1]}-${found[2]}` : null
}
export const dollars = (text) => Number(String(text ?? '').replace(/[$,]/g, '')) || 0
const whole = (text) => Number.parseInt(text, 10) || 0

export function shapeRecord(row) {
  const [lat, lon] = [Number.parseFloat(row?.FacLat), Number.parseFloat(row?.FacLong)]
  if (!row?.SourceID || !Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return {
    id: row.SourceID, registryId: row.RegistryID ?? null, name: row.AIRName ?? '', lat, lon,
    isLandfill: String(row.AIRNAICS ?? '').includes(LANDFILL_CODE),
    checks: whole(row.AIREvalCnt), lastCheck: isoDate(row.AIRLastEvalDate),
    violations: whole(row.AIRRecentViolCnt), lastViolation: isoDate(row.AIRLastViolDate), about: row.AIRPollRecentViol ?? null,
    quarters: row.AIR3yrComplQtrsHistory ?? null, badQuarters: whole(row.AIRQtrsWithViol), fines: dollars(row.AIRPenalties), lastFine: isoDate(row.AIRLastPenaltyDate),
  }
}
