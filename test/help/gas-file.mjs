import { deflateSync } from 'node:zlib'

/** Builds small gas files (TIFFs) by hand, laid out like the ones Carbon Mapper publishes. */
const [SHORT, LONG, DOUBLE, TEXT] = [3, 4, 12, 2]
const BYTES = { [SHORT]: 2, [LONG]: 4, [DOUBLE]: 8, [TEXT]: 1 }
const HEADER = 8
const ENTRY = 12

function write(type, values) {
  if (type === TEXT) return Buffer.from(values, 'latin1')
  const body = Buffer.alloc(BYTES[type] * values.length)
  values.forEach((value, i) => (type === SHORT ? body.writeUInt16LE(value, i * 2) : type === LONG ? body.writeUInt32LE(value, i * 4) : body.writeDoubleLE(value, i * 8)))
  return body
}

/** Cuts a grid into blocks. Blocks that hang over the edge are filled up with zeros. */
function cut(rows, wide, tall) {
  const blocks = []
  for (let top = 0; top < rows.length; top += tall) {
    for (let left = 0; left < rows[0].length; left += wide) {
      blocks.push(Array.from({ length: tall }, (_, y) => Array.from({ length: wide }, (_, x) => rows[top + y]?.[left + x] ?? 0)))
    }
  }
  return blocks
}

/** Stores each number as the difference from the one to its left, the way predictor 2 does. */
function pack(block, { predictor, isZipped }) {
  const lines = block.map((row) => {
    const whole = new Int32Array(new Float32Array(row).buffer)
    return Buffer.from((predictor === 2 ? whole.map((value, i) => (i ? value - whole[i - 1] : value)) : whole).buffer)
  })
  return isZipped ? deflateSync(Buffer.concat(lines)) : Buffer.concat(lines)
}

function assemble(blocks, tagsFor) {
  const starts = blocks.map((_, i) => HEADER + blocks.slice(0, i).reduce((sum, b) => sum + b.length, 0))
  const tags = tagsFor(starts, blocks.map((b) => b.length)).toSorted((a, b) => a[0] - b[0])
  const table = Buffer.alloc(2 + tags.length * ENTRY + 4)
  const tableAt = HEADER + blocks.reduce((sum, b) => sum + b.length, 0)
  table.writeUInt16LE(tags.length, 0)
  const extras = tags.reduce((extra, [tag, type, values], i) => {
    const body = write(type, values)
    const at = 2 + i * ENTRY
    table.writeUInt16LE(tag, at)
    table.writeUInt16LE(type, at + 2)
    table.writeUInt32LE(values.length, at + 4)
    if (body.length <= 4) {
      body.copy(table, at + 8)
      return extra
    }
    table.writeUInt32LE(tableAt + table.length + extra.length, at + 8)
    return Buffer.concat([extra, body])
  }, Buffer.alloc(0))
  const header = Buffer.from([0x49, 0x49, 42, 0, 0, 0, 0, 0])
  header.writeUInt32LE(tableAt, 4)
  return Buffer.concat([header, ...blocks, table, extras])
}

/** rows is a list of rows of numbers, top row first. */
export function gasFile(rows, { left = 480000, top = 4950000, step = 30, place = 'WGS 84 / UTM zone 10N|', tile = null, stripRows = null, predictor = 1, isZipped = false, bits = 32, sampleFormat = 3 } = {}) {
  const [wide, tall] = tile ?? [rows[0].length, stripRows ?? rows.length]
  const blocks = cut(rows, wide, tall).map((block) => pack(block, { predictor, isZipped }))
  const layout = (starts, sizes) => (tile
    ? [[322, SHORT, [wide]], [323, SHORT, [tall]], [324, LONG, starts], [325, LONG, sizes]]
    : [[273, LONG, starts], [278, SHORT, [tall]], [279, LONG, sizes]])
  return assemble(blocks, (starts, sizes) => [
    [256, SHORT, [rows[0].length]], [257, SHORT, [rows.length]], [258, SHORT, [bits]], [259, SHORT, [isZipped ? 8 : 1]], [317, SHORT, [predictor]], [339, SHORT, [sampleFormat]],
    [33550, DOUBLE, [step, step, 0]], [33922, DOUBLE, [0, 0, 0, left, top, 0]], [34737, TEXT, place], ...layout(starts, sizes),
  ])
}
