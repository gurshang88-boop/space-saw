import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { browse } from './help/browse.mjs'
import { freshCache } from './help/cache-folder.mjs'
import { bytes, fakeNet, refused } from './help/net.mjs'

freshCache()
const { createApp, fileFor } = await import('../server/app.mjs')
const WORLD = JSON.parse(await readFile(new URL('../web/data/world.json', import.meta.url), 'utf8'))
const LANDFILL = (WORLD.dumps ?? WORLD.landfills)[0]
/** The first bytes of any PNG, which is all it takes to know one. */
const PICTURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
/** Every way we could think of to climb out of the web folder. */
const ESCAPES = [
  '/../package.json', '/../../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%2e%2e%2fpackage.json', '/js/..%2f..%2fpackage.json', '/js/%2e%2e%2f%2e%2e%2fdata%2fplaces.json',
  '/..%5cpackage.json', '/%252e%252e/package.json', '//package.json/../../package.json', '/..%2fweb-secrets/page.html', '/%2fetc%2fpasswd', '/....//package.json',
]

test('the front address is the first page, and folders inside web/ work', () => {
  assert.equal(basename(fileFor('/')), 'index.html')
  assert.match(fileFor('/js/main.js?v=2'), /web[\\/]js[\\/]main\.js$/)
})
test('no address leads out of the web folder', () => {
  const web = fileFor('/').slice(0, -'index.html'.length)
  ESCAPES.forEach((address) => {
    const file = fileFor(address)
    assert.ok(file === null || file.startsWith(web), `${address} gave ${file}`)
  })
})
test('only hands out kinds of files a page needs', () => {
  assert.deepEqual(['/js', '/notes.md', '/.env', '/js/main.mjs', '/%E0%A4%A'].map(fileFor), [null, null, null, null, null])
})

test('serves the page with its safety headers', async (t) => {
  const get = await browse(t, createApp())
  const { status, headers, text } = await get('/')
  assert.equal(status, 200)
  assert.match(headers['content-type'], /text\/html/)
  assert.match(headers['content-security-policy'], /default-src 'self'/)
  assert.equal(headers['x-content-type-options'], 'nosniff')
  assert.match(text, /<html/i)
})
test('escapes and missing files are "not found", and show nothing', async (t) => {
  const get = await browse(t, createApp())
  const answers = await Promise.all([...ESCAPES, '/nothing.html', '/api/wind/999999999', '/tiles/photo/1/9/9'].map((path) => get(path)))
  answers.forEach(({ status, text }) => {
    assert.equal(status, 404)
    assert.equal(text, 'Not found.')
  })
})
test('answers the API as JSON, and never lets the browser keep an old answer', async (t) => {
  const get = await browse(t, createApp())
  const { headers, text } = await get('/api/places?q=salem')
  assert.match(headers['content-type'], /application\/json/)
  assert.equal(headers['cache-control'], 'no-cache')
  assert.ok(JSON.parse(text).length > 0)
})
test('map pieces can be kept for a day', async (t) => {
  fakeNet(t, () => bytes(PICTURE))
  const get = await browse(t, createApp())
  const { status, headers, text } = await get('/tiles/ground/5/7/11')
  assert.deepEqual([status, headers['content-type'], headers['cache-control'], text], [200, 'image/png', 'max-age=86400', PICTURE.toString()])
})
test('only reads. HEAD gives the headers alone, and anything else is refused', async (t) => {
  const get = await browse(t, createApp())
  const [head, post, remove] = await Promise.all([get('/', 'HEAD'), get('/', 'POST'), get('/js/main.js', 'DELETE')])
  assert.deepEqual([head.status, head.text], [200, ''])
  assert.deepEqual([post.status, remove.status], [405, 405])
})
test('when something outside breaks, it says so in plain words and keeps the details to itself', async (t) => {
  fakeNet(t, () => refused(400))
  const logged = t.mock.method(process.stderr, 'write', () => true)
  const get = await browse(t, createApp())
  const { status, text } = await get(`/api/wind/${LANDFILL.id}`)
  assert.equal(status, 502)
  assert.doesNotMatch(text, /open-meteo|http/)
  assert.match(String(logged.mock.calls[0].arguments[0]), /open-meteo/)
})
