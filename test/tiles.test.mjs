import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Everything here saves into a folder of its own and talks to a pretend internet. */
process.env.SPACE_SAW_CACHE = await mkdtemp(join(tmpdir(), 'space-saw-tiles-'))
const { createGuard, tile, typeOf } = await import('../server/tiles.mjs')
const { toPng } = await import('../server/png.mjs')
const { readPng } = await import('../server/read-png.mjs')

const FOLDER = process.env.SPACE_SAW_CACHE
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
const WEBP = Buffer.from('RIFF1234WEBP')
const MINUTE = 60_000
const realFetch = globalThis.fetch
const isSaved = (name) => access(join(FOLDER, name)).then(() => true, () => false)
const quiet = { tell: () => {} }
const broken = () => Promise.reject(new Error('fetch failed'))
let asked = []

/** answers is a function from address to a body, or it throws. */
function pretend(answers) {
  asked = []
  globalThis.fetch = async (url) => {
    asked = [...asked, String(url)]
    return new Response(await answers(String(url)))
  }
}
/** Each test starts two minutes later, so no server is still on a break from the one before. */
let clock = Date.parse('2026-01-01T00:00:00Z')
beforeEach((t) => {
  clock += 2 * MINUTE
  t.mock.timers.enable({ apis: ['Date'], now: clock })
  t.mock.method(process.stderr, 'write', () => true)
})
afterEach(() => { globalThis.fetch = realFetch })

test('a guard stops asking after three failures in a row, for a minute', async () => {
  // Arrange
  let now = 0
  let asks = 0
  const said = []
  const guard = createGuard('photo', { restMs: MINUTE, now: () => now, tell: (words) => said.push(words) })
  const fail = () => { asks += 1; return broken() }
  // Act
  for (let i = 0; i < 6; i += 1) await assert.rejects(guard(fail))
  // Assert
  assert.equal(asks, 3)
  assert.equal(said.length, 1)
  assert.match(said[0], /photo server is not answering/)
})
test('after the break only one piece checks, and all are let in once it is back', async () => {
  let now = 0
  const guard = createGuard('photo', { restMs: MINUTE, now: () => now, ...quiet })
  for (let i = 0; i < 3; i += 1) await assert.rejects(guard(broken))
  now += MINUTE
  let answer
  const checking = guard(() => new Promise((done) => { answer = done }))
  await assert.rejects(guard(async () => 'second'), /not answering/)
  answer('first')
  assert.equal(await checking, 'first')
  assert.equal(await guard(async () => 'third'), 'third')
})
test('"no such piece" is an answer, so it never counts as a failure', async () => {
  const guard = createGuard('photo', { ...quiet })
  const missing = () => Promise.reject(Object.assign(new Error('404'), { status: 404 }))
  for (let i = 0; i < 5; i += 1) await assert.rejects(guard(missing), /404/)
})
test('names a picture after what is really inside it', () => {
  assert.equal(typeOf(JPEG), 'image/jpeg')
  assert.equal(typeOf(PNG), 'image/png')
  assert.equal(typeOf(WEBP), 'image/webp')
  assert.equal(typeOf(Buffer.from([0x1a, 0x02])), 'application/x-protobuf')
})
test('says no to kinds and places that do not exist', async () => {
  assert.equal(await tile('constructor', 1, 0, 0), null)
  assert.equal(await tile('photo', 17, 0, 0), null)
  assert.equal(await tile('photo', 1, 2, 0), null)
  assert.equal(await tile('buildings', 13, 0, 0), null)
})
test('a real photo is saved and then comes from disk', async () => {
  pretend(async () => PNG)
  const first = await tile('photo', 3, 1, 2)
  const second = await tile('photo', 3, 1, 2)
  assert.equal(first.type, 'image/png')
  assert.equal(first.isSpare, undefined)
  assert.deepEqual(second.body, PNG)
  assert.equal(asked.length, 1)
  assert.match(asked[0], /nationalmap\.gov.*\/tile\/3\/2\/1$/)
})
test('with no photo server the Earth that ships is shown, and is never saved as the real photo', async () => {
  pretend(broken)
  const found = await tile('photo', 4, 2, 5)
  assert.equal(found.type, 'image/jpeg')
  assert.equal(found.isSpare, true)
  assert.ok(found.body.length > 1000)
  assert.equal(await isSaved('tiles/photo/4/2/5'), false)
})
test('the real photo gets its turn once the server is back', async (t) => {
  pretend(broken)
  for (let x = 0; x < 6; x += 1) await tile('photo', 4, x, 6)
  assert.ok(asked.length <= 3)
  t.mock.timers.setTime(clock + 2 * MINUTE)
  clock += 2 * MINUTE
  pretend(async () => JPEG)
  const found = await tile('photo', 4, 0, 6)
  assert.equal(found.isSpare, undefined)
  assert.equal(await isSaved('tiles/photo/4/0/6'), true)
})
test('between the far and the close pictures, the Earth that ships is stretched', async () => {
  pretend(broken)
  const found = await tile('photo', 8, 40, 92)
  assert.equal(found.type, 'image/png')
  assert.equal(found.isSpare, true)
})
test('very close up a saved spare piece is stretched, with no internet and nothing new saved', async () => {
  // Arrange: the left half of the saved piece is red, the right half is blue
  pretend(broken)
  const side = 256
  const colors = Uint8Array.from({ length: side * side * 3 }, (_, i) => (i % 3 === (Math.floor(i / 3) % side < side / 2 ? 0 : 2) ? 200 : 0))
  await mkdir(join(FOLDER, 'tiles/spare/14/4368'), { recursive: true })
  await writeFile(join(FOLDER, 'tiles/spare/14/4368/6538'), toPng(colors, side, side))
  // Act
  const [left, right] = [await tile('photo', 16, 4368 * 4, 6538 * 4), await tile('photo', 16, 4368 * 4 + 3, 6538 * 4)]
  // Assert
  assert.equal(left.isSpare, true)
  assert.deepEqual([...readPng(left.body).pixels.subarray(0, 3)], [200, 0, 0])
  assert.deepEqual([...readPng(right.body).pixels.subarray(0, 3)], [0, 0, 200])
  assert.equal(await isSaved(`tiles/spare/16/${4368 * 4}/${6538 * 4}`), false)
})
test('where nothing ships and nothing can be loaded, there is simply no piece', async () => {
  pretend(broken)
  assert.equal(await tile('photo', 7, 0, 0), null)
  assert.equal(await tile('photo', 14, 2583, 5912), null)
  assert.equal(await isSaved('tiles/spare/14/2583/5912'), false)
})
test('far from every landfill a close piece is the stretched Earth, and is not saved', async () => {
  pretend(broken)
  const found = await tile('photo', 9, 100, 170)
  assert.equal(found.type, 'image/png')
  assert.equal(await isSaved('tiles/spare/9/100/170'), false)
})
test('an unreachable sharp photo server means no piece, not an error, and it is not asked again right away', async () => {
  pretend(broken)
  for (let x = 0; x < 8; x += 1) assert.equal(await tile('sharp', 14, 2583 + x, 5912), null)
  assert.ok(asked.length <= 3)
})
test('sharp photos saved earlier still work while the server is out of reach', async () => {
  pretend(broken)
  for (let x = 0; x < 4; x += 1) await tile('sharp', 15, x, 1)
  await mkdir(join(FOLDER, 'tiles/sharp/15/9'), { recursive: true })
  await writeFile(join(FOLDER, 'tiles/sharp/15/9/9'), WEBP)
  assert.deepEqual(await tile('sharp', 15, 9, 9), { body: WEBP, type: 'image/webp' })
})
test('hills and buildings are saved as they come', async () => {
  const flat = toPng(new Uint8Array(4 * 4 * 3).fill(128), 4, 4)
  pretend(async (url) => (url.endsWith('/planet') ? JSON.stringify({ tiles: ['https://buildings.test/{z}/{x}/{y}.pbf'] }) : flat))
  assert.equal((await tile('ground', 5, 1, 2)).type, 'image/png')
  await tile('buildings', 14, 3, 4)
  assert.deepEqual(asked.slice(1), ['https://tiles.openfreemap.org/planet', 'https://buildings.test/14/3/4.pbf'])
  assert.equal(await isSaved('tiles/buildings/14/3/4'), true)
})
test('close-up ground that was never measured by laser is left out, so the coarser ground stays', async () => {
  pretend(() => broken())
  assert.equal(await tile('ground', 15, 10, 10), null)
  assert.ok(asked.length > 0 && asked.every((url) => url.includes('elevation.nationalmap.gov')))
  assert.equal(await isSaved('tiles/laser/15/10/10'), false)
})
test('there is no ground closer than the lasers saw', async () => {
  pretend(() => PNG)
  assert.equal(await tile('ground', 17, 10, 10), null)
  assert.equal(asked.length, 0)
})

test('the soft Earth comes from the project itself, and never asks the internet', async () => {
  pretend(broken)
  const found = await tile('soft', 2, 0, 1)
  assert.equal(found.type, 'image/jpeg')
  assert.equal(await tile('soft', 7, 0, 0), null)
  assert.equal((await tile('soft', 5, 8, 14)).type, 'image/png', 'open ocean is a plain dark piece, not an error')
  assert.deepEqual(asked, [])
})
