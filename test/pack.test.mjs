import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { filesFor, isWorthPacking } from '../scripts/pack.mjs'

test('photos are one file, and far away hills are two', () => {
  assert.deepEqual(filesFor('tiles/sharp/15/1/2'), ['tiles/sharp/15/1/2'])
  assert.deepEqual(filesFor('tiles/ground/12/1/2'), ['tiles/ground/12/1/2', 'tiles/level/12/1/2'])
  assert.deepEqual(filesFor('tiles/ground/16/1/2'), ['tiles/laser/16/1/2'])
})

test('the packed pieces go up with the site, and stay out of the repo', async () => {
  const [config, ignored] = await Promise.all(['../vercel.json', '../.gitignore'].map((name) => readFile(new URL(name, import.meta.url), 'utf8')))
  assert.match(JSON.parse(config).functions['api/index.mjs'].includeFiles, /data\/packed\/\*\*/)
  assert.match(ignored, /^data\/packed\/$/m)
})

test('packs only the pieces that are slow to get, so the upload stays small', () => {
  const worth = ['tiles/sharp/17/1/2', 'tiles/ground/15/1/2', 'tiles/photo/13/1/2'].filter(isWorthPacking)
  const not = ['tiles/ground/12/1/2', 'tiles/photo/8/1/2', 'tiles/buildings/14/1/2'].filter(isWorthPacking)
  assert.equal(worth.length, 3)
  assert.deepEqual(not, [])
})
