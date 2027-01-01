import { readFile, writeFile } from 'node:fs/promises'
import { withSpots } from '../finder/spots.mjs'

const ROOT = new URL('../', import.meta.url)

export async function load(name) {
  try {
    return JSON.parse(await readFile(new URL(name, ROOT), 'utf8'))
  } catch (error) {
    throw new Error(`Could not read ${name}. Run "npm run data" first. (${error.message})`, { cause: error })
  }
}

/** Like load, but a file that does not exist yet is fine. */
export const loadIfThere = async (name) => {
  try {
    return JSON.parse(await readFile(new URL(name, ROOT), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

/** For big lists the page loads, where every byte is a wait. */
export const savePacked = (name, data) => writeFile(new URL(name, ROOT), `${JSON.stringify(data)}\n`)
export const save = (name, data) => writeFile(new URL(name, ROOT), `${JSON.stringify(data, null, 1)}\n`)

/** Every landfill that reports, with both of the places EPA has for it. data/spots.json is made by scripts/spots.mjs. */
export async function loadLandfills() {
  const [landfills, spots] = await Promise.all([load('data/raw/landfills.json'), load('data/spots.json')])
  return landfills.map((l) => withSpots(l, spots[l.id]))
}

export async function loadRaw() {
  const [landfills, plumes, sources] = await Promise.all([loadLandfills(), load('data/raw/plumes.json'), load('data/raw/sources.json')])
  return { landfills, plumes, sources }
}
