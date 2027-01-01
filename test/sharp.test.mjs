import test from 'node:test'
import assert from 'node:assert/strict'
import { freshCache } from './help/cache-folder.mjs'
import { bytes, fakeNet, json, refused } from './help/net.mjs'

freshCache()
const { SHARP, sharpTile } = await import('../server/sharp.mjs')

/** A pretend photo server. It hands out numbered tickets, only the newest one works, and it has no photos of x = 404. */
let newest = 0
function photoServer(t, { isShut = false } = {}) {
  const asked = fakeNet(t, (address, { method, body }) => {
    if (method === 'POST') {
      if (isShut) return refused(503)
      assert.equal(JSON.parse(body).sortby[0].direction, 'desc')
      newest += 1
      return json({ searchid: `ticket-${newest}` })
    }
    const isGood = address.includes(`/ticket-${newest}/`) && !address.includes('/404/')
    return isGood ? bytes(`photo from ticket-${newest}`) : refused(404)
  })
  return { tickets: () => asked.filter((a) => a.endsWith('/register')).length, photos: () => asked.filter((a) => a.includes('/tiles/')) }
}
const expire = () => { newest += 1 }

test('two pieces at once are asked for with one ticket', async (t) => {
  const server = photoServer(t)
  const pieces = await Promise.all([sharpTile(14, 1, 2), sharpTile(14, 1, 3)])
  assert.deepEqual(pieces.map(String), ['photo from ticket-1', 'photo from ticket-1'])
  assert.equal(server.tickets(), 1)
  // They are asked for at the same moment, so either one can come first.
  assert.ok(server.photos().some((url) => /\/ticket-1\/tiles\/14\/1\/2@2x/.test(url)))
})
test('a piece that was seen before comes from disk', async (t) => {
  const server = photoServer(t)
  const pieces = [await sharpTile(14, 9, 9), await sharpTile(14, 9, 9)]
  assert.equal(String(pieces[0]), String(pieces[1]))
  assert.equal(server.photos().length, 1)
})
test('an expired ticket is swapped for a new one, and the piece still comes', async (t) => {
  expire()
  const server = photoServer(t)
  const piece = await sharpTile(14, 5, 5)
  assert.equal(String(piece), `photo from ticket-${newest}`)
  assert.deepEqual([server.tickets(), server.photos().length], [1, 2])
})
test('a place no plane has flown is passed on as missing, without asking forever', async (t) => {
  const server = photoServer(t)
  await assert.rejects(sharpTile(14, 404, 1), { status: 404 })
  assert.ok(server.photos().length <= 2)
})
test('says so when the photo server is down, and tries again next time', async (t) => {
  expire()
  photoServer(t, { isShut: true })
  await assert.rejects(sharpTile(14, 6, 6), /photo server said 503/)
  photoServer(t)
  assert.equal(String(await sharpTile(14, 6, 6)), `photo from ticket-${newest}`)
})
test('any other trouble is passed on without giving up a good ticket', async (t) => {
  const asked = fakeNet(t, () => refused(403))
  await assert.rejects(sharpTile(14, 7, 7), { status: 403 })
  assert.equal(asked.length, 1)
})
test('covers the zooms close to a landfill', () => assert.ok(SHARP.min < SHARP.max))
