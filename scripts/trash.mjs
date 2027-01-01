import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { ACROSS } from '../finder/trash/cells.mjs'
import { askForest, growForest } from '../finder/trash/forest.mjs'
import { answersFor, bestSquare, foldsOf, pile, smooth } from '../finder/trash/learn.mjs'
import { packSure } from '../web/js/trash-math.js'

/** Teaches the computer what open trash looks like, tests it on landfills it never saw, then has it look at every landfill. */
const FOLDER = new URL('../data/cache/trash/', import.meta.url)
const OUT = new URL('../web/data/trash/', import.meta.url)
const GROUPS = 6
const YES = 1
const SKIP = 2

async function cellsFor(id) {
  const file = await readFile(new URL(`${id}.cells`, FOLDER))
  const whole = file.buffer.slice(file.byteOffset, file.byteOffset + file.length)
  const squares = ACROSS ** 2
  return { width: new Uint32Array(whole, 0, 1)[0], isWhole: new Uint8Array(whole, 4, squares), rows: new Float32Array(whole, 4 + squares) }
}
const readJson = async (address) => JSON.parse(await readFile(address, 'utf8'))
/** Squares with no photo in them can never be trash. */
const look = (forest, cells) => smooth(askForest(forest, cells)).map((sure, at) => (cells.isWhole[at] ? sure : 0))

const { landfills: marked } = await readJson(new URL('../data/trash-labels.json', import.meta.url))
const known = await Promise.all(Object.entries(marked).map(async ([id, boxes]) => {
  const cells = await cellsFor(id)
  return { id, cells, answers: answersFor(boxes, cells.isWhole) }
}))

// A marked landfill is always looked at by a forest that never saw it, here and on the map.
const unseen = new Map(foldsOf(known, GROUPS).flatMap(({ test, train }) => {
  const forest = growForest(pile(train))
  return test.map((one) => [one.id, look(forest, one.cells)])
}))
const hits = known.filter(({ id, answers }) => answers[bestSquare(unseen.get(id), (at) => answers[at] !== SKIP)] === YES).length
const byLuck = known.reduce((sum, { answers }) => sum + answers.filter((a) => a === YES).length / answers.filter((a) => a !== SKIP).length, 0) / known.length

const forest = growForest(pile(known))
await mkdir(OUT, { recursive: true })
const names = (await readdir(FOLDER)).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5))
await Promise.all(names.map(async (id) => {
  const [{ box, date }, cells] = await Promise.all([readJson(new URL(`${id}.json`, FOLDER)), cellsFor(id)])
  const sure = unseen.get(id) ?? look(forest, cells)
  await writeFile(new URL(`${id}.json`, OUT), JSON.stringify({ box, date, isTest: unseen.has(id), sure: packSure(sure) }))
}))
await writeFile(new URL('../web/data/trash-test.json', import.meta.url), JSON.stringify({ hits, landfills: known.length, luck: Number(byLuck.toFixed(4)) }))
process.stdout.write(`best guess on open trash: ${hits} of ${known.length}, by luck ${(100 * byLuck).toFixed(1)}%, looked at ${names.length}\n`)
