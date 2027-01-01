import { readFile, writeFile } from 'node:fs/promises'
import { readCuts } from './cuts.mjs'
import { followed, followedAlone } from './measure.mjs'

/** node estimate.mjs out.json wind.bin cut1.bin cut2.bin */
const [OUT, WIND, ...CUTS] = process.argv.slice(2)
const wind = await readFile(WIND)
const { ids } = JSON.parse(wind.toString('utf8', 4, 4 + wind.readUInt32LE(0)))
const cuts = await readCuts(...CUTS)
const rows = ids.map((id, n) => {
  const passes = cuts.get(n) ?? []
  if (n % 300 === 299) process.stdout.write(`${n + 1} of ${ids.length}\n`)
  return { id, followed: followed(passes), followedAlone: followedAlone(passes) }
})
await writeFile(OUT, JSON.stringify({ rows }))
