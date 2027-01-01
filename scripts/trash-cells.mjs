import { readFile, readdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { cellsOf } from '../finder/trash/cells.mjs'
import { readJpeg } from './earth.mjs'

/** Unpacks every saved photo into numbers, a few at once, because a photo takes a while to unpack. */
const FOLDER = new URL('../data/cache/trash/', import.meta.url)
const MOST_AT_ONCE = 5

async function measure(id) {
  const [color, infrared] = await Promise.all(['color', 'infrared'].map(async (kind) => readJpeg(await readFile(new URL(`${id}-${kind}.jpg`, FOLDER))).data))
  const { width, rows, isWhole } = cellsOf({ color, infrared })
  await writeFile(new URL(`${id}.cells`, FOLDER), Buffer.concat([Buffer.from(Uint32Array.of(width).buffer), Buffer.from(isWhole.buffer), Buffer.from(rows.buffer)]))
}

if (isMainThread) {
  const names = await readdir(FOLDER)
  const done = new Set(names.filter((name) => name.endsWith('.cells')).map((name) => name.slice(0, -6)))
  const ids = names.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)).filter((id) => !done.has(id))
  const many = Math.min(MOST_AT_ONCE, Math.max(1, cpus().length - 2))
  await Promise.all(Array.from({ length: many }, (_, n) => new Promise((finish, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: ids.filter((_, i) => i % many === n) })
    worker.on('error', fail)
    worker.on('exit', finish)
  })))
  process.stdout.write(`measured ${ids.length} photos\n`)
} else {
  for (const id of workerData) await measure(id)
  parentPort.close()
}
