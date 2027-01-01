import { inflateRawSync } from 'node:zlib'

/** Reads one sheet of an Excel file. Inside, an Excel file is a zip folder full of text files. */
const LIST_END = Buffer.from([0x50, 0x4b, 5, 6])
const PACKED = 8
const LETTERS = 26
const LETTER_BEFORE_A = 64
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const plain = (text) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => NAMED[name])

/** Every file in the zip folder, by name, as a function that unpacks it. */
function filesIn(bytes) {
  const end = bytes.lastIndexOf(LIST_END)
  if (end < 0) throw new Error('This is not an Excel file.')
  const files = new Map()
  let at = bytes.readUInt32LE(end + 16)
  for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
    const [size, name, extra, note, start] = [bytes.readUInt32LE(at + 20), bytes.readUInt16LE(at + 28), bytes.readUInt16LE(at + 30), bytes.readUInt16LE(at + 32), bytes.readUInt32LE(at + 42)]
    const isPacked = bytes.readUInt16LE(at + 10) === PACKED
    files.set(bytes.toString('utf8', at + 46, at + 46 + name), () => {
      const from = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28)
      const body = bytes.subarray(from, from + size)
      return (isPacked ? inflateRawSync(body) : body).toString('utf8')
    })
    at += 46 + name + extra + note
  }
  return files
}

/** "A" is 0, "Z" is 25, "AA" is 26. */
const columnOf = (cell) => [...cell.match(/^[A-Z]+/)[0]].reduce((sum, letter) => sum * LETTERS + letter.charCodeAt(0) - LETTER_BEFORE_A, 0) - 1

const textsOf = (xml) => [...xml.matchAll(/<si>(.*?)<\/si>/gs)].map(([, inside]) => plain([...inside.matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((m) => m[1]).join('')))

function cellsOf(row, texts) {
  return [...row.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map(([, cell, about, inside]) => {
    const value = inside?.match(/<v>(.*?)<\/v>/s)?.[1]
    if (value === undefined) return [columnOf(cell), null]
    return [columnOf(cell), about.includes('t="s"') ? texts[Number(value)] : about.includes('t="str"') ? plain(value) : Number(value)]
  })
}

/** The rows of one sheet, each one named by the headings in its first row. Empty cells are left out. Some sheets start with a few lines of notes. */
export function readSheet(bytes, title, notes = 0) {
  const files = filesIn(bytes)
  const link = files.get('xl/workbook.xml')?.().match(new RegExp(`<sheet name="${title}"[^>]*r:id="([^"]+)"`))?.[1]
  if (!link) throw new Error(`There is no sheet called ${title}.`)
  const path = files.get('xl/_rels/workbook.xml.rels')().match(new RegExp(`Id="${link}"[^>]*Target="([^"]+)"`))[1]
  const texts = textsOf(files.get('xl/sharedStrings.xml')?.() ?? '')
  const [heads, ...rows] = [...files.get(`xl/${path}`)().matchAll(/<row [^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map(([, inside]) => cellsOf(inside ?? '', texts)).slice(notes)
  const names = new Map(heads)
  return rows.map((cells) => Object.fromEntries(cells.filter(([column, value]) => value !== null && names.has(column)).map(([column, value]) => [names.get(column), value])))
}
