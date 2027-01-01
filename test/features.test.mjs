import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import { FARTHEST_KM, climateAt, filesIn, readStation } from '../scripts/feature-climate.mjs'
import { COLUMNS, SOURCES } from '../scripts/feature-columns.mjs'
import { firstLook, linkBetween, ranks } from '../scripts/feature-look.mjs'
import { copernicusSquare, groundColumns, landSquare, usgsSquare } from '../scripts/feature-ground.mjs'
import { ACROSS, STEP_M, bareGround, biggest, patchesOf, risenGround, spotsAround, standing } from '../scripts/feature-mound.mjs'
import { jumpsOf, neighborColumns, ownColumns, reportColumns, trendOf } from '../scripts/feature-own.mjs'
import { closestTo, peopleAround, readTracts } from '../scripts/feature-people.mjs'
import { getPart, levelFor, openMap, unpackTile, valuesAt } from '../scripts/feature-tiff.mjs'
import { undoDecimalTrick, unpackLzw } from '../scripts/feature-unpack.mjs'

const HOME = { lat: 44.7, lon: -123.23 }
const landfill = (over = {}) => ({ id: 1, name: 'Test Landfill', state: 'OR', owner: 'County of Test', registryId: '9', ...HOME, reports: [2021, 2022, 2023].map((year, i) => ({ year, tonnes: 876 * (i + 1) })), answers: { chosen: 2628, other: 5256 }, ...over })
const record = (over = {}) => ({ id: 'a', registryId: '9', name: 'TEST LANDFILL', isLandfill: true, ...HOME, checks: 5, lastCheck: '2024-01-01', violations: 1, lastViolation: '2020-01-01', badQuarters: 2, fines: 100, ...over })
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not close to ${b}`)

test('reads the newest, average and highest report in kilos per hour', () => {
  const found = reportColumns(landfill())
  assert.deepEqual([found.reportedKg, found.averageKg, found.highestKg], [300, 200, 300])
})
test('works out how fast reports go up and how much they jump', () => {
  near(trendOf(landfill().reports), 0.5)
  near(jumpsOf(landfill().reports), 0.5)
  assert.equal(trendOf([{ year: 2023, tonnes: 5 }]), null)
  assert.equal(jumpsOf([{ year: 2022, tonnes: 0 }, { year: 2023, tonnes: 0 }]), null)
})
test('keeps both answers, and falls back to the report when there is only one', () => {
  const two = reportColumns(landfill())
  const one = reportColumns(landfill({ answers: null }))
  assert.deepEqual([two.twoAnswers, two.otherKg, two.higherKg, two.otherTimes, two.choseLower], [1, 600, 600, 2, 1])
  assert.deepEqual([one.twoAnswers, one.otherKg, one.higherKg, one.otherTimes, one.choseLower], [0, null, 300, null, null])
})
test('counts other landfills beside it and in the wider area, never itself', () => {
  const others = [landfill(), landfill({ id: 2, lat: 44.71 }), landfill({ id: 3, lat: 45 }), landfill({ id: 4, lat: 47 })]
  assert.deepEqual(neighborColumns(others[0], others), { landfillsBeside: 1, landfillsNear: 2 })
})
test('joins the owner and inspections, and says nothing when no record fits', () => {
  const far = landfill({ id: 2, lat: 30, registryId: '8', owner: 'Big Trash Us' })
  const same = landfill({ id: 3, lat: 31, registryId: '7', owner: 'Big Trash' })
  const found = ownColumns([landfill(), far, same], [record(), record({ id: 'b', registryId: null, lat: 60, lastCheck: '2026-01-01' })])
  assert.deepEqual([found.get(1).publicOwner, found.get(1).ownerLandfills, found.get(1).inspections, found.get(1).everViolated], [1, 1, 5, 1])
  near(found.get(1).yearsSinceInspection, 2, 0.01)
  assert.deepEqual([found.get(2).publicOwner, found.get(2).ownerLandfills, found.get(2).inspections, found.get(2).finesUsd], [0, 2, null, null])
})

const STATION = '"STATION","LATITUDE","LONGITUDE","NAME","ANN-TAVG-NORMAL","ANN-PRCP-NORMAL"\n"X"," 44.7","-123.2","A PLACE, OR US"," 52.1"," 43.66"\n'
test('reads a weather station and knows the codes NOAA uses for missing', () => {
  assert.deepEqual(readStation(STATION), { lat: 44.7, lon: -123.2, rainInches: 43.66, tempF: 52.1 })
  assert.equal(readStation(STATION.replace('43.66', '-9999.0')).rainInches, null)
  assert.equal(readStation(STATION.replace('43.66', '-7777.0')).rainInches, 0)
  assert.equal(readStation(STATION.replace('"ANN-PRCP-NORMAL"', '"OTHER"')).rainInches, null)
})
test('takes rain and warmth from the closest station that has each, and gives up when it is too far', () => {
  const stations = [{ lat: 44.7, lon: -123.2, rainInches: null, tempF: 52 }, { lat: 44.9, lon: -123.2, rainInches: 40, tempF: 50 }]
  const found = climateAt(HOME, stations)
  assert.deepEqual([found.rainInches, found.tempF], [40, 52])
  const alone = climateAt({ lat: 60, lon: -150 }, stations)
  assert.ok(alone.rainKm > FARTHEST_KM)
  assert.equal(alone.rainInches, null)
})
test('walks through the files inside a tar', () => {
  const head = Buffer.alloc(512)
  head.write('one.csv', 0, 'latin1')
  head.write('00000000005\0', 124, 'latin1')
  const body = Buffer.alloc(512)
  body.write('hello')
  const files = [...filesIn(Buffer.concat([head, body, Buffer.alloc(1024)]))]
  assert.deepEqual(files.map((f) => [f.name, f.body.toString()]), [['one.csv', 'hello']])
  assert.throws(() => [...filesIn(Buffer.alloc(512, 'x'))], /damaged/)
})

const TRACT_FILE = '\uFEFFSTATEFP,COUNTYFP,TRACTCE,POPULATION,LATITUDE,LONGITUDE\r\n41,003,000100,1000,+44.71,-123.23\r\n41,003,000200,500,+44.9,-123.23\r\n41,003,000300,70,+45.15,-123.23\r\n41,003,000400,0,+44.7,-123.23\r\n'
test('counts people in each ring, and says nothing where the Census file has nobody', () => {
  const tracts = readTracts(TRACT_FILE)
  assert.equal(tracts.length, 3)
  assert.deepEqual(peopleAround(HOME, tracts), { people10km: 1000, people30km: 1500, people60km: 1570 })
  assert.deepEqual(peopleAround({ lat: 13.4, lon: 144.7 }, tracts), { people10km: null, people30km: null, people60km: null })
})
test('hands each person to the closest landfill only', () => {
  const found = closestTo([landfill(), landfill({ id: 2, lat: 45.2 })], [...readTracts(TRACT_FILE), { people: 9, lat: 60, lon: -150 }])
  assert.deepEqual([...found], [[1, 1500], [2, 70]])
})

/** A flat map with a square hill in it: [across from, across to], [down from, down to] and how high. */
const mapWith = (...hills) => Array.from({ length: ACROSS * ACROSS }, (_, i) => {
  const [x, y] = [i % ACROSS, Math.floor(i / ACROSS)]
  return hills.reduce((sum, [left, right, top, bottom, meters]) => (x >= left && x < right && y >= top && y < bottom ? sum + meters : sum), 100)
})
/** Two surveys never agree exactly. This one reads a meter higher everywhere. */
const newer = (heights) => heights.map((h) => h + 1)
test('puts the reported point in the middle of the square of spots', () => {
  const spots = spotsAround(HOME)
  assert.equal(spots.length, ACROSS * ACROSS)
  near(spots.reduce((sum, s) => sum + s.lat, 0) / spots.length, HOME.lat)
  assert.ok(spots[0].lat > spots.at(-1).lat && spots[0].lon < spots.at(-1).lon)
})
test('measures the ground that rose, not hills that were always there', () => {
  const always = [20, 60, 20, 60, 50]
  const found = risenGround(newer(mapWith(always, [80, 100, 80, 90, 30])), mapWith(always))
  // The four corner spots of a square are rounded off, so 196 of its 200 spots count.
  near(found.hectares, (196 * STEP_M ** 2) / 10_000)
  near(found.volume, (196 * 31 * STEP_M ** 2) / 1e6)
  assert.equal(found.height, 31)
})
test('says zero when nothing rose, and nothing at all when a map has a big hole or both maps are the same survey', () => {
  assert.deepEqual(risenGround(newer(mapWith()), mapWith()), { hectares: 0, volume: 0, height: 0 })
  assert.equal(risenGround(newer(mapWith()), mapWith().map(() => NaN)), null)
  assert.equal(risenGround(mapWith([80, 90, 80, 90, 30]), mapWith([80, 90, 80, 90, 30])), null)
})
test('needs a taller pile where the two maps disagree a lot', () => {
  const wrongBy = (meters) => mapWith([80, 90, 80, 90, 9], [0, ACROSS, 0, 40, meters])
  assert.ok(risenGround(wrongBy(4), mapWith()).hectares > 0)
  assert.equal(risenGround(wrongBy(5), mapWith()).hectares, 0)
})
test('ignores a pile that is too far from the landfill', () => {
  assert.equal(risenGround(newer(mapWith([0, 10, 0, 10, 30])), mapWith()).hectares, 0)
})
test('knows how high the ground stands and how hilly the land around is', () => {
  const found = standing(mapWith([70, 100, 70, 100, 25]))
  assert.deepEqual(found, { standsM: 25, hillyM: 0 })
  assert.deepEqual(standing(mapWith().map(() => NaN)), { standsM: null, hillyM: null })
})
test('finds the biggest bare patch and how bare the land around is', () => {
  const kinds = mapWith([80, 90, 80, 90, -40])
  const found = bareGround(kinds, 60)
  near(found.bareHa, (100 * STEP_M ** 2) / 10_000)
  assert.equal(found.bareAround, 0)
  assert.deepEqual(bareGround(kinds.map(() => NaN), 60), { bareHa: null, bareAround: null })
})
test('keeps touching spots together and apart spots apart', () => {
  const mask = mapWith().map((_, i) => i === 0 || i === 1 || i === ACROSS || i === 5)
  assert.deepEqual(patchesOf(mask).map((p) => p.length), [3, 1])
  assert.equal(biggest([], (p) => p.length).size, 0)
})

const bitsToBytes = (codes) => {
  const text = codes.map(([code, bits]) => code.toString(2).padStart(bits, '0')).join('')
  return Buffer.from(text.match(/.{1,8}/g).map((byte) => Number.parseInt(byte.padEnd(8, '0'), 2)))
}
/** A plain LZW packer, so the reader is checked against real packed data with codes of every length. */
function packLzw(bytes) {
  const [codes, known] = [[[256, 9]], new Map()]
  let [bits, free, held] = [9, 258, '']
  const codeOf = (key) => (key.includes(',') ? known.get(key) : Number(key))
  for (const byte of bytes) {
    const longer = held === '' ? String(byte) : `${held},${byte}`
    if (!longer.includes(',') || known.has(longer)) {
      held = longer
      continue
    }
    codes.push([codeOf(held), bits])
    known.set(longer, free)
    free += 1
    held = String(byte)
    if (free >= 1 << bits) bits += 1
    if (free === 4094) {
      codes.push([codeOf(held), bits], [256, bits])
      known.clear()
      ;[bits, free, held] = [9, 258, '']
    }
  }
  return bitsToBytes([...codes, ...(held === '' ? [] : [[codeOf(held), bits]]), [257, bits]])
}
test('unpacks the example from the TIFF rule book', () => {
  const packed = bitsToBytes([256, 7, 258, 8, 8, 258, 6, 6, 257].map((code) => [code, 9]))
  assert.deepEqual([...unpackLzw(packed, 9)], [7, 7, 7, 8, 8, 7, 7, 6, 6])
})
test('unpacks long LZW data that needs every code length', () => {
  const bytes = Buffer.from(Array.from({ length: 20_000 }, (_, i) => (i * i) % 251 ^ (i >> 5) & 0xff))
  assert.ok(unpackLzw(packLzw(bytes), bytes.length).equals(bytes))
  assert.throws(() => unpackLzw(bitsToBytes([[256, 9], [300, 9]]), 4), /damaged/)
})

function packDecimals(values, width) {
  const row = width * 4
  return Buffer.concat(Array.from({ length: values.length / width }, (_, r) => {
    const spread = Buffer.alloc(row)
    values.slice(r * width, (r + 1) * width).forEach((value, x) => {
      const one = Buffer.alloc(4)
      one.writeFloatBE(value)
      one.forEach((byte, b) => { spread[b * width + x] = byte })
    })
    return Buffer.from(spread.map((byte, i) => (i ? byte - spread[i - 1] : byte)))
  }))
}
test('puts decimals back together', () => {
  const values = [1.5, -2.25, 1000, 0, 7.125, 100]
  assert.deepEqual([...undoDecimalTrick(packDecimals(values, 3), 3)], values)
})

/** A tiny map file: 4 pixels across and down in four tiles, 1 degree a pixel, plus a smaller copy when asked. */
const SHORT = 3
const LONG = 4
const DOUBLE = 12
function tinyMap({ isMiddle = false, packing = 8 } = {}) {
  const tiles = [[1, 2, 5, 6], [3, 4, 7, 8], [9, 10, 13, 14], [11, 12, 15, 16]].map((t) => deflateSync(Buffer.from(t)))
  const small = deflateSync(Buffer.from([4, 8, 12, 16]))
  const parts = []
  let at = 8
  const put = (body) => {
    parts.push(body)
    at += body.length
    return at - body.length
  }
  const [starts, smallAt] = [tiles.map(put), put(small)]
  const numbers = (type, values) => Buffer.concat(values.map((v) => {
    const one = Buffer.alloc(type === DOUBLE ? 8 : type === LONG ? 4 : 2)
    if (type === DOUBLE) one.writeDoubleLE(v)
    else if (type === LONG) one.writeUInt32LE(v)
    else one.writeUInt16LE(v)
    return one
  }))
  const list = (facts, next) => {
    const entries = facts.map(([tag, type, values]) => {
      const [entry, body] = [Buffer.alloc(12), numbers(type, values)]
      entry.writeUInt16LE(tag, 0)
      entry.writeUInt16LE(type, 2)
      entry.writeUInt32LE(values.length, 4)
      if (body.length <= 4) body.copy(entry, 8)
      else entry.writeUInt32LE(put(body), 8)
      return entry
    })
    const [count, after] = [Buffer.alloc(2), Buffer.alloc(4)]
    count.writeUInt16LE(facts.length)
    after.writeUInt32LE(next)
    return put(Buffer.concat([count, ...entries, after]))
  }
  const facts = (side, from, sizes) => [[256, SHORT, [side]], [257, SHORT, [side]], [258, SHORT, [8]], [259, SHORT, [packing]], [322, SHORT, [2]], [323, SHORT, [2]], [324, LONG, from], [325, LONG, sizes]]
  const copy = list(facts(2, [smallAt], [small.length]), 0)
  const geo = [[33550, DOUBLE, [1, 1, 0]], [33922, DOUBLE, [0, 0, 0, 10, 50, 0]], [34735, SHORT, [1, 1, 0, 1, 1025, 0, 1, isMiddle ? 2 : 1]]]
  const first = list([...facts(4, starts, tiles.map((t) => t.length)), ...geo], copy)
  const head = Buffer.alloc(8)
  head.write('II', 'latin1')
  head.writeUInt16LE(42, 2)
  head.writeUInt32LE(first, 4)
  return Buffer.concat([head, ...parts])
}

/** Stands in for the internet: hands out the asked-for bytes of made-up files. */
function serve(t, files) {
  t.mock.method(globalThis, 'fetch', async (url, { headers } = {}) => {
    const file = files(String(url))
    if (file === null) return new Response('', { status: 404 })
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(headers?.range ?? '') ?? []
    return from === undefined ? new Response(file) : new Response(file.subarray(Number(from), Number(to) + 1), { status: 206 })
  })
}
const SPOTS = [{ lat: 49.5, lon: 10.5 }, { lat: 46.5, lon: 13.5 }, { lat: 60, lon: 10 }]

test('reads only the spots it needs out of a map file', async (t) => {
  serve(t, () => tinyMap())
  const map = await openMap('https://example.test/map.tif')
  assert.deepEqual([map.west, map.north, map.levels.length], [10, 50, 2])
  assert.deepEqual(await valuesAt(map, SPOTS, 1), [1, 16, NaN])
  assert.equal(globalThis.fetch.mock.callCount(), 3)
})
test('uses the smaller copy when it is sharp enough', async (t) => {
  serve(t, () => tinyMap())
  const map = await openMap('https://example.test/map.tif')
  assert.equal(levelFor(map, 2).width, 2)
  assert.equal(levelFor(map, 0.1).width, 4)
  assert.deepEqual(await valuesAt(map, SPOTS, 2), [4, 16, NaN])
})
test('moves the map half a pixel when a file names the middle of its first pixel', async (t) => {
  serve(t, () => tinyMap({ isMiddle: true }))
  const map = await openMap('https://example.test/map.tif')
  assert.deepEqual([map.west, map.north], [9.5, 50.5])
})
test('a map file that does not exist or is laid out another way is null, and strange pixels are refused', async (t) => {
  const isElsewhere = Buffer.alloc(200)
  isElsewhere.write('II*\0', 'latin1')
  isElsewhere.writeUInt32LE(9999, 4)
  serve(t, (url) => (url.includes('old') ? isElsewhere : url.includes('strange') ? tinyMap({ packing: 34887 }) : null))
  assert.equal(await openMap('https://example.test/none.tif'), null)
  assert.equal(await openMap('https://example.test/old.tif'), null)
  assert.equal(await openMap('https://example.test/strange.tif'), null)
  assert.equal(await getPart('https://example.test/none.tif', 0, 10), null)
  assert.throws(() => unpackTile(deflateSync(Buffer.alloc(8)), { side: 2, tall: 2, bits: 16, packing: 8, trick: 1 }), /16 bits/)
})
test('names the map squares the way each source does', () => {
  assert.deepEqual([usgsSquare(HOME), copernicusSquare(HOME), landSquare(HOME)], ['n45w124', 'N44_00_W124_00', 'N42W126'])
  assert.deepEqual([usgsSquare({ lat: 13.4, lon: 144.7 }), landSquare({ lat: 13.4, lon: 144.7 })], ['n14e144', 'N12E144'])
})
test('leaves the ground empty when no map covers a landfill', async (t) => {
  serve(t, (url) => (url.includes('list-type') ? Buffer.from('<ListBucketResult/>') : null))
  const found = await groundColumns({ lat: 5.5, lon: -160.5 })
  assert.equal(Object.keys(found).length, 10)
  assert.ok(Object.values(found).every((v) => v === null))
})

test('ranks share ties, and the link runs from -1 to 1', () => {
  assert.deepEqual(ranks([5, 1, 5]), [2.5, 1, 2.5])
  near(linkBetween([1, 2, 3], [10, 20, 90]), 1)
  near(linkBetween([1, 2, 3], [3, 2, 1]), -1)
  assert.equal(linkBetween([1, 1], [1, 2]), 0)
})
test('the first look only uses landfills that have both numbers', () => {
  const features = { columns: [{ name: 'a', filled: 0.5 }], rows: [{ id: 1, a: 1 }, { id: 2, a: 2 }, { id: 3, a: null }, { id: 4, a: 9 }] }
  const [found] = firstLook(features, [1, 2, 3].map((id) => ({ id, seen: { kg: id } })))
  assert.deepEqual([found.count, Number(found.link.toFixed(6))], [2, 1])
})

/** Words that would mean something from the measuring got in. */
const FROM_MEASURING = /plume|seen|measured|sources\.json|world\.json|daysChecked/i
test('the saved file has a full row for every landfill and nothing from the measuring', async () => {
  const read = async (name) => JSON.parse(await readFile(new URL(`../data/${name}`, import.meta.url), 'utf8'))
  const [features, landfills] = await Promise.all([read('features.json'), read('raw/landfills.json')])
  const names = COLUMNS.map((c) => c.name)
  assert.deepEqual(features.rows.map((r) => r.id), landfills.map((l) => l.id))
  assert.ok(features.rows.every((r) => names.every((n) => r[n] === null || Number.isFinite(r[n]))))
  assert.deepEqual(features.columns.map((c) => c.name), names)
  assert.ok(COLUMNS.every((c) => SOURCES.some((s) => s.id === c.from)))
  assert.ok(!FROM_MEASURING.test(JSON.stringify([features.columns, features.sources])))
})
test('the script that gathers never opens anything from the measuring', async () => {
  const scripts = ['features', 'feature-own', 'feature-climate', 'feature-people', 'feature-ground', 'feature-mound', 'feature-columns', 'feature-tiff', 'feature-unpack']
  const texts = await Promise.all(scripts.map((name) => readFile(new URL(`../scripts/${name}.mjs`, import.meta.url), 'utf8')))
  assert.ok(texts.every((text) => !/plumes\.json|sources\.json|world\.json|gaps\.json|looks\.json|loadRaw|findGaps/.test(text)))
})
