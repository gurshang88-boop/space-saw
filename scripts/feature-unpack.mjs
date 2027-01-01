/** Undoes the two tricks map files use to get small: LZW packing, and storing decimals as differences. */
const CLEAR = 256
const END = 257
const FIRST_FREE = 258
const FEWEST_BITS = 9
const MOST_BITS = 12
const MOST_CODES = 4096
const BYTES = 4

/** Reads codes that are 9 to 12 bits long, one after another. */
function codeReader(packed) {
  let at = 0
  let held = 0
  let count = 0
  return (bits) => {
    while (count < bits) {
      if (at >= packed.length) return END
      held = ((held << 8) | packed[at]) & 0xffffff
      at += 1
      count += 8
    }
    count -= bits
    return (held >>> count) & ((1 << bits) - 1)
  }
}

/** Every code stands for bytes already written, so a code only needs to remember where they start and how many there are. */
export function unpackLzw(packed, size) {
  const out = Buffer.alloc(size)
  const starts = new Int32Array(MOST_CODES)
  const lengths = new Int32Array(MOST_CODES)
  const next = codeReader(packed)
  let [to, free, bits, last] = [0, FIRST_FREE, FEWEST_BITS, null]
  for (let code = next(bits); code !== END && to < size; code = next(bits)) {
    if (code === CLEAR) {
      free = FIRST_FREE
      bits = FEWEST_BITS
      last = null
      continue
    }
    if (code > free || (!last && code > CLEAR)) throw new Error('This LZW block is damaged')
    const isByte = code < CLEAR
    const isKnown = code < free
    const length = isByte ? 1 : isKnown ? lengths[code] : last.length + 1
    const from = isKnown ? starts[code] : last.from
    if (isByte) out[to] = code
    else for (let i = 0; i < length && to + i < size; i += 1) out[to + i] = out[from + i]
    if (last && free < MOST_CODES) {
      starts[free] = last.from
      lengths[free] = last.length + 1
      free += 1
    }
    last = { from: to, length }
    to += length
    if (free + 1 >= 1 << bits && bits < MOST_BITS) bits += 1
  }
  return out
}

/** Decimals are stored a row at a time: all the first bytes, then all the second bytes, each as the difference from the one before. */
export function undoDecimalTrick(block, width) {
  const row = width * BYTES
  const [bytes, out] = [Buffer.from(block), new Float32Array(block.length / BYTES)]
  const view = Buffer.alloc(BYTES)
  for (let start = 0; start + row <= bytes.length; start += row) {
    for (let i = 1; i < row; i += 1) bytes[start + i] = (bytes[start + i] + bytes[start + i - 1]) & 0xff
    for (let x = 0; x < width; x += 1) {
      for (let b = 0; b < BYTES; b += 1) view[b] = bytes[start + b * width + x]
      out[start / BYTES + x] = view.readFloatBE(0)
    }
  }
  return out
}
