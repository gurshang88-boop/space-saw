import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readFile } from 'node:fs/promises'
import { LEAST_COVERED, NEAR_KM, addUp, averageRate, blocksByLandfill, nearFinder, onlyOnce, tractOf } from '../finder/people.mjs'
import { distanceKm } from '../finder/geo.mjs'
import { STATES, fileIn, readState } from '../scripts/census-blocks.mjs'

const HOME = { id: 1, lat: 44.7, lon: -123.23 }
const NEXT_DOOR = { id: 2, lat: 44.71, lon: -123.23 }
const TRACT = '41003010100'
const OTHER_TRACT = '41003010200'
const block = (end, over = {}) => ({ id: `${TRACT}${end}`, people: 100, adults: 70, near: [1], ...over })

/** A row of the Census geography file with only the parts we read. */
const geoRow = ({ level = '750', row, code = '', people, lat = 44.7, lon = -123.23 }) => {
  const cells = new Map([[2, level], [7, row], [9, code], [90, people], [92, `+${lat}`], [93, lon]])
  return Array.from({ length: 97 }, (_, i) => cells.get(i) ?? '').join('|')
}
const countRow = (row, adults) => ['PLST', 'OR', '000', '02', row, adults, 1, 2].join('|')

/** A real little zip, so the reader is tested on the same kind of file the Census sends. */
function zipOf(files) {
  const parts = Object.entries(files).map(([name, text]) => ({ name: Buffer.from(name), body: deflateRawSync(Buffer.from(text, 'latin1')) }))
  const fronts = parts.map(({ name, body }) => {
    const head = Buffer.alloc(30)
    head.write('PK\x03\x04', 'latin1')
    head.writeUInt16LE(name.length, 26)
    return Buffer.concat([head, name, body])
  })
  const starts = fronts.map((_, i) => fronts.slice(0, i).reduce((sum, f) => sum + f.length, 0))
  const list = parts.map(({ name, body }, i) => {
    const row = Buffer.alloc(46)
    row.write('PK\x01\x02', 'latin1')
    row.writeUInt32LE(body.length, 20)
    row.writeUInt16LE(name.length, 28)
    row.writeUInt32LE(starts[i], 42)
    return Buffer.concat([row, name])
  })
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1')
  end.writeUInt16LE(parts.length, 10)
  end.writeUInt32LE(fronts.reduce((sum, f) => sum + f.length, 0), 16)
  return Buffer.concat([...fronts, ...list, end])
}
const stateZip = (geo, counts) => zipOf({ 'or000022020.pl': counts.join('\n'), 'orgeo2020.pl': `${geo.join('\n')}\n` })

test('names every landfill within 3 miles of a point and none past it', () => {
  const nearTo = nearFinder([HOME, NEXT_DOOR])
  const [inside, outside] = [0.043, 0.044].map((up) => ({ lat: HOME.lat - up, lon: HOME.lon }))
  assert.ok(distanceKm(HOME, inside) < NEAR_KM && distanceKm(HOME, outside) > NEAR_KM)
  assert.deepEqual(nearTo(HOME), [1, 2])
  assert.deepEqual(nearTo(inside), [1])
  assert.deepEqual(nearTo(outside), [])
})
test('finds the same neighbors as measuring to every landfill, even across map squares and far north', () => {
  const landfills = [{ id: 1, lat: 44.999, lon: -123.001 }, { id: 2, lat: 45.001, lon: -122.999 }, { id: 3, lat: 71.24, lon: -156.76 }, { id: 4, lat: 0.001, lon: 0.001 }]
  const nearTo = nearFinder(landfills)
  const spots = landfills.flatMap((l) => [-0.12, -0.04, 0, 0.04, 0.12].flatMap((up) => [-0.13, -0.05, 0, 0.05, 0.13].map((over) => ({ lat: l.lat + up, lon: l.lon + over }))))
  spots.forEach((spot) => assert.deepEqual(nearTo(spot).sort(), landfills.filter((l) => distanceKm(l, spot) <= NEAR_KM).map((l) => l.id)))
})
test('reads the tract from a block code, and ignores the county in Connecticut', () => {
  assert.equal(tractOf('410030101001000'), '41003010100')
  assert.equal(tractOf('090034001011000'), tractOf('09110400101'))
})
test('hands blocks to each landfill they are near', () => {
  const [mine, shared] = [block('1000'), block('1001', { near: [1, 2] })]
  const lists = blocksByLandfill([HOME, NEXT_DOOR, { id: 3 }], [mine, shared])
  assert.deepEqual([...lists], [[1, [mine, shared]], [2, [shared]], [3, []]])
})
test('counts a shared block once', () => {
  const [mine, shared] = [block('1000'), block('1001', { near: [1, 2] })]
  assert.deepEqual(onlyOnce([mine, shared, { ...shared }]), [mine, shared])
})
test('adds up people, kids and adults with asthma using each tract\'s own rate', () => {
  const blocks = [block('1000'), { ...block('1001'), id: `${OTHER_TRACT}1000`, people: 40, adults: 30 }]
  const sums = addUp(blocks, new Map([[TRACT, 10], [OTHER_TRACT, 20]]))
  assert.deepEqual(sums, { people: 140, kids: 40, adults: 100, covered: 1, asthma: 13, rate: 13 })
})
test('says nothing about asthma when CDC left out too many of the adults', () => {
  const blocks = [block('1000'), { ...block('1001'), id: `${OTHER_TRACT}1000` }]
  assert.deepEqual(addUp(blocks, new Map([[TRACT, 10]])), { people: 200, kids: 60, adults: 140, covered: 0.5, asthma: null, rate: null })
})
test('leaves a tiny place with no rate out of the asthma count and says how much was covered', () => {
  const blocks = [block('1000', { people: 1000, adults: 990 }), { ...block('1001'), id: `${OTHER_TRACT}1000`, people: 10, adults: 10 }]
  const sums = addUp(blocks, new Map([[TRACT, 10]]))
  assert.deepEqual([sums.asthma, sums.rate, sums.covered], [99, 10, 0.99])
})
test('a landfill with nobody near it gets zeros and no asthma number', () => {
  assert.deepEqual(addUp([], new Map()), { people: 0, kids: 0, adults: 0, covered: 0, asthma: null, rate: null })
})
test('big tracts count for more in the average rate, and tracts with no rate are skipped', () => {
  assert.equal(averageRate([{ adults: 300, rate: 10 }, { adults: 100, rate: 14 }, { adults: 999, rate: null }]), 11)
  assert.equal(averageRate([{ adults: 5, rate: null }]), null)
})
test('reads near blocks out of a Census zip and skips empty and far ones', async () => {
  const geo = [
    geoRow({ level: '040', row: '1', people: 110 }), geoRow({ level: '140', row: '2', people: 110 }), geoRow({ row: '3', code: `${TRACT}1000`, people: 60 }),
    geoRow({ row: '4', code: `${TRACT}1001`, people: 50, lat: 45.7 }), geoRow({ row: '5', code: `${TRACT}1002`, people: 0 }),
  ]
  const zip = stateZip(geo, [countRow('1', 90), countRow('3', 45), countRow('4', 40), countRow('5', 0)])
  assert.deepEqual(await readState('or', zip, nearFinder([HOME])), [{ id: `${TRACT}1000`, lat: 44.7, lon: -123.23, people: 60, near: [1], adults: 45 }])
})
test('stops when a state does not add up, or a block has more adults than people', async () => {
  const [state, home] = [geoRow({ level: '040', row: '1', people: 60 }), geoRow({ row: '3', code: `${TRACT}1000`, people: 60 })]
  const nearTo = nearFinder([HOME])
  await assert.rejects(readState('or', stateZip([geoRow({ level: '040', row: '1', people: 99 }), home], []), nearTo), /add up to 60 people but the Census says 99/)
  await assert.rejects(readState('or', stateZip([state, home], [countRow('3', 61)]), nearTo), /60 people but 61 adults/)
  await assert.rejects(readState('or', stateZip([state, home], []), nearTo), /60 people but undefined adults/)
})
test('says so when the file is not a zip or is missing a part', () => {
  assert.throws(() => fileIn(Buffer.from('<html>busy</html>'), 'orgeo2020.pl'), /not a zip/)
  assert.throws(() => fileIn(zipOf({ 'a.pl': 'x' }), 'orgeo2020.pl'), /missing/)
})
test('covers 50 states, Washington DC and Puerto Rico', () => assert.equal(new Set(STATES).size, 52))
test('the saved file has whole numbers for every landfill, and no asthma number where CDC has none', async () => {
  const { landfills, total, usRate } = JSON.parse(await readFile(new URL('../web/data/health.json', import.meta.url), 'utf8'))
  const all = Object.values(landfills)
  assert.equal(all.length, total.landfills)
  assert.ok(usRate > 0)
  all.forEach((l) => {
    assert.ok(Number.isInteger(l.kids) && Number.isInteger(l.adults) && l.kids >= 0)
    assert.equal(l.asthma === null, l.covered < LEAST_COVERED)
    assert.ok(l.asthma === null || l.asthma <= l.adults)
  })
  assert.ok(total.kids <= all.reduce((sum, l) => sum + l.kids, 0))
})
