import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { freshCache } from './help/cache-folder.mjs'
import { later } from './help/net.mjs'

const FOLDER = freshCache()
const { cached, cachedJson, savedJson } = await import('../server/cache.mjs')
const onDisk = (name) => readFileSync(join(FOLDER, name), 'utf8')
const never = () => assert.fail('should have come from the saved copy')

test('makes something once, then reads the saved copy', async () => {
  const first = await cached('once/a.txt', async () => 'hello')
  const second = await cached('once/a.txt', never)
  assert.ok(Buffer.isBuffer(first))
  assert.deepEqual([first.toString(), second.toString(), onDisk('once/a.txt')], ['hello', 'hello', 'hello'])
})
test('leaves no half-written drafts behind', async () => {
  await cached('drafts/a.bin', async () => Buffer.from([1, 2, 3]))
  assert.deepEqual(readdirSync(join(FOLDER, 'drafts')), ['a.bin'])
})
test('two people asking at once share the same work', async () => {
  const { answer, arrive } = later()
  let made = 0
  const make = () => {
    made += 1
    return answer
  }
  const both = Promise.all([cached('shared.txt', make), cached('shared.txt', make)])
  arrive('one')
  assert.deepEqual((await both).map(String), ['one', 'one'])
  assert.equal(made, 1)
})
test('different names never share', async () => {
  const both = await Promise.all([cached('left.txt', async () => 'left'), cached('right.txt', async () => 'right')])
  assert.deepEqual(both.map(String), ['left', 'right'])
})
test('a failure is passed on, not saved, and the next try starts over', async () => {
  const fail = async () => { throw new Error('no internet') }
  await assert.rejects(Promise.all([cached('flaky.txt', fail), cached('flaky.txt', fail)]), /no internet/)
  assert.equal(String(await cached('flaky.txt', async () => 'better')), 'better')
})
test('trouble with the disk is not mistaken for a missing copy', async () => {
  mkdirSync(join(FOLDER, 'folder.json'))
  await assert.rejects(cached('folder.json', never), { code: 'EISDIR' })
  await assert.rejects(savedJson('folder.json'), { code: 'EISDIR' })
})

test('keeps JSON the same going in and coming out', async () => {
  const value = { hours: [1, 2], name: 'Cañon' }
  assert.deepEqual(await cachedJson('value.json', async () => value), value)
  assert.deepEqual(await cachedJson('value.json', never), value)
})
test('a second copy is kept under another name when asked, and only when something new was made', async () => {
  await cachedJson('wind/1-100.json', async () => ({ mph: 5 }), 'wind/1-newest.json')
  writeFileSync(join(FOLDER, 'wind/1-newest.json'), '{"mph":9}')
  await cachedJson('wind/1-100.json', never, 'wind/1-newest.json')
  assert.deepEqual(await savedJson('wind/1-newest.json'), { mph: 9 })
})
test('nothing saved comes back as null', async () => assert.equal(await savedJson('nothing/here.json'), null))
test('a broken saved file is an error, never made-up data', async () => {
  writeFileSync(join(FOLDER, 'broken.json'), '{"hours": [1, 2')
  await assert.rejects(savedJson('broken.json'), SyntaxError)
  await assert.rejects(cachedJson('broken.json', never), SyntaxError)
})
