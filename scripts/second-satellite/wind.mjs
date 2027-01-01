import { writeFile } from 'node:fs/promises'
import { loadPlaces } from './places.mjs'
import { getBytes, mapLimit } from '../http.mjs'
import { unblosc } from './blosc.mjs'
/** Wind 50 m above the ground in the early afternoon, for every place in the lower 48. NASA POWER, MERRA-2, hourly. */
const ROOT = 'https://nasa-power.s3.us-west-2.amazonaws.com/merra2/temporal/power_merra2_hourly_temporal_utc.zarr'
const [FROM_YEAR, OUT, LAST_DAY] = [Number(process.argv[2]), process.argv[3], Date.parse(process.argv[4])]
const HOURS_EACH = 70_128
const FIRST = Date.UTC(1980, 11, 31)
const HOUR = 3_600_000
const HOURS = [15, 16, 17, 18, 19, 20, 21, 22, 23]
const landfills = (await loadPlaces()).filter((l) => l.lat > 24 && l.lat < 49.6 && l.lon > -125 && l.lon < -66)
const from = Math.round((Date.UTC(FROM_YEAR, 0, 1) - FIRST) / HOUR)
const piece = Math.floor(from / HOURS_EACH)
const days = Math.min(Math.round(((LAST_DAY + 24 * HOUR) - Date.UTC(FROM_YEAR, 0, 1)) / (24 * HOUR)), Math.floor(((piece + 1) * HOURS_EACH - from) / 24))
const cells = Map.groupBy(landfills.map((l) => ({ id: l.id, y: Math.round((l.lat + 90) / 0.5), x: Math.round((l.lon + 180) / 0.625) })), ({ x, y }) => `${Math.floor(y / 5)}.${Math.floor(x / 5)}`)
const out = new Map(landfills.map((l) => [l.id, new Float32Array(days * HOURS.length * 2).fill(NaN)]))
let count = 0
await mapLimit([...cells], 3, async ([cell, inside]) => {
  await Promise.all(['U50M', 'V50M'].map(async (name, v) => {
    const raw = unblosc(await getBytes(`${ROOT}/${name}/${piece}.${cell}`))
    for (const { id, x, y } of inside) {
      const list = out.get(id)
      for (let d = 0; d < days; d += 1) HOURS.forEach((h, n) => {
        const t = from - piece * HOURS_EACH + d * 24 + h
        const value = raw.readFloatLE((t * 25 + (y % 5) * 5 + (x % 5)) * 4) / 100 + 1000
        list[(d * HOURS.length + n) * 2 + v] = Math.abs(value) < 90 ? value : NaN
      })
    }
  }))
  count += 1
  if (count % 20 === 0) process.stdout.write(`${count} of ${cells.size} wind squares\n`)
})
const about = Buffer.from(JSON.stringify({ from: FROM_YEAR, days, hours: HOURS, ids: landfills.map((l) => l.id) }))
const size = Buffer.alloc(4); size.writeUInt32LE(about.length)
await writeFile(OUT, Buffer.concat([size, about, Buffer.alloc((4 - (about.length % 4)) % 4), ...landfills.map((l) => Buffer.from(out.get(l.id).buffer))]))
const a = out.get(landfills[0].id); process.stdout.write(`done ${landfills.length} landfills ${days} days; first ${[...a.slice(0, 8)].map((n) => n.toFixed(1))}; share known ${(a.filter(Number.isFinite).length / a.length).toFixed(3)}; last known day ${Math.floor(a.findLastIndex(Number.isFinite) / 18)}\n`)
