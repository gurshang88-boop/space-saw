import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { blocksByLandfill, nearFinder } from '../finder/people.mjs'
import { STATES, blocksInState } from './census-blocks.mjs'
import { load, loadLandfills } from './files.mjs'
import { mapLimit } from './http.mjs'

/** Every census block near every landfill. near.mjs and health.mjs both start from this, so they always agree. */
const STATES_AT_ONCE = 3

/** Keeps one state in the computer's temp folder, so running this again does not download every state twice. */
async function blocksOf(state, landfills, nearTo) {
  const folder = join(tmpdir(), 'space-saw-census', createHash('sha1').update(JSON.stringify(landfills)).digest('hex'))
  const file = join(folder, `${state}.json`)
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const blocks = await blocksInState(state, nearTo)
  await mkdir(folder, { recursive: true })
  await writeFile(`${file}.part`, JSON.stringify(blocks))
  await rename(`${file}.part`, file)
  process.stdout.write(`${state}: ${blocks.length} blocks\n`)
  return blocks
}

/** Landfills on the map use their spot on the map, which is where the gas was seen. The rest use the spot EPA lists. */
export async function blocksNearAll() {
  const [{ dumps }, reporting] = await Promise.all([load('web/data/world.json'), loadLandfills()])
  const onMap = new Map(dumps.map((d) => [d.id, d]))
  const places = reporting.map((l) => onMap.get(l.id) ?? l).map(({ id, lat, lon }) => ({ id, lat, lon }))
  const nearTo = nearFinder(places)
  const blocks = (await mapLimit(STATES, STATES_AT_ONCE, (state) => blocksOf(state, places, nearTo))).flat()
  return { dumps, reporting, onMap, near: blocksByLandfill(places, blocks) }
}
