/** Simple solid shapes, as triangles: three numbers for where each corner is, and three for which way it faces. */
const FULL_TURN = Math.PI * 2
const quad = (a, b, c, d) => [a, b, c, b, d, c].flat()

/** A round post, one metre high and one metre from its middle to its side. */
export function postShape(sides = 28) {
  const at = (n) => [Math.cos((n / sides) * FULL_TURN), Math.sin((n / sides) * FULL_TURN)]
  const corner = ([x, y], z, facing) => [x, y, z, ...facing]
  return Float32Array.from(Array.from({ length: sides }, (_, n) => {
    const [a, b] = [at(n), at(n + 1)]
    const wall = quad(corner(a, 0, [...a, 0]), corner(b, 0, [...b, 0]), corner(a, 1, [...a, 0]), corner(b, 1, [...b, 0]))
    return [...wall, ...corner([0, 0], 1, [0, 0, 1]), ...corner(a, 1, [0, 0, 1]), ...corner(b, 1, [0, 0, 1])]
  }).flat())
}

/** A ball one metre from its middle to its skin. */
export function ballShape(around = 48, up = 24) {
  const at = (n, m) => {
    const [turn, tilt] = [(n / around) * FULL_TURN, (m / up - 0.5) * Math.PI]
    const spot = [Math.cos(turn) * Math.cos(tilt), Math.sin(turn) * Math.cos(tilt), Math.sin(tilt)]
    return [...spot, ...spot]
  }
  return Float32Array.from(Array.from({ length: around * up }, (_, i) => {
    const [n, m] = [i % around, Math.floor(i / around)]
    return quad(at(n, m), at(n + 1, m), at(n, m + 1), at(n + 1, m + 1))
  }).flat())
}

/** Eases one size toward another, and lands on it exactly. */
export const easeTo = (now, goal, share) => (Math.abs(goal - now) < 0.5 ? goal : now + (goal - now) * share)

/** Pixels between a name tag and what it names, and between two tags. */
export const TAG_GAP = 6
const touches = (a, b) => Math.abs(a.x - b.x) < (a.wide + b.wide) / 2 + TAG_GAP && a.y > b.y - b.tall - TAG_GAP && b.y > a.y - a.tall - TAG_GAP
/** Slides a tag sideways so all of it stays on the screen. */
export const keepIn = (x, wide, screen) => Math.max(wide / 2 + TAG_GAP, Math.min(screen - wide / 2 - TAG_GAP, x))
/** Moves a tag up until it touches none of the ones already placed. x is its middle, and y is its bottom. */
export function stacked(box, placed) {
  const other = placed.find((one) => touches(box, one))
  return other ? stacked({ ...box, y: other.y - other.tall - TAG_GAP - 1 }, placed) : box
}
