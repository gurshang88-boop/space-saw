import { getBytes } from '../scripts/http.mjs'
import { cached } from './cache.mjs'

/** The sharpest public photos: USDA survey flights (NAIP), 30 to 60 cm a pixel, newest on top, from Microsoft's open copy. */
const COPY = 'https://planetarycomputer.microsoft.com/api/data/v1/mosaic'
export const SHARP = { min: 12, max: 18 }
const FLOWN_SINCE = '2016-01-01T00:00:00Z'
const HEADERS = { 'user-agent': 'space-saw/0.1', 'content-type': 'application/json' }
const OPTIONS = { tries: 2, timeoutMs: 20_000 }
const GONE = 404
const WANTED = {
  collections: ['naip'], 'filter-lang': 'cql2-json', sortby: [{ field: 'datetime', direction: 'desc' }],
  filter: { op: 'and', args: [{ op: '=', args: [{ property: 'collection' }, 'naip'] }, { op: '>=', args: [{ property: 'datetime' }, FLOWN_SINCE] }] },
}
let ticket = null

/** The photo server hands out a ticket for "newest flights first", which every piece is then asked with. */
function getTicket() {
  ticket ??= (async () => {
    const response = await fetch(`${COPY}/register`, { method: 'POST', headers: HEADERS, body: JSON.stringify(WANTED), signal: AbortSignal.timeout(OPTIONS.timeoutMs) })
    if (!response.ok) throw new Error(`The photo server said ${response.status}`)
    return (await response.json()).searchid
  })().catch((error) => {
    ticket = null
    throw error
  })
  return ticket
}

const load = async (z, x, y) => getBytes(`${COPY}/${await getTicket()}/tiles/${z}/${x}/${y}@2x.webp?collection=naip&assets=image&asset_bidx=image%7C1,2,3`, OPTIONS)

/** One sharp piece, or null where no plane has flown. The softer photo underneath shows through there. */
export const sharpTile = (z, x, y) => cached(`tiles/sharp/${z}/${x}/${y}`, async () => {
  try {
    return await load(z, x, y)
  } catch (error) {
    // Tickets run out after a while. Get a new one and ask once more.
    if (error.status !== GONE) throw error
    ticket = null
    return load(z, x, y)
  }
})
