import { getJson } from '../scripts/http.mjs'
import { cachedJson, savedJson } from './cache.mjs'

/** The wind forecast at a landfill, hour by hour, for two days. */
const FORECAST = 'https://api.open-meteo.com/v1/forecast'
const HOURS = 48
const FRESH_MS = 30 * 60_000
const OPTIONS = { tries: 2, timeoutMs: 8_000 }

/** Keeps the hours from now on. Times are local to the landfill. */
export function shapeWind({ hourly, utc_offset_seconds: offset }, now) {
  const localHour = new Date(now + offset * 1000).toISOString().slice(0, 13)
  const all = hourly.time.map((at, i) => ({ at, mph: hourly.wind_speed_10m[i], from: hourly.wind_direction_10m[i] })).filter((h) => Number.isFinite(h.mph) && Number.isFinite(h.from))
  return all.filter((h) => h.at.slice(0, 13) >= localHour).slice(0, HOURS)
}

const ask = ({ lat, lon }) => getJson(`${FORECAST}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=mph&forecast_days=4&timezone=auto`, OPTIONS)

/** Fresh wind when online. Without internet, the last forecast that was saved, marked as old. */
export async function windFor(landfill, now = Date.now()) {
  const newest = `wind/${landfill.id}-newest.json`
  try {
    const hours = await cachedJson(`wind/${landfill.id}-${Math.floor(now / FRESH_MS)}.json`, async () => shapeWind(await ask(landfill), now), newest)
    return { hours, isOld: false }
  } catch (error) {
    const hours = await savedJson(newest)
    if (!hours) throw error
    return { hours, isOld: true }
  }
}
