import { flightPieces } from '../web/js/pieces.js'
import { load } from './files.mjs'
import { mapLimit } from './http.mjs'

/** Run this right after putting the site up. It asks for the main landfills' map pieces once, so the first real visitor gets them right away. */
const SITE = process.argv[2] ?? 'https://space-saw-gurshan.vercel.app'
const FIRST_FEW = 5
const AT_ONCE = 12
const LONGEST_MS = 20_000

const [{ dumps, summary }, past] = await Promise.all([load('web/data/world.json'), load('web/data/past.json')])
const wanted = new Set([past.followed, ...summary.inspect.slice(0, FIRST_FEW).map(({ id }) => id)])
const addresses = [...new Set(dumps.filter(({ id }) => wanted.has(id)).flatMap(flightPieces))]
const answers = await mapLimit(addresses, AT_ONCE, async (address) => {
  const response = await fetch(new URL(address, SITE), { signal: AbortSignal.timeout(LONGEST_MS) }).catch(() => null)
  await response?.arrayBuffer().catch(() => null)
  return response?.status ?? 0
})
process.stdout.write(`${answers.filter((status) => status === 200).length} of ${addresses.length} pieces are ready at ${SITE}\n`)
