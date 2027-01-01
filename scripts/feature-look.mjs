import { load } from './files.mjs'

/**
 * A first look only: does each column go up and down together with what was measured? It is one number per column on the
 * landfills where gas was seen, so it proves nothing by itself. It is never saved, and data/features.json never sees it.
 */
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Places in line, 1 for the smallest. Ties share the middle of their places. */
export function ranks(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return values.map((v) => (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2 + 1)
}

/** 1 means the two always go up together, -1 means one goes down when the other goes up, 0 means no link. */
export function linkBetween(a, b) {
  const [x, y] = [ranks(a), ranks(b)]
  const [mx, my] = [mean(x), mean(y)]
  const top = x.reduce((sum, v, i) => sum + (v - mx) * (y[i] - my), 0)
  const size = Math.sqrt(x.reduce((sum, v) => sum + (v - mx) ** 2, 0) * y.reduce((sum, v) => sum + (v - my) ** 2, 0))
  return size ? top / size : 0
}

/** How closely a column follows the measured amount, using only landfills that have both. */
export function firstLook({ columns, rows }, measured) {
  const kgOf = new Map(measured.map((d) => [d.id, d.seen.kg]))
  const both = rows.filter((r) => kgOf.has(r.id))
  return columns.map(({ name, filled }) => {
    const pairs = both.filter((r) => r[name] !== null)
    return { name, filled, count: pairs.length, link: linkBetween(pairs.map((r) => r[name]), pairs.map((r) => kgOf.get(r.id))) }
  })
}

const isRunDirectly = process.argv[1] === new URL(import.meta.url).pathname
if (isRunDirectly) {
  const [features, { dumps }] = await Promise.all([load('data/features.json'), load('web/data/world.json')])
  const found = firstLook(features, dumps).sort((a, b) => Math.abs(b.link) - Math.abs(a.link))
  process.stdout.write('FIRST LOOK ONLY: link with measured kg, on landfills where gas was seen\n')
  found.forEach((f) => process.stdout.write(`${f.link.toFixed(2).padStart(6)}  ${String(f.count).padStart(4)} landfills  ${(f.filled * 100).toFixed(1).padStart(5)}% of all filled  ${f.name}\n`))
}
