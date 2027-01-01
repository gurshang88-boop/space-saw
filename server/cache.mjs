import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SHIPPED = new URL('../data/cache/', import.meta.url)
/** Map pieces of the landfills people open first, packed by scripts/pack.mjs right before the site goes up. */
const PACKED = new URL('../data/packed/', import.meta.url)
const folder = (path) => pathToFileURL(`${resolve(path)}/`)
/** Vercel only lets a server write to /tmp. What came with the project is still read from its own place. */
const VERCEL_FOLDER = '/tmp/space-saw'
const FOLDER = process.env.SPACE_SAW_CACHE ? folder(process.env.SPACE_SAW_CACHE) : process.env.VERCEL ? folder(VERCEL_FOLDER) : SHIPPED
const PLACES = process.env.VERCEL ? [FOLDER, SHIPPED, PACKED] : [FOLDER]
const underway = new Map()

/** Writes to a draft first, so a half-written file is never read. */
async function store(name, body) {
  const path = fileURLToPath(new URL(name, FOLDER))
  await mkdir(dirname(path), { recursive: true })
  const draft = `${path}.${process.pid}.part`
  await writeFile(draft, body)
  await rename(draft, path)
}

/** The first saved copy there is, or null. */
async function saved(name) {
  for (const place of PLACES) {
    try {
      return await readFile(fileURLToPath(new URL(name, place)))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return null
}

/** Reads a saved copy, or makes one and saves it. Two people asking at once share the same work. */
export async function cached(name, make) {
  const path = fileURLToPath(new URL(name, FOLDER))
  if (underway.has(path)) return underway.get(path)
  const work = (async () => {
    const copy = await saved(name)
    if (copy) return copy
    const made = await make()
    await store(name, made)
    return Buffer.from(made)
  })()
  underway.set(path, work)
  try {
    return await work
  } finally {
    underway.delete(path)
  }
}

/** Same for JSON. Give it a second name to also keep a copy there, for when the internet is out. */
export const cachedJson = async (name, make, alsoAs = null) => JSON.parse(await cached(name, async () => {
  const body = JSON.stringify(await make())
  if (alsoAs) await store(alsoAs, body)
  return body
}))

/** A saved copy, or null if there is none. */
export async function savedJson(name) {
  const copy = await saved(name)
  return copy && JSON.parse(copy)
}
