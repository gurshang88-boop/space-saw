import { open, readFile, readdir } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'
import { loadPlaces } from './places.mjs'
/** Cuts every orbit into 5 km cells around every landfill, and adds the wind of that hour. */
const [STORE, WIND, OUT, FROM, TO] = process.argv.slice(2)
export const SIDE = 17
const CELL_KM = 5
const HALF = (SIDE * CELL_KM) / 2
const KM = 111.32
const LEAST = 0.25
const TO_40N_MIN = 62
const wind = await readFile(WIND)
const size = wind.readUInt32LE(0)
const about = JSON.parse(wind.toString('utf8', 4, 4 + size))
const start = 4 + size + ((4 - (size % 4)) % 4)
const winds = new Float32Array(wind.buffer.slice(wind.byteOffset + start, wind.byteOffset + wind.length))
const byId = new Map((await loadPlaces()).map((l) => [l.id, l]))
const landfills = about.ids.map((id) => byId.get(id))
const DAY0 = Date.UTC(about.from, 0, 1)
function windAt(n, minute) {
  const at = Math.floor(minute / 60) - 0
  const day = Math.floor(minute / 1440)
  const hour = Math.floor((minute - day * 1440) / 60)
  const pick = [hour - 1, hour].map((h) => { const i = about.hours.indexOf(h); return i < 0 || day >= about.days ? [NaN, NaN] : [0, 1].map((v) => winds[((n * about.days + day) * about.hours.length + i) * 2 + v]) }).filter(([u]) => Number.isFinite(u))
  return pick.length && at >= 0 ? [0, 1].map((v) => pick.reduce((s, p) => s + p[v], 0) / pick.length) : null
}
const HEAD = 16
const RECORD = HEAD + SIDE * SIDE * 2
const file = await open(OUT, 'w')
const names = (await readdir(STORE)).filter((f) => f.endsWith('.bin') && f.slice(0, 8) >= FROM && f.slice(0, 8) <= TO).sort()
let [records, count] = [0, 0]
for (const name of names) {
  const bytes = await readFile(`${STORE}/${name}`)
  const h = JSON.parse(bytes.toString('utf8', 0, 256))
  count += 1
  if (h.good < 20) continue
  const raw = inflateSync(bytes.subarray(256))
  const map = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
  const t = Date.UTC(h.start.slice(0, 4), h.start.slice(4, 6) - 1, h.start.slice(6, 8), h.start.slice(9, 11), h.start.slice(11, 13)) / 60_000 - DAY0 / 60_000
  const made = []
  landfills.forEach((l, n) => {
    const kmLon = KM * Math.cos((l.lat * Math.PI) / 180)
    const colAt = (km) => (l.lon + km / kmLon - h.west) / h.step - h.x
    const rowAt = (km) => (h.north - l.lat - km / KM) / h.step - h.y
    const [x0, x1, y0, y1] = [Math.ceil(colAt(-HALF) - 0.5), Math.floor(colAt(HALF) - 0.5), Math.ceil(rowAt(HALF) - 0.5), Math.floor(rowAt(-HALF) - 0.5)]
    if (x0 < 0 || y0 < 0 || x1 >= h.wide || y1 >= h.high) return
    const sum = new Float64Array(SIDE * SIDE)
    const num = new Uint8Array(SIDE * SIDE)
    for (let y = y0; y <= y1; y += 1) {
      const cy = Math.floor((HALF - ((h.north - (y + 0.5 + h.y) * h.step) - l.lat) * KM) / CELL_KM)
      for (let x = x0; x <= x1; x += 1) {
        const v = map[y * h.wide + x]
        if (v <= 0) continue
        const cx = Math.floor((HALF + ((h.west + (x + 0.5 + h.x) * h.step) - l.lon) * kmLon) / CELL_KM)
        if (cx < 0 || cy < 0 || cx >= SIDE || cy >= SIDE) continue
        sum[cy * SIDE + cx] += v
        num[cy * SIDE + cx] += 1
      }
    }
    if (num.reduce((s, v) => s + (v > 0), 0) < LEAST * SIDE * SIDE) return
    const w = windAt(n, t + TO_40N_MIN)
    const out = Buffer.alloc(RECORD)
    out.writeInt16LE(n, 0); out.writeInt16LE(Math.floor(t / 1440), 2); out.writeInt32LE(Number(h.orbit), 4)
    out.writeFloatLE(w ? w[0] : NaN, 8); out.writeFloatLE(w ? w[1] : NaN, 12)
    for (let i = 0; i < SIDE * SIDE; i += 1) if (num[i]) out.writeInt16LE(Math.round(sum[i] / num[i]), HEAD + i * 2)
    made.push(out)
  })
  if (made.length) await file.write(Buffer.concat(made))
  records += made.length
  if (count % 500 === 0) process.stdout.write(`${count} of ${names.length} orbits, ${records} cut-outs\n`)
}
await file.close()
process.stdout.write(`done ${names.length} orbits, ${records} cut-outs\n`)
