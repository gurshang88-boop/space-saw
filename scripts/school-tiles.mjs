import { gunzipSync } from 'node:zlib'
import { distanceKm } from '../finder/geo.mjs'
import { spotIn, tilesAround } from './around.mjs'
import { getBytes, getJson, mapLimit } from './http.mjs'

/** Finds the schools near a place in the free OpenStreetMap tiles from OpenFreeMap, so nothing depends on a busy search server. */
const TILES = 'https://tiles.openfreemap.org/planet'
/** The first zoom that holds every school. */
const ZOOM = 14
const AT_ONCE = 6
const DIGITS = 5
const KM_PER_MILE = 1.609344
const GZIP = 0x1f
const tidy = (value) => Number(value.toFixed(DIGITS))

/** A map piece is packed as numbered fields. This walks through them: a number, or a run of bytes. */
export function* fieldsOf(bytes) {
  let at = 0
  const number = () => {
    let [value, scale] = [0, 1]
    for (;;) {
      const byte = bytes[at]
      if (byte === undefined) throw new Error('This map piece is cut short')
      at += 1
      value += (byte & 0x7f) * scale
      if (byte < 0x80) return value
      scale *= 128
    }
  }
  while (at < bytes.length) {
    const tag = number()
    const [field, kind] = [Math.floor(tag / 8), tag % 8]
    if (kind === 0) yield { field, value: number() }
    else if (kind === 2) {
      const size = number()
      yield { field, value: bytes.subarray(at, at + size) }
      at += size
    } else if (kind === 1 || kind === 5) {
      const size = kind === 1 ? 8 : 4
      yield { field, value: bytes.subarray(at, at + size) }
      at += size
    } else throw new Error(`Cannot read kind ${kind} in this map piece`)
  }
}

const all = (bytes, field) => [...fieldsOf(bytes)].filter((f) => f.field === field).map((f) => f.value)
const text = (bytes) => new TextDecoder().decode(bytes)
/** Packed numbers are the same as numbered fields without the numbers. */
function numbersIn(bytes) {
  const found = []
  let [value, scale] = [0, 1]
  for (const byte of bytes) {
    value += (byte & 0x7f) * scale
    scale *= 128
    if (byte < 0x80) {
      found.push(value)
      ;[value, scale] = [0, 1]
    }
  }
  return found
}
const signed = (n) => (n % 2 ? -(n + 1) / 2 : n / 2)
const LAYER = { ALL: 3, NAME: 1, FEATURE: 2, KEY: 3, VALUE: 4, EXTENT: 5 }
const FEATURE = { TAGS: 2, SHAPE: 4 }

/** Every school with a name in one map piece. */
export function schoolsIn(body, tile) {
  const plain = body[0] === GZIP ? gunzipSync(body) : body
  const layer = all(plain, LAYER.ALL).find((l) => text(all(l, LAYER.NAME)[0]) === 'poi')
  if (!layer) return []
  const keys = all(layer, LAYER.KEY).map(text)
  // Only words matter here. Numbers and yes or no values are left out.
  const values = all(layer, LAYER.VALUE).map((v) => { const [first] = fieldsOf(v); return first.field === 1 ? text(first.value) : null })
  const size = all(layer, LAYER.EXTENT)[0] ?? 4096
  return all(layer, LAYER.FEATURE).map((feature) => {
    const tags = numbersIn(all(feature, FEATURE.TAGS)[0] ?? [])
    const about = Object.fromEntries(Array.from({ length: tags.length / 2 }, (_, i) => [keys[tags[i * 2]], values[tags[i * 2 + 1]]]))
    const [, x, y] = numbersIn(all(feature, FEATURE.SHAPE)[0])
    const { lat, lon } = spotIn(tile, signed(x) / size, signed(y) / size)
    return { about, lat: tidy(lat), lon: tidy(lon) }
  }).filter(({ about }) => about.subclass === 'school' && about.name).map(({ about, lat, lon }) => ({ name: about.name, lat, lon }))
}

/** The map calls some places schools that no child goes to: old buildings, offices, storage rooms and colleges. */
const NOT_A_SCHOOL = /\(historical\)|warehouse|storage|\bbuilding\b|\bcollege\b(?! prep)|university|karate|taekwondo|martial arts|\bdance\b|driving school|barber|beauty|cosmetology|break area|band hall|(central|district|administrat\w*) (office|center|building)|bus (barn|garage)|maintenance/i
/** Real schools with one of those words in the name, like "Early College High School". */
const REALLY_IS = /elementary|middle|high school|academ|primary|^university school$/i
const IS_GONE = /\(historical\)|warehouse/i
export const isSchool = ({ name }) => !IS_GONE.test(name) && (REALLY_IS.test(name) || !NOT_A_SCHOOL.test(name))

/** The closest schools first. A school drawn twice, once as a dot and once as a building, counts once. */
export function closest(place, schools, miles) {
  const near = schools.map((s) => ({ ...s, miles: Number((distanceKm(place, s) / KM_PER_MILE).toFixed(1)) })).filter((s) => s.miles <= miles)
  return [...new Map(near.sort((a, b) => b.miles - a.miles).map((s) => [s.name, s])).values()].sort((a, b) => a.miles - b.miles)
}

/** Gives back a way to ask for the schools within some miles of a place. */
export async function schoolFinder() {
  const { tiles: [address] } = await getJson(TILES)
  return async (place, miles) => {
    const pieces = tilesAround(place, miles * KM_PER_MILE, ZOOM)
    const found = await mapLimit(pieces, AT_ONCE, async (tile) => schoolsIn(await getBytes(address.replace('{z}', tile.z).replace('{x}', tile.x).replace('{y}', tile.y)), tile))
    return closest(place, found.flat().filter(isSchool), miles)
  }
}
