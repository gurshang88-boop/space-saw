import { crc32, deflateSync } from 'node:zlib'

/** Writes a plain PNG: red, green and blue, one byte each. */
const SIGN = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const CHANNELS = 3
const BITS = 8
const RGB = 2
const COMPARE_LEFT = 1
const LEVEL = 6
const NUMBER = 4

function chunk(name, body) {
  const named = Buffer.concat([Buffer.from(name, 'latin1'), body])
  const [size, check] = [Buffer.alloc(NUMBER), Buffer.alloc(NUMBER)]
  size.writeUInt32BE(body.length)
  check.writeUInt32BE(crc32(named))
  return Buffer.concat([size, named, check])
}

/** Each color is stored as the difference from the pixel to its left, which packs much smaller. */
function toRows(colors, width, height) {
  const row = width * CHANNELS
  const rows = Buffer.alloc((row + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const [to, from] = [y * (row + 1), y * row]
    rows[to] = COMPARE_LEFT
    for (let i = 0; i < row; i += 1) rows[to + 1 + i] = colors[from + i] - (i < CHANNELS ? 0 : colors[from + i - CHANNELS])
  }
  return rows
}

export function toPng(colors, width, height) {
  if (colors.length !== width * height * CHANNELS) throw new Error('The picture is not the size it says it is')
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, NUMBER)
  head.set([BITS, RGB], NUMBER * 2)
  return Buffer.concat([SIGN, chunk('IHDR', head), chunk('IDAT', deflateSync(toRows(colors, width, height), { level: LEVEL })), chunk('IEND', Buffer.alloc(0))])
}
