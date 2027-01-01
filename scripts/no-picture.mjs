import { getJson, mapLimit } from './http.mjs'
import { load, save } from './files.mjs'

/** Saves which gas readings have an amount but no picture file at Carbon Mapper, so the app never promises a picture it cannot show. Run scripts/build.mjs before and after. */
const CATALOG = 'https://api.carbonmapper.org/api/v1/catalog/plumes/annotated'
const PER_ASK = 40
const AT_ONCE = 5

const looks = await load('data/looks.json')
const ids = [...new Set(Object.values(looks).flatMap((look) => look.ids))].sort()
const groups = Array.from({ length: Math.ceil(ids.length / PER_ASK) }, (_, i) => ids.slice(i * PER_ASK, (i + 1) * PER_ASK))
const answers = await mapLimit(groups, AT_ONCE, (group) => getJson(`${CATALOG}?plume_gas=CH4&${group.map((id) => `plume_names=${encodeURIComponent(id)}`).join('&')}&limit=${group.length}`))
const items = answers.flatMap((answer) => answer.items)
// A reading the site did not mention could just be a bad moment, so only ones it says have no file are listed.
const missing = items.filter((item) => !item.con_tif).map((item) => item.plume_id).sort()
await save('data/no-picture.json', missing)
process.stdout.write(`${missing.length} of ${ids.length} readings have no picture\n`)
