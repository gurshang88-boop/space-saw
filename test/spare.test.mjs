import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { deflateSync, inflateSync } from 'node:zlib'
import { spotIn, tileAt } from '../scripts/around.mjs'
import { EARTH_ZOOM, SIDE, earthColors, earthTile, readJpeg } from '../scripts/earth.mjs'
import { isInside, shapeScene, squaresFor } from '../scripts/spare.mjs'
import { toPng } from '../server/png.mjs'
import { SCENE_M, folderOf, lonLatToUtm, scenesNear, sizeFor, sizesIn, spareTile } from '../server/spare.mjs'
import { utmToLonLat } from '../server/utm.mjs'

const HOME = { lat: 44.7, lon: -123.23 }
const SCENE = 'S2A_10TDQ_20250705_1_L2A'
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

/** Undoes toPng, so a picture can be checked pixel by pixel. */
function readPng(file) {
  const [width, height, size] = [file.readUInt32BE(16), file.readUInt32BE(20), file.readUInt32BE(33)]
  const rows = inflateSync(file.subarray(41, 41 + size))
  const row = width * 3 + 1
  const colors = new Uint8Array(width * height * 3)
  for (let y = 0; y < height; y += 1) for (let i = 0; i < width * 3; i += 1) colors[y * width * 3 + i] = rows[y * row + 1 + i] + (i < 3 ? 0 : colors[y * width * 3 + i - 3])
  return { width, height, at: (x, y) => [...colors.subarray((y * width + x) * 3, (y * width + x) * 3 + 3)] }
}

/** A small scene file laid out like the real ones: one picture, one block, colors that say where each pixel is. */
const WIDTH = 549
const BLOCK = 560
const colorAt = (x, y) => [20 + Math.floor((x / WIDTH) * 200), 20 + Math.floor((y / WIDTH) * 200), 90]
function sceneFile(color = colorAt) {
  const block = Buffer.alloc(BLOCK * BLOCK * 3)
  for (let y = 0; y < WIDTH; y += 1) for (let x = 0; x < WIDTH; x += 1) block.set(color(x, y), (y * BLOCK + x) * 3)
  for (let i = block.length - 1; i >= 0; i -= 1) if (i % (BLOCK * 3) >= 3) block[i] -= block[i - 3]
  const packed = deflateSync(block)
  const tags = [[256, WIDTH], [257, WIDTH], [258, 8], [259, 8], [317, 2], [322, BLOCK], [323, BLOCK], [324, 200], [325, packed.length]]
  const head = Buffer.alloc(200)
  head.write('II*\0', 0, 'latin1')
  head.writeUInt32LE(8, 4)
  head.writeUInt16LE(tags.length, 8)
  tags.forEach(([tag, value], i) => {
    head.writeUInt16LE(tag, 10 + i * 12)
    head.writeUInt16LE(4, 12 + i * 12)
    head.writeUInt32LE(1, 14 + i * 12)
    head.writeUInt32LE(value, 18 + i * 12)
  })
  return Buffer.concat([head, packed])
}
const serve = (file) => {
  globalThis.fetch = async (_, { headers }) => {
    const [from, to] = headers.range.slice('bytes='.length).split('-').map(Number)
    return new Response(file.subarray(from, to + 1), { status: 206 })
  }
}

test('UTM and back again lands on the same spot', () => {
  for (const [lon, lat, zone] of [[-123.23, 44.7, 10], [-119.5, 34, 10], [-65.8, 18.1, 20], [-149.6, 61.3, 6]]) {
    const [backLon, backLat] = utmToLonLat(...lonLatToUtm({ lon, lat }, zone), zone)
    assert.ok(Math.abs(backLon - lon) < 1e-6 && Math.abs(backLat - lat) < 1e-6)
  }
})
test('finds the folder of a scene from its name, and refuses anything else', () => {
  assert.equal(folderOf(SCENE), `https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/10/T/DQ/2025/7/${SCENE}`)
  assert.throws(() => folderOf('../../secret'), /Not a scene name/)
})
test('reads the sizes in a scene file and picks the smallest that is sharp enough', () => {
  const [only] = sizesIn(sceneFile())
  assert.equal(only.width, WIDTH)
  assert.equal(only.step, SCENE_M / WIDTH)
  const sizes = [{ step: 10 }, { step: 20 }, { step: 40 }]
  assert.equal(sizeFor(sizes, 27).step, 20)
  assert.equal(sizeFor(sizes, 6).step, 10)
})
test('puts the closest landfill first and leaves out ones too far away', () => {
  const places = [{ lat: 45, lon: -123, scenes: ['b', 'a'] }, { ...HOME, scenes: ['a'] }, { lat: 30, lon: -90, scenes: ['c'] }]
  assert.deepEqual(scenesNear(HOME, places), ['a', 'b'])
})
test('a PNG has the size and the colors it was given', () => {
  const picture = readPng(toPng(Uint8Array.from([255, 0, 10, 1, 2, 3, 9, 8, 7, 0, 255, 0]), 2, 2))
  assert.deepEqual([picture.width, picture.height], [2, 2])
  assert.deepEqual([picture.at(0, 0), picture.at(1, 0), picture.at(0, 1), picture.at(1, 1)], [[255, 0, 10], [1, 2, 3], [9, 8, 7], [0, 255, 0]])
  assert.throws(() => toPng(new Uint8Array(5), 2, 2), /not the size/)
})
test('the Earth that ships covers the whole world, and closer up only the US', async () => {
  for (const z of [0, 1, 2, 3, 4]) for (let x = 0; x < 2 ** z; x += 1) assert.ok(await earthTile(z, x, 2 ** z - 1))
  assert.ok(await earthTile(EARTH_ZOOM, 10, 23))
  assert.equal(await earthTile(EARTH_ZOOM, 40, 23), null)
})
test('unpacks a JPEG: the Pacific is blue and Oregon is not', async () => {
  const { width, height, data } = readJpeg(await earthTile(EARTH_ZOOM, 9, 23))
  const ocean = [...data.subarray((128 * width + 20) * 3, (128 * width + 20) * 3 + 3)]
  assert.deepEqual([width, height], [SIDE, SIDE])
  assert.ok(ocean[2] > 2 * ocean[0])
  assert.throws(() => readJpeg(Buffer.from('not a picture at all')), /Not a JPEG/)
})
test('stretched Earth matches the piece it came from, and is null where none ships', async () => {
  const { data } = readJpeg(await earthTile(EARTH_ZOOM, 10, 23))
  const near = await earthColors(9, 80, 184)
  assert.ok(Math.abs(near[0] - data[0]) < 1)
  assert.equal(await earthColors(9, 400, 184), null)
})
test('nearly every landfill has a scene, and that scene really holds it', async () => {
  // Arrange
  const [{ scenes, landfills }, { dumps }] = await Promise.all(['../data/spare.json', '../web/data/world.json'].map(async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'))))
  // Act
  const covered = dumps.filter((d) => landfills[d.id])
  const outside = covered.filter((d) => {
    const scene = scenes[landfills[d.id][0]]
    const [east, north] = lonLatToUtm(d, scene.zone)
    return Math.min(east - scene.left, scene.top - north, scene.left + SCENE_M - east, north - scene.top + SCENE_M) <= 0
  })
  // Assert
  assert.ok(covered.length > dumps.length * 0.95, 'Run "node scripts/spare.mjs" to pick scenes for new landfills')
  assert.deepEqual(outside.map((d) => d.name), [])
})
test('a spare piece shows the right part of the scene in the right place', async () => {
  // Arrange
  const { scenes, landfills } = JSON.parse(await readFile(new URL('../data/spare.json', import.meta.url), 'utf8'))
  const scene = scenes[landfills[1007054][0]]
  serve(sceneFile())
  const piece = { z: 9, ...tileAt(HOME, 9) }
  // Act
  const picture = readPng(await spareTile(piece.z, piece.x, piece.y))
  // Assert
  for (const [x, y] of [[100, 100], [200, 60], [60, 200]]) {
    const [east, north] = lonLatToUtm(spotIn(piece, (x + 0.5) / SIDE, (y + 0.5) / SIDE), scene.zone)
    const [column, row] = [(east - scene.left) / (SCENE_M / WIDTH), (scene.top - north) / (SCENE_M / WIDTH)]
    if (Math.min(column, row, WIDTH - column, WIDTH - row) < 60) continue
    const [red, green] = picture.at(x, y)
    const [wantRed, wantGreen] = colorAt(column, row)
    assert.ok(Math.abs(red - wantRed) <= 2 && Math.abs(green - wantGreen) <= 2, `${red},${green} is not ${wantRed},${wantGreen}`)
  }
})
test('there is no spare piece far from every landfill', async () => {
  globalThis.fetch = async () => { throw new Error('nothing should be asked for') }
  assert.equal(await spareTile(9, 0, 100), null)
})
test('a landfill near an edge is offered the square it sits deepest inside first', () => {
  const [first, ...rest] = squaresFor(HOME)
  assert.equal(`${first.zone}${first.band}${first.letters}`, '10TDQ')
  assert.ok(rest.every((square) => square.margin <= first.margin))
  assert.ok(squaresFor({ lat: 39.97, lon: -77.56 }).some((square) => square.band === 'T'))
})
test('knows what is inside an outline', () => {
  const outline = [[-124, 45], [-124, 44], [-123, 44], [-123, 45], [-124, 45]]
  assert.equal(isInside(HOME, outline), true)
  assert.equal(isInside({ lat: 44.7, lon: -122 }, outline), false)
})
test('drops scenes under too much cloud or with no outline', () => {
  const note = { id: SCENE, geometry: { type: 'Polygon', coordinates: [[[0, 0]]] }, properties: { 'eo:cloud_cover': 1.234, datetime: '2025-07-05T19:00:00Z' } }
  const square = { zone: 10, left: 1, top: 2 }
  assert.deepEqual(shapeScene(note, square), { id: SCENE, ...square, day: '2025-07-05', cloud: 1.23, empty: 0, green: 0, outline: [[0, 0]] })
  assert.equal(shapeScene({ ...note, properties: { ...note.properties, 'eo:cloud_cover': 80 } }, square), null)
  assert.equal(shapeScene({ ...note, geometry: null }, square), null)
  assert.equal(shapeScene(null, square), null)
})
