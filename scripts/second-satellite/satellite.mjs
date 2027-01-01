import { spawnSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { load, save } from '../files.mjs'
import { isEmptySpot } from './places.mjs'
import { resultOf } from './result.mjs'

/**
 * A second opinion: methane at every US landfill as Europe's Sentinel-5P satellite sees it. Nothing to install, no keys.
 *   node scripts/second-satellite/satellite.mjs 2019-01-01 2026-11-30 some-folder
 * Takes about 35 minutes, downloads about 2.5 GB in small parts, and keeps about 1.2 GB in the folder while it works. Safe to stop and start again.
 * It never opens the gas readings from planes. They are only used at the end, to count how often both agree.
 */
const HERE = fileURLToPath(new URL('./', import.meta.url))
const [FROM, TO, FOLDER] = process.argv.slice(2)
/** NASA's wind files change over at the end of 2020, so the years before and after are cut out apart. */
const CHANGE = '2021-01-01'
const LAST_OLD_DAY = '2020-12-30'
const BIG_KG = 1000
const plain = (day) => day.replaceAll('-', '')
if (!FROM || !TO || !FOLDER) throw new Error('Say the first day, the last day and a folder to work in')

function step(script, ...args) {
  process.stdout.write(`${script}\n`)
  if (spawnSync(process.execPath, ['--max-old-space-size=6000', `${HERE}${script}`, ...args], { stdio: 'inherit' }).status !== 0) throw new Error(`${script} failed`)
}

await mkdir(`${FOLDER}/orbits`, { recursive: true })
step('fetch.mjs', FROM, TO, `${FOLDER}/orbits`)
const spans = [[FROM, TO < CHANGE ? TO : LAST_OLD_DAY], [FROM > CHANGE ? FROM : CHANGE, TO]].filter(([from, to], i) => from <= to && (i === 0) === (from < CHANGE))
for (const [from, to] of spans) {
  step('wind.mjs', from.slice(0, 4), `${FOLDER}/wind-${from}.bin`, to)
  step('cut.mjs', `${FOLDER}/orbits`, `${FOLDER}/wind-${from}.bin`, `${FOLDER}/cut-${from}.bin`, plain(from), plain(to))
}
step('estimate.mjs', `${FOLDER}/estimate.json`, `${FOLDER}/wind-${spans[0][0]}.bin`, ...spans.map(([from]) => `${FOLDER}/cut-${from}.bin`))

const [{ rows }, { dumps }] = await Promise.all([readFile(`${FOLDER}/estimate.json`, 'utf8').then(JSON.parse), load('web/data/world.json')])
const seen = new Map(dumps.map((d) => [d.id, d.seen.kg]))
const result = resultOf(rows, { from: FROM, to: TO, groups: { empty: isEmptySpot, measured: (id) => seen.has(id), big: (id) => seen.get(id) >= BIG_KG } })
await save('data/second-satellite.json', result)
process.stdout.write(`${JSON.stringify(result.counts)}\n`)
