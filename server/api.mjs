import { readFile } from 'node:fs/promises'
import { gasFor } from './gas.mjs'
import { findPlaces } from './places.mjs'
import { tile } from './tiles.mjs'
import { windFor } from './wind.mjs'

const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'))
const json = (body) => ({ type: 'application/json; charset=utf-8', body: JSON.stringify(body) })

/** Every address the page can ask for. Ids are looked up in our own list, never passed along as typed. */
const ROUTES = [
  [/^\/tiles\/(soft|photo|sharp|ground|buildings)\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})$/, (_, kind, z, x, y) => tile(kind, Number(z), Number(x), Number(y))],
  [/^\/api\/places$/, async (query) => json(await findPlaces(query.get('q') ?? ''))],
  [/^\/api\/gas\/(\d{1,9})\/(\d{4}-\d{2}-\d{2})$/, async (_, id, date) => {
    const looks = await read('data/looks.json')
    const found = Object.hasOwn(looks, `${id}/${date}`) ? looks[`${id}/${date}`] : null
    return found && json(await gasFor(found.ids))
  }],
  [/^\/api\/wind\/(\d{1,9})$/, async (_, id) => {
    const landfill = (await read('web/data/world.json')).dumps.find((d) => d.id === Number(id))
    return landfill ? json(await windFor(landfill)) : null
  }],
]

/** Returns { type, body }, null for "no such thing", or undefined when the address is not ours. */
export function answerApi(url) {
  for (const [pattern, handle] of ROUTES) {
    const match = pattern.exec(url.pathname)
    if (match) return handle(url.searchParams, ...match.slice(1))
  }
  return undefined
}
