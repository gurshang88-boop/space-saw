import { zstdDecompressSync } from 'node:zlib'
/** Opens one piece of a zarr file packed with blosc and zstd. */
export function unblosc(file) {
  const [flags, typesize, nbytes, blocksize] = [file[2], file[3], file.readUInt32LE(4), file.readUInt32LE(8)]
  if (flags & 2) return Buffer.from(file.subarray(16, 16 + nbytes))
  if (flags >> 5 !== 4) throw new Error('Not packed with zstd')
  const blocks = Math.ceil(nbytes / blocksize)
  const out = Buffer.alloc(nbytes)
  for (let b = 0; b < blocks; b += 1) {
    const size = Math.min(blocksize, nbytes - b * blocksize)
    const parts = flags & 16 || size < blocksize ? 1 : typesize
    let at = file.readUInt32LE(16 + b * 4)
    const raw = Buffer.concat(Array.from({ length: parts }, () => {
      const packed = file.readInt32LE(at)
      const piece = file.subarray(at + 4, at + 4 + packed)
      at += 4 + packed
      return packed === size / parts ? piece : zstdDecompressSync(piece)
    }))
    const each = Math.floor(size / typesize)
    if (flags & 1) for (let t = 0; t < typesize; t += 1) for (let i = 0; i < each; i += 1) out[b * blocksize + i * typesize + t] = raw[t * each + i]
    else raw.copy(out, b * blocksize)
    if (flags & 1) raw.copy(out, b * blocksize + each * typesize, each * typesize, size)
  }
  return out
}
