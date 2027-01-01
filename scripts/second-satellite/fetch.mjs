import { mkdir, readdir, writeFile, rename } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import { TAG, readTags } from '../../server/tiff.mjs'
import { unpackLzw } from '../feature-unpack.mjs'
import { mapLimit } from '../http.mjs'

/**
 * Copies the part of every Sentinel-5P methane map that covers the lower 48 states, and keeps only that part.
 * node fetch.mjs 2024-01-01 2024-12-31 store
 */
const BUCKET = 'https://meeo-s5p.s3.eu-central-1.amazonaws.com'
const [FROM, TO, STORE] = process.argv.slice(2)
const AT_ONCE = 7
const HEAD = 16_384
const TRIES = 5
/** Orbits that start in these UTC hours can cross the lower 48 in daylight. */
const FIRST_MINUTE = 15 * 60
const LAST_MINUTE = 22 * 60 + 30
const TILE = 512
const ROWS = [2, 3]
const COLS = [3, 4, 5, 6]
/** Pixels kept: about 126.5 to 65.8 west, 23.4 to 50.0 north. */
const BOX = { x: 1530, y: 1140, wide: 1735, high: 764 }
/** Values are kept as whole numbers: 20 steps per ppb above 1500. A minus sign marks a reading the satellite team calls poor. 0 is nothing. */
const BASE = 1500
const STEPS = 20
const GOOD = 50
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

async function get(url, range) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: range ? { range: `bytes=${range[0]}-${range[0] + range[1] - 1}` } : {}, signal: AbortSignal.timeout(60_000) })
      if (!response.ok) throw new Error(String(response.status))
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt >= TRIES) throw new Error(`${url}: ${error.message}`)
      await pause(1500 * attempt)
    }
  }
}

async function ofDay(day) {
  const keys = (await Promise.all(['OFFL', 'RPRO'].map(async (kind) => {
    const page = (await get(`${BUCKET}/?list-type=2&prefix=COGT/${kind}/L2__CH4___/${day.replaceAll('-', '/')}/`)).toString('utf8')
    return [...page.matchAll(/<Key>([^<]+_PRODUCT_methane_mixing_ratio_4326\.tif)<\/Key>/g)].map((m) => m[1])
  }))).flat()
  const found = keys.map((key) => {
    const [, start, , orbit, , version] = /____(\d{8}T\d{6})_(\d{8}T\d{6})_(\d+)_(\d+)_(\d+)_/.exec(key)
    return { key, start, orbit, version }
  }).filter(({ start }) => { const minute = Number(start.slice(9, 11)) * 60 + Number(start.slice(11, 13)); return minute >= FIRST_MINUTE && minute <= LAST_MINUTE })
  /** The same orbit can be there twice. The newest version wins. */
  return [...Map.groupBy(found, (f) => f.orbit).values()].map((same) => same.sort((a, b) => b.version.localeCompare(a.version))[0])
}

async function tilesOf(url, bytesEach) {
  const tags = readTags(await get(url, [0, HEAD]))
  const [across, starts, sizes] = [Math.ceil(tags.get(TAG.width)[0] / TILE), tags.get(TAG.tileAt), tags.get(TAG.tileSize)]
  const empty = Math.min(...sizes.filter(Boolean).slice(0, across))
  const wanted = ROWS.flatMap((r) => COLS.map((c) => ({ r, c, n: r * across + c }))).filter(({ n }) => sizes[n] > (bytesEach === 4 ? 4100 : 0))
  const [scale, tie] = [tags.get(TAG.pixelScale), tags.get(TAG.tiePoint)]
  const place = { west: tie[3], north: tie[4], step: scale[0] }
  if (!wanted.length) return { place, tiles: [], empty }
  const [first, last] = [Math.min(...wanted.map(({ n }) => starts[n])), Math.max(...wanted.map(({ n }) => starts[n] + sizes[n]))]
  const bytes = await get(url, [first, last - first])
  return { place, tiles: wanted.map((t) => ({ ...t, bytes: Buffer.from(unpackLzw(bytes.subarray(starts[t.n] - first, starts[t.n] - first + sizes[t.n]), TILE * TILE * bytesEach)) })) }
}

async function keep({ key, start, orbit, version }) {
  const url = `${BUCKET}/${key}`
  const gas = await tilesOf(url, 4)
  if (!gas.tiles.length) return null
  const trust = await tilesOf(url.replace('methane_mixing_ratio', 'qa_value'), 1)
  const trusted = new Map(trust.tiles.map((t) => [`${t.r}/${t.c}`, t.bytes]))
  const kept = new Int16Array(BOX.wide * BOX.high)
  let good = 0
  gas.tiles.forEach(({ r, c, bytes }) => {
    const qa = trusted.get(`${r}/${c}`)
    for (let y = 0; y < TILE; y += 1) {
      const row = r * TILE + y - BOX.y
      if (row < 0 || row >= BOX.high) continue
      for (let x = 0; x < TILE; x += 1) {
        const col = c * TILE + x - BOX.x
        if (col < 0 || col >= BOX.wide) continue
        const at = y * TILE + x
        const value = bytes.readFloatLE(at * 4)
        if (!(value > BASE && value < 2500)) continue
        const isGood = qa && qa[at] !== 255 && qa[at] >= GOOD
        if (isGood) good += 1
        kept[row * BOX.wide + col] = Math.round((value - BASE) * STEPS) * (isGood ? 1 : -1)
      }
    }
  })
  const about = Buffer.from(JSON.stringify({ start, orbit, version, ...gas.place, ...BOX, good }).padEnd(256))
  const file = `${STORE}/${start}_${orbit}.bin`
  await writeFile(`${file}.part`, Buffer.concat([about, deflateSync(Buffer.from(kept.buffer), { level: 5 })]))
  await rename(`${file}.part`, file)
  return good
}

await mkdir(STORE, { recursive: true })
const done = new Set((await readdir(STORE)).filter((n) => n.endsWith('.bin')).map((n) => n.slice(0, -4)))
const days = []
for (let t = Date.parse(FROM); t <= Date.parse(TO); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10))
const began = Date.now()
let [count, saved, failed] = [0, 0, 0]
await mapLimit(days, AT_ONCE, async (day) => {
  try {
    for (const orbit of await ofDay(day)) {
      if (done.has(`${orbit.start}_${orbit.orbit}`)) continue
      if (await keep(orbit) !== null) saved += 1
    }
  } catch (error) { failed += 1; process.stderr.write(`${day} ${error.message}\n`) }
  count += 1
  if (count % 30 === 0) process.stdout.write(`${count} of ${days.length} days, ${saved} orbits kept, ${failed} days failed, ${Math.round((Date.now() - began) / 1000)} s\n`)
})
process.stdout.write(`done: ${count} days, ${saved} orbits kept, ${failed} days failed, ${Math.round((Date.now() - began) / 1000)} s\n`)
