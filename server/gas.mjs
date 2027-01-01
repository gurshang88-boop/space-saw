import { createHash } from 'node:crypto'
import { getBytes, getJson, mapLimit } from '../scripts/http.mjs'
import { cachedJson } from './cache.mjs'
import { readGasTiff } from './tiff.mjs'
import { utmToLonLat } from './utm.mjs'

const CATALOG = 'https://api.carbonmapper.org/api/v1/catalog/plumes/annotated'
const MOST_CELLS = 2600
const FAINTEST = 0.03
const AT_ONCE = 3
const OPTIONS = { tries: 3, timeoutMs: 20_000 }

/** Joins neighboring pixels until the grid is small enough to send, keeping the total gas the same. */
export function toCells(grid) {
  const filled = grid.values.reduce((count, v) => count + (v > 0 ? 1 : 0), 0)
  const join = Math.max(1, Math.ceil(Math.sqrt(filled / MOST_CELLS)))
  const sums = new Map()
  grid.values.forEach((value, i) => {
    if (value <= 0) return
    const key = Math.floor(Math.floor(i / grid.width) / join) * grid.width + Math.floor((i % grid.width) / join)
    sums.set(key, (sums.get(key) ?? 0) + value)
  })
  const most = [...sums.values()].reduce((a, b) => Math.max(a, b), 0)
  const step = grid.step * join
  const cells = [...sums].filter(([, sum]) => sum > most * FAINTEST).map(([key, sum]) => {
    const [column, row] = [key % grid.width, Math.floor(key / grid.width)]
    const [lon, lat] = utmToLonLat(grid.left + (column + 0.5) * step, grid.top - (row + 0.5) * step, grid.zone, grid.south)
    return [Number(lon.toFixed(6)), Number(lat.toFixed(6)), Number((sum / most).toFixed(3))]
  })
  return { step, cells }
}

/** The links to raw gas files expire, so a fresh one is asked for each time. */
async function loadPlumes(ids) {
  const query = ids.map((id) => `plume_names=${encodeURIComponent(id)}`).join('&')
  const { items = [] } = await getJson(`${CATALOG}?plume_gas=CH4&${query}&limit=${ids.length}`, OPTIONS)
  const wanted = items.filter((item) => ids.includes(item.plume_id) && item.con_tif)
  return mapLimit(wanted, AT_ONCE, async (item) => {
    const { step, cells } = toCells(readGasTiff(await getBytes(item.con_tif, OPTIONS)))
    return { id: item.plume_id, kg: item.emission_auto ?? null, wind: { speed: item.wind_speed_avg_auto ?? null, from: item.wind_direction_avg_auto ?? null }, step, cells }
  })
}

/** The saved copy is named after exactly which measurements are in it, so new ones are never missed. */
const nameFor = (ids) => createHash('sha256').update([...ids].sort().join()).digest('hex').slice(0, 24)

export const gasFor = (ids) => cachedJson(`gas/${nameFor(ids)}.json`, async () => {
  const plumes = await loadPlumes(ids)
  if (!plumes.length) throw new Error(`No gas file for ${ids.join()}`)
  return plumes
})
