/** A forest of small yes-or-no trees. Each one learns from a different handful of examples, and they vote. */
const LEAF = -1

/** The same "random" numbers every time, so a second run gives the same answer. */
export function dice(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** How mixed a group is. 0 means everyone in it agrees. */
const mixed = (yes, all) => (all ? (2 * yes * (all - yes)) / all : 0)

/** Tries a few columns at a few random cuts, and keeps the one that sorts yes from no the best. */
function bestCut({ rows, width, isYes }, group, roll, { tries, cuts }) {
  let best = null
  for (let t = 0; t < tries; t += 1) {
    const column = Math.floor(roll() * width)
    for (let c = 0; c < cuts; c += 1) {
      const cut = rows[group[Math.floor(roll() * group.length)] * width + column]
      let [leftAll, leftYes, allYes] = [0, 0, 0]
      for (const at of group) {
        allYes += isYes[at]
        if (rows[at * width + column] < cut) { leftAll += 1; leftYes += isYes[at] }
      }
      const cost = mixed(leftYes, leftAll) + mixed(allYes - leftYes, group.length - leftAll)
      if (leftAll && leftAll < group.length && (!best || cost < best.cost)) best = { column, cut, cost }
    }
  }
  return best
}

/** One tree as a flat list of nodes: [column, cut, where to go if below, where to go if not], or [LEAF, share of yes]. */
function growTree(data, group, roll, options, depth = 0, nodes = []) {
  const at = nodes.length
  const yes = group.reduce((sum, i) => sum + data.isYes[i], 0)
  nodes.push([LEAF, yes / group.length])
  if (depth >= options.deepest || group.length < options.smallest * 2 || !yes || yes === group.length) return nodes
  const best = bestCut(data, group, roll, options)
  if (!best) return nodes
  const isLeft = (i) => data.rows[i * data.width + best.column] < best.cut
  const [left, right] = [group.filter(isLeft), group.filter((i) => !isLeft(i))]
  if (left.length < options.smallest || right.length < options.smallest) return nodes
  const node = [best.column, best.cut, nodes.length, 0]
  growTree(data, left, roll, options, depth + 1, nodes)
  node[3] = nodes.length
  growTree(data, right, roll, options, depth + 1, nodes)
  nodes[at] = node
  return nodes
}

export const OPTIONS = { trees: 120, deepest: 12, smallest: 4, tries: 12, cuts: 8, each: 5000, seed: 20261225 }

/** Grows the forest. Every tree gets as many "yes" examples as "no" ones, because open trash is rare. */
export function growForest(data, options = OPTIONS) {
  const roll = dice(options.seed)
  const all = Array.from(data.isYes.keys())
  const [yes, no] = [all.filter((i) => data.isYes[i]), all.filter((i) => !data.isYes[i])]
  const some = (list) => Array.from({ length: options.each / 2 }, () => list[Math.floor(roll() * list.length)])
  return Array.from({ length: options.trees }, () => growTree(data, [...some(yes), ...some(no)], roll, options))
}

function askTree(nodes, rows, from) {
  let node = nodes[0]
  while (node[0] !== LEAF) node = nodes[rows[from + node[0]] < node[1] ? node[2] : node[3]]
  return node[1]
}
/** How sure the forest is about every row, from 0 to 1. */
export const askForest = (forest, { rows, width }) => Float32Array.from({ length: rows.length / width }, (_, at) => forest.reduce((sum, tree) => sum + askTree(tree, rows, at * width), 0) / forest.length)
