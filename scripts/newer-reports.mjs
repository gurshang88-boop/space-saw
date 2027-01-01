import { readSheet } from '../finder/learn/sheet.mjs'
import { tonnesFrom } from '../finder/newer.mjs'
import { save } from './files.mjs'
import { getBytes } from './http.mjs'

/** Saves the 2024 reports. EPA has not published them. The Environmental Integrity Project got them through a records request. */
const YEAR = 2024
const FROM = 'https://environmentalintegrity.org/2024-greenhouse-gas-reporting-program-data/'
const SPREADSHEET = 'https://drive.usercontent.google.com/download?id=1mxxTjqoLaerk7WSfCUrowsIEKRZ7sEXJ&export=download&confirm=t'
/** Three lines of notes come before the column names. */
const NOTES = 3

const tonnes = tonnesFrom(readSheet(await getBytes(SPREADSHEET), 'Direct Point Emitters', NOTES))
await save('data/newer-reports.json', { year: YEAR, from: FROM, tonnes })
process.stdout.write(`${Object.keys(tonnes).length} landfills have a ${YEAR} report\n`)
