import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Points saved copies at a new empty folder. Call it before loading anything that uses server/cache.mjs. */
export function freshCache() {
  const folder = mkdtempSync(join(tmpdir(), 'space-saw-test-'))
  process.env.SPACE_SAW_CACHE = folder
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }))
  return folder
}
