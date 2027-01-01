import { createInflateRaw } from 'node:zlib'
import { getBytes } from './http.mjs'

/** Reads the 2020 Census redistricting files: how many people, and how many of them are 18 or older, in every block. */
export const CENSUS = 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/'
const FOLDERS = {
  al: 'Alabama', ak: 'Alaska', az: 'Arizona', ar: 'Arkansas', ca: 'California', co: 'Colorado', ct: 'Connecticut', de: 'Delaware', dc: 'District_of_Columbia', fl: 'Florida', ga: 'Georgia',
  hi: 'Hawaii', id: 'Idaho', il: 'Illinois', in: 'Indiana', ia: 'Iowa', ks: 'Kansas', ky: 'Kentucky', la: 'Louisiana', me: 'Maine', md: 'Maryland', ma: 'Massachusetts', mi: 'Michigan',
  mn: 'Minnesota', ms: 'Mississippi', mo: 'Missouri', mt: 'Montana', ne: 'Nebraska', nv: 'Nevada', nh: 'New_Hampshire', nj: 'New_Jersey', nm: 'New_Mexico', ny: 'New_York',
  nc: 'North_Carolina', nd: 'North_Dakota', oh: 'Ohio', ok: 'Oklahoma', or: 'Oregon', pa: 'Pennsylvania', pr: 'Puerto_Rico', ri: 'Rhode_Island', sc: 'South_Carolina', sd: 'South_Dakota',
  tn: 'Tennessee', tx: 'Texas', ut: 'Utah', vt: 'Vermont', va: 'Virginia', wa: 'Washington', wv: 'West_Virginia', wi: 'Wisconsin', wy: 'Wyoming',
}
export const STATES = Object.keys(FOLDERS)
const SLOW = { timeoutMs: 600_000 }

/** Where things sit in a row of the geography file, and in a row of the file that holds table P3. */
const GEO = { LEVEL: 2, ROW: 7, CODE: 9, PEOPLE: 90, LAT: 92, LON: 93 }
const COUNTS = { ROW: 4, ADULTS: 5 }
const [BLOCK, WHOLE_STATE] = ['750', '040']
/** Same rounding as scripts/near.mjs. The Census has nudged the middle of a few blocks since these files came out, so a few landfills differ by a little. */
const DIGITS = 5
const tidy = (value) => Number(Number(value).toFixed(DIGITS))

/** A zip ends with a list of its files. These are the places in that list that say what each file is called and where it starts. */
const ZIP = { END: Buffer.from('PK\x05\x06', 'latin1'), COUNT: 10, LIST: 16, LIST_ROW: 46, FILE_ROW: 30 }

function fileAt(zip, at) {
  const [size, start] = [zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 42)]
  const [name, extra, note] = [28, 30, 32].map((place) => zip.readUInt16LE(at + place))
  const from = start + ZIP.FILE_ROW + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28)
  const nameFrom = at + ZIP.LIST_ROW
  return { name: zip.toString('latin1', nameFrom, nameFrom + name), body: zip.subarray(from, from + size), next: nameFrom + name + extra + note }
}

/** One file from a zip, still squeezed. */
export function fileIn(zip, wanted) {
  const end = zip.lastIndexOf(ZIP.END)
  if (end < 0) throw new Error('The Census file is not a zip')
  let file = { next: zip.readUInt32LE(end + ZIP.LIST) }
  for (let left = zip.readUInt16LE(end + ZIP.COUNT); left > 0; left -= 1) {
    file = fileAt(zip, file.next)
    if (file.name === wanted) return file.body
  }
  throw new Error(`${wanted} is missing from the Census zip`)
}

/** Unpacks a file a piece at a time. Texas is too big to hold as one string. */
async function* rowsOf(squeezed) {
  const plain = createInflateRaw()
  plain.end(squeezed)
  let left = ''
  for await (const piece of plain) {
    const lines = (left + piece.toString('latin1')).split('\n')
    left = lines.pop()
    yield lines
  }
  if (left) yield [left]
}

/** Blocks with people in them near any landfill, plus the state's own total to check against. */
async function placesFrom(file, nearTo) {
  const kept = new Map()
  let [counted, stateSays] = [0, null]
  for await (const lines of rowsOf(file)) {
    lines.map((line) => line.split('|')).forEach((cells) => {
      const people = Number(cells[GEO.PEOPLE])
      if (cells[GEO.LEVEL] === WHOLE_STATE) stateSays ??= people
      if (cells[GEO.LEVEL] !== BLOCK || !people) return
      counted += people
      const spot = { lat: tidy(cells[GEO.LAT]), lon: tidy(cells[GEO.LON]) }
      const near = nearTo(spot)
      if (near.length) kept.set(cells[GEO.ROW], { id: cells[GEO.CODE], ...spot, people, near })
    })
  }
  if (counted !== stateSays) throw new Error(`Blocks add up to ${counted} people but the Census says ${stateSays}`)
  return kept
}

/** How many people are 18 or older, for the rows we kept. */
async function adultsFrom(file, kept) {
  const adults = new Map()
  for await (const lines of rowsOf(file)) {
    lines.map((line) => line.split('|', COUNTS.ADULTS + 1)).filter((cells) => kept.has(cells[COUNTS.ROW])).forEach((cells) => adults.set(cells[COUNTS.ROW], Number(cells[COUNTS.ADULTS])))
  }
  return adults
}

function withAdults(block, adults) {
  if (!(adults >= 0 && adults <= block.people)) throw new Error(`Block ${block.id} has ${block.people} people but ${adults} adults`)
  return { ...block, adults }
}

/** Every block with people in it that is near a landfill, read out of one state's zip. NearTo names the landfills near a point. */
export async function readState(state, zip, nearTo) {
  const kept = await placesFrom(fileIn(zip, `${state}geo2020.pl`), nearTo)
  const adults = await adultsFrom(fileIn(zip, `${state}000022020.pl`), kept)
  return [...kept].map(([row, block]) => withAdults(block, adults.get(row)))
}

export const blocksInState = async (state, nearTo) => readState(state, await getBytes(`${CENSUS}${FOLDERS[state]}/${state}2020.pl.zip`, SLOW), nearTo)
