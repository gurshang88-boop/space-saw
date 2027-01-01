import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { closest, fieldsOf, isSchool, schoolsIn } from '../scripts/school-tiles.mjs'

/** Writes a tiny map piece the way the real ones are packed. */
const number = (value) => (value < 128 ? [value] : [(value % 128) + 128, ...number(Math.floor(value / 128))])
const run = (field, bytes) => [...number(field * 8 + 2), ...number(bytes.length), ...bytes]
const plain = (field, value) => [...number(field * 8), ...number(value)]
const text = (field, words) => run(field, [...Buffer.from(words)])
const KEYS = ['name', 'subclass']
const VALUES = ['Oak School', 'school', 'Corner Shop', 'shop']
const feature = (tags, [x, y]) => run(2, [...run(2, tags.flatMap(number)), ...plain(3, 1), ...run(4, [9, x * 2, y * 2].flatMap(number))])
const layer = (name, features) => run(3, [...text(1, name), ...features.flat(), ...KEYS.flatMap((k) => text(3, k)), ...VALUES.flatMap((v) => run(4, text(1, v))), ...run(4, plain(5, 3)), ...plain(5, 4096)])
const TILE = { z: 14, x: 2583, y: 5905 }

test('finds the schools in a map piece, squeezed or not', () => {
  const body = Buffer.from([...layer('water', []), ...layer('poi', [feature([0, 0, 1, 1], [2048, 2048]), feature([0, 2, 1, 3], [10, 10]), feature([1, 1], [5, 5])])])
  const found = schoolsIn(body, TILE)
  assert.deepEqual(found.map((s) => s.name), ['Oak School'])
  assert.deepEqual(schoolsIn(gzipSync(body), TILE), found)
  assert.ok(Math.abs(found[0].lat - 44.7) < 1 && Math.abs(found[0].lon + 123.2) < 0.2)
})
test('a map piece with no places has no schools', () => {
  assert.deepEqual(schoolsIn(Buffer.from(layer('water', [])), TILE), [])
  assert.deepEqual(schoolsIn(Buffer.alloc(0), TILE), [])
})
test('says so when a map piece is cut short or broken', () => {
  assert.throws(() => [...fieldsOf(Buffer.from([0x88]))], /cut short/)
  assert.throws(() => [...fieldsOf(Buffer.from([0x0b]))], /kind 3/)
})
test('counts a school once and leaves out the ones too far away', () => {
  const place = { lat: 40, lon: -80 }
  const near = closest(place, [{ name: 'A', lat: 40.02, lon: -80 }, { name: 'A', lat: 40.01, lon: -80 }, { name: 'B', lat: 40.005, lon: -80 }, { name: 'C', lat: 41, lon: -80 }], 3)
  assert.deepEqual(near, [{ name: 'B', lat: 40.005, lon: -80, miles: 0.3 }, { name: 'A', lat: 40.01, lon: -80, miles: 0.7 }])
})
test('leaves out places on the map that are not schools, and keeps real ones with odd names', () => {
  const [no, yes] = [['FUSD Warehouse', 'Storage', 'Karate International', 'Kleis Elementary School (historical)', 'Walker State Technical College', 'Columbus Powell Central Office'], ['University City High School', 'University School', 'Guy M. Sconzo Early College High School', 'Santiam Christian Schools', 'Pitcairn Building Plus Three Elementary School', 'Hill School']]
  assert.deepEqual(no.filter((name) => isSchool({ name })), [])
  assert.deepEqual(yes.filter((name) => !isSchool({ name })), [])
})
