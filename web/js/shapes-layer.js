import { multiply } from './gas-math.js'
import { compile, describe, lens, settingsOf } from './gl.js'
import { TAG_GAP, ballShape, easeTo, keepIn, postShape, stacked } from './shape-math.js'

/** Solid posts and balls that stand on the ground, each with a name tag if it has one. */
const NUMBERS = 6
const EASE = 7
const METRES_PER_DEGREE = 111_195
const ORANGE = [1, 0.478, 0.102]
const WHITE = [1, 1, 1]
const COLORS = { orange: ORANGE, white: WHITE, gray: [0.42, 0.42, 0.42] }

const VERTEX = `#version 300 es
in vec3 a_corner, a_facing, i_place, i_color;
in vec2 i_size;
uniform mat4 u_matrix;
out vec3 v_color, v_facing;
void main() {
  v_color = i_color;
  v_facing = a_facing;
  gl_Position = u_matrix * vec4(i_place + a_corner * vec3(i_size.xx, i_size.y), 1.0);
}`
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 v_color, v_facing;
out vec4 color;
void main() {
  float light = dot(normalize(v_facing), normalize(vec3(-0.55, 0.35, 0.8)));
  color = vec4(v_color * (0.66 + 0.4 * max(light, -0.3)), 1.0);
}`

/** One solid as numbers for the graphics card. A ball sits on the ground, so its middle is one size up. */
export const copyOf = ({ kind, east, north, wide, color = 'orange' }, ground, size) => (kind === 'ball'
  ? [east, north, ground + size, ...COLORS[color], size, size]
  : [east, north, ground, ...COLORS[color], wide, size])
const topOf = ({ kind }, ground, size) => ground + (kind === 'ball' ? size * 2 : size)

function bufferFor(gl, program, data) {
  const [shape, corners, copies] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer()]
  gl.bindVertexArray(shape)
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  describe(gl, program, corners, [['a_corner', 3], ['a_facing', 3]])
  describe(gl, program, copies, [['i_place', 3], ['i_color', 3], ['i_size', 2]], true)
  gl.bindVertexArray(null)
  return { shape, copies, corners: data.length / NUMBERS }
}

/** Sets how the solids hide each other. The hills do not hide them, so every one can be counted. */
function standUp(gl) {
  gl.disable(gl.BLEND)
  gl.disable(gl.CULL_FACE)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.depthMask(true)
  gl.depthRange(0, 1)
  gl.clearDepth(1)
  gl.clear(gl.DEPTH_BUFFER_BIT)
}

/** A MapLibre layer. Each solid is { kind: 'post' or 'ball', east, north, wide, size, color, tag }. "size" is how tall, or how far from the middle to the skin. */
export function createShapesLayer({ isStill }) {
  let [map, gl, kit, origin, solids, before] = [null, null, null, null, [], 0]
  const groundAt = ({ east, north }) => map.queryTerrainElevation([origin.lon + east / (METRES_PER_DEGREE * Math.cos((origin.lat * Math.PI) / 180)), origin.lat + north / METRES_PER_DEGREE]) ?? 0

  /** Where the top of a solid lands on screen, or null when it is behind us or still flat. */
  function topOnScreen({ about, ground, now }, matrix) {
    const spot = multiply(matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, about.east, about.north, topOf(about, ground, now), 1]).slice(12)
    const { clientWidth: width, clientHeight: height } = map.getCanvas()
    return spot[3] > 0 && now > 0 ? [((spot[0] / spot[3] + 1) / 2) * width, ((1 - spot[1] / spot[3]) / 2) * height] : null
  }
  /** Keeps every name tag right above its solid. Two that would touch are stacked. */
  function placeTags(matrix) {
    solids.filter(({ about }) => about.tag).reduce((placed, solid) => {
      const { tag } = solid.about
      const top = topOnScreen(solid, matrix)
      tag.style.visibility = top ? 'visible' : 'hidden'
      if (!top) return placed
      const box = stacked({ x: keepIn(top[0], tag.offsetWidth, map.getCanvas().clientWidth), y: top[1] - TAG_GAP, wide: tag.offsetWidth, tall: tag.offsetHeight }, placed)
      tag.style.transform = `translate(-50%, -100%) translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px)`
      return [...placed, box]
    }, [])
  }
  function draw(view) {
    const { matrix } = lens(map, origin, view)
    standUp(gl)
    gl.useProgram(kit.program)
    gl.uniformMatrix4fv(kit.settings.matrix, false, matrix)
    for (const kind of ['post', 'ball']) {
      const mine = solids.filter(({ about, now }) => about.kind === kind && now > 0)
      if (!mine.length) continue
      const { shape, copies, corners } = kit[kind]
      gl.bindVertexArray(shape)
      gl.bindBuffer(gl.ARRAY_BUFFER, copies)
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(mine.flatMap(({ about, ground, now }) => copyOf(about, ground, now))), gl.DYNAMIC_DRAW)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, mine.length)
    }
    gl.bindVertexArray(null)
    placeTags(matrix)
  }
  function clear() {
    solids.forEach(({ about }) => about.tag?.remove())
    solids = []
    map?.triggerRepaint()
  }

  return {
    id: 'shapes', type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      const program = compile(gl, VERTEX, FRAGMENT, 'Solids')
      kit = { program, settings: settingsOf(gl, program, ['matrix']), post: bufferFor(gl, program, postShape()), ball: bufferFor(gl, program, ballShape()) }
    },
    /** Stands solids up around a place. They start flat and grow to their size. */
    show(place, list) {
      clear()
      origin = place
      solids = list.map((about) => ({ about, ground: groundAt(about), now: 0, goal: about.size }))
      solids.forEach(({ about }) => { if (about.tag) map.getContainer().append(about.tag) })
      map.triggerRepaint()
    },
    /** New sizes, in the same order as the list. */
    grow(sizes) {
      solids = solids.map((solid, at) => ({ ...solid, goal: sizes[at] ?? solid.goal }))
      map.triggerRepaint()
    },
    clear,
    fitGround() {
      solids = solids.map((solid) => ({ ...solid, ground: groundAt(solid.about) }))
      map?.triggerRepaint()
    },
    render(_, { defaultProjectionData: view }) {
      const time = performance.now() / 1000
      const share = isStill ? 1 : Math.min(1, EASE * Math.min(0.1, time - before))
      before = time
      if (!solids.length) return
      solids = solids.map((solid) => ({ ...solid, now: easeTo(solid.now, solid.goal, share) }))
      draw(view)
      if (solids.some(({ now, goal }) => now !== goal)) map.triggerRepaint()
    },
  }
}
