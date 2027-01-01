import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { freshCache } from './help/cache-folder.mjs'
import { gasFile } from './help/gas-file.mjs'
import { bytes, fakeNet, json, offline, refused } from './help/net.mjs'
import * as page from '../web/js/api.js'

freshCache()
const { answerApi } = await import('../server/api.mjs')

const load = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'))
const [LOOKS, WORLD] = await Promise.all([load('data/looks.json'), load('web/data/world.json')])
const ask = (path) => answerApi(new URL(path, 'http://localhost'))
const FILE = 'https://files.example/gas.tif'

test('leaves addresses that are not its own to someone else', () => {
  const others = ['/', '/index.html', '/api', '/api/places/x', '/api/gas/1', '/api/gas/1/2024-1-1', '/api/gas/1/2024-01-01/x', '/api/gas/abc/2024-01-01', '/api/wind/-1', '/api/wind/1;2', '/tiles/secret/1/1/1', '/tiles/photo/1/1/1.5', '/tiles/photo/100/1/1', '/x/api/wind/1']
  others.forEach((path) => assert.equal(ask(path), undefined, path))
})
test('finds towns, and copes with an empty question', async () => {
  const { type, body } = await ask('/api/places?q=salem')
  assert.match(type, /application\/json/)
  assert.ok(JSON.parse(body).some((p) => p.name === 'Salem' && p.state === 'OR'))
  assert.deepEqual(JSON.parse((await ask('/api/places')).body), [])
  assert.deepEqual(JSON.parse((await ask('/api/places?q=%25%27--')).body), [])
})
test('gives the gas of a landfill and day on our list, asking only for that day\'s plumes', async (t) => {
  const [name, { ids }] = Object.entries(LOOKS)[0]
  const asked = fakeNet(t, (address) => (address === FILE ? bytes(gasFile([[4, 2]])) : json({ items: ids.map((id) => ({ plume_id: id, con_tif: FILE })) })))
  const plumes = JSON.parse((await ask(`/api/gas/${name}`)).body)
  assert.deepEqual(plumes.map((p) => p.id).sort(), [...ids].sort())
  assert.deepEqual(new URL(asked[0]).searchParams.getAll('plume_names'), ids)
})
test('never asks the internet about landfills or days that are not on our list', async (t) => {
  const asked = fakeNet(t, () => assert.fail('should not ask'))
  const [id] = Object.keys(LOOKS)[0].split('/')
  const answers = await Promise.all([ask('/api/gas/999999999/2024-01-01'), ask(`/api/gas/${id}/1999-01-01`), ask('/api/wind/999999999')])
  assert.deepEqual(answers, [null, null, null])
  assert.equal(asked.length, 0)
})
test('gives the wind at the place we have saved for a landfill', async (t) => {
  const landfill = (WORLD.dumps ?? WORLD.landfills)[0]
  const time = new Date(Date.now() + 3_600_000).toISOString().slice(0, 16)
  const asked = fakeNet(t, () => json({ utc_offset_seconds: 0, hourly: { time: [time], wind_speed_10m: [6], wind_direction_10m: [180] } }))
  const { hours, isOld } = JSON.parse((await ask(`/api/wind/${landfill.id}`)).body)
  assert.deepEqual([hours, isOld], [[{ at: time, mph: 6, from: 180 }], false])
  assert.equal(new URL(asked[0]).searchParams.get('latitude'), landfill.lat.toFixed(4))
})
test('a map piece that cannot exist is "no such thing"', async (t) => {
  const asked = fakeNet(t, () => assert.fail('should not ask'))
  assert.deepEqual(await Promise.all(['/tiles/photo/1/2/0', '/tiles/ground/99/0/0', '/tiles/buildings/3/0/0'].map(ask)), [null, null, null])
  assert.equal(asked.length, 0)
})

const LISTED = { id: 7, name: 'Sample Hill', lat: 44, lon: -123, reported: { kg: 100 }, seen: { kg: 1000 }, days: [] }

test('the page keeps only landfills with everything it needs to draw them', async (t) => {
  const broken = [null, {}, { ...LISTED, name: '' }, { ...LISTED, lat: '44' }, { ...LISTED, lon: NaN }, { ...LISTED, reported: null }, { ...LISTED, seen: {} }, { ...LISTED, days: null }]
  fakeNet(t, () => json({ summary: { first: 1 }, dumps: [...broken, LISTED], landfills: [...broken, LISTED] }))
  assert.deepEqual(await page.loadWorld(), { summary: { first: 1 }, landfills: [LISTED] })
})
test('the page says what to do when the list of landfills is empty or missing', async (t) => {
  fakeNet(t, () => json({ summary: {} }))
  await assert.rejects(page.loadWorld(), /empty.*npm run data/)
  fakeNet(t, () => refused(404))
  await assert.rejects(page.loadWorld(), /missing.*npm run data/)
})
test('the page asks for each thing at an address of its own', async (t) => {
  const asked = fakeNet(t, () => json([]))
  await Promise.all([page.findPlaces('st. paul & co'), page.loadGas(LISTED, '2024-01-01'), page.loadNear(LISTED), page.loadWind(LISTED), page.loadPast()])
  assert.deepEqual(asked, ['api/places?q=st.%20paul%20%26%20co', 'api/gas/7/2024-01-01', 'data/near/7.json', 'api/wind/7', 'data/past.json'])
})
test('with no internet, every problem is one a person can read', async (t) => {
  offline(t)
  const tries = [page.findPlaces('x'), page.loadGas(LISTED, '2024-01-01'), page.loadNear(LISTED), page.loadWind(LISTED), page.loadPast()]
  const said = (await Promise.allSettled(tries)).map((r) => r.reason.message)
  said.forEach((words) => assert.match(words, /^[A-Z].*(not working|could not be loaded).*\.$/))
  assert.equal(new Set(said).size, tries.length)
})
