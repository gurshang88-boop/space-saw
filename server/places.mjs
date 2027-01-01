import { readFile } from 'node:fs/promises'
import { stateName } from '../web/js/words.js'

const FILE = new URL('../data/places.json', import.meta.url)
const MOST = 6
const LONGEST = 60
const SHORT_FOR = { saint: 'st', fort: 'ft', mount: 'mt' }
/** What people call a city, when it is not its name on the map. */
const NICKNAMES = {
  nyc: 'new york ny', 'new york city': 'new york ny', manhattan: 'new york ny', brooklyn: 'new york ny', queens: 'new york ny', bronx: 'new york ny', 'the bronx': 'new york ny', 'staten island': 'new york ny',
  philly: 'philadelphia pa', la: 'los angeles ca', sf: 'san francisco ca', dc: 'washington dc', 'washington dc': 'washington dc', vegas: 'las vegas nv', nola: 'new orleans la',
}
/** How many letters can be wrong, by how long the word is. Short words are too easy to mix up. */
const typosFor = (length) => (length < 4 ? 0 : length < 7 ? 1 : 2)

/** Lower case, no accents, and commas and dashes count as spaces. */
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[,/-]/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
/** "Saint Louis" and "St. Louis" are the same place. */
const short = (words) => words.split(' ').map((word) => SHORT_FOR[word] ?? word).join(' ')
let loading = null

const shape = ([name, state, lat, lon, size]) => {
  const said = plain(name)
  const [key, full] = [`${said} ${plain(state)}`.trim(), `${said} ${plain(stateName(state))}`.trim()]
  return { name, state, lat, lon, size, said, keys: [...new Set([key, full, short(key), short(full)])] }
}
const load = () => {
  loading ??= readFile(FILE, 'utf8').then((text) => JSON.parse(text).map(shape))
  return loading
}

/** How many letters have to change to turn one word into the other. Stops counting once it is past the most allowed. */
export function lettersOff(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
    if (Math.min(...next) > most) return most + 1
    row = next
  }
  return row[b.length]
}

/** When nothing starts with what was typed, the names that are only a letter or two away. People rarely get the first letter wrong. */
function almost(places, wanted) {
  const most = typosFor(wanted.length)
  if (!most || /\d/.test(wanted)) return []
  return places.filter((p) => p.said[0] === wanted[0]).map((p) => ({ ...p, off: Math.min(lettersOff(p.said, wanted, most), lettersOff(p.keys[0], wanted, most)) }))
    .filter((p) => p.off <= most).sort((a, b) => a.off - b.off || b.size - a.size)
}

/** Finds towns and ZIP codes that start with what was typed. Nicknames and exact names first, then bigger places. */
export async function findPlaces(typed) {
  const wanted = plain(String(typed).slice(0, LONGEST))
  if (wanted.length < 2) return []
  const places = await load()
  const [brief, called] = [short(wanted), Object.hasOwn(NICKNAMES, wanted) ? NICKNAMES[wanted] : null]
  const rank = (p) => (p.keys[0] === called ? 2 : p.said === wanted || p.said === brief ? 1 : 0)
  const starts = places.filter((p) => p.keys[0] === called || p.keys.some((key) => key.startsWith(wanted) || key.startsWith(brief))).sort((a, b) => rank(b) - rank(a) || b.size - a.size)
  return (starts.length ? starts : almost(places, wanted)).slice(0, MOST).map(({ name, state, lat, lon }) => ({ name, state, lat, lon }))
}
