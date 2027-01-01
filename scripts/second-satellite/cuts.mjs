import { open, stat } from 'node:fs/promises'
import { RECORD, SIDE } from './measure.mjs'
/** All cut-outs by landfill number. Gas is in ppb above 1500, 0 where there is no good reading. */
export async function readCuts(...files) {
  const all = new Map()
  for (const name of files) {
    const { size } = await stat(name)
    const file = await open(name)
    const CHUNK = RECORD * 20_000
    for (let at = 0; at < size; at += CHUNK) {
      const bytes = Buffer.alloc(Math.min(CHUNK, size - at))
      await file.read(bytes, 0, bytes.length, at)
      for (let r = 0; r + RECORD <= bytes.length; r += RECORD) {
        const n = bytes.readInt16LE(r)
        const [u, v] = [bytes.readFloatLE(r + 8), bytes.readFloatLE(r + 12)]
        const gas = new Float32Array(SIDE * SIDE)
        for (let i = 0; i < gas.length; i += 1) gas[i] = bytes.readInt16LE(r + 16 + i * 2) / 20
        if (!all.has(n)) all.set(n, [])
        all.get(n).push({ day: bytes.readInt16LE(r + 2), orbit: bytes.readInt32LE(r + 4), wind: Number.isFinite(u) ? [u, v] : null, gas })
      }
    }
    await file.close()
  }
  return all
}
