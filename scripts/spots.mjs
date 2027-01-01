import { readFile } from 'node:fs/promises'
import { addUpListed } from '../finder/learn/inputs.mjs'
import { readSheet } from '../finder/learn/sheet.mjs'
import { rightSpot } from '../finder/spots.mjs'
import { load, save } from './files.mjs'

/** Saves where EPA's landfill list puts each landfill. The list comes from scripts/more-data.mjs. */
const [bytes, landfills] = await Promise.all([readFile(new URL('../data/more/lmop-landfills.xlsx', import.meta.url)), load('data/raw/landfills.json')])
const listed = addUpListed(readSheet(bytes, 'LMOP Database'))
const spots = Object.fromEntries(landfills.map((l) => [l.id, listed.get(l.id)?.spots ?? []]).filter(([, found]) => found.length))
const moved = landfills.filter((l) => rightSpot(l, spots[l.id]).movedKm)
await save('data/spots.json', spots)
process.stdout.write(`${Object.keys(spots).length} of ${landfills.length} landfills are in the list, ${moved.length} of them in a different place\n`)
