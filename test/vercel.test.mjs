import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { test } from 'node:test'
import handler, { keepFor } from '../api/index.mjs'

const DAY = 86_400

test('photos stay at the edge for a month and wind for 15 minutes', () => {
  assert.equal(keepFor('/tiles/photo/1/0/0'), 30 * DAY)
  assert.equal(keepFor('/api/wind/1007054'), 900)
  assert.equal(keepFor('/anything-else'), 0)
})

test('good answers are kept at the edge and missing ones are not', async (t) => {
  // Arrange
  const server = createServer(handler)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const at = `http://127.0.0.1:${server.address().port}`

  // Act
  const [found, missing] = await Promise.all([fetch(`${at}/api/places?q=corvallis`), fetch(`${at}/api/gas/1/2024-01-01`)])

  // Assert
  assert.equal(found.status, 200)
  assert.equal(found.headers.get('vercel-cdn-cache-control'), `max-age=${DAY}`)
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('vercel-cdn-cache-control'), null)
})

test('the site on Vercel sends the same safety rules as the one at home', async () => {
  const [config, app] = await Promise.all(['../vercel.json', '../server/app.mjs'].map((name) => readFile(new URL(name, import.meta.url), 'utf8')))
  for (const { value } of JSON.parse(config).headers[0].headers) assert.ok(app.includes(value), value)
})
