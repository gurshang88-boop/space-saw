import { compile, describe, layOver, lens, settingsOf } from './gl.js'
import { GROUND_AT, groundGrid, sendGround } from './ground.js'

/** Paints a square of ground: where the wind went all year, how thick the gas is, or which squares the AI picked. */
const MESH = 72
const FADE_PER_SECOND = 3
const HALF_BYTE = 255
const CLEAR = { sweep: 1, ring: [0, 0, 0, 0] }

const VERTEX = `#version 300 es
in vec2 a_spot;
uniform mat4 u_matrix;
out vec2 v_spot;
${GROUND_AT}
void main() {
  v_spot = a_spot;
  vec2 place = (a_spot * 2.0 - 1.0) * u_reach;
  gl_Position = u_matrix * vec4(place, groundAt(place), 1.0);
}`
/** Orange patches, with thin lines between steps if asked for, or squares that light up as a line passes over them. */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_spot;
out vec4 color;
uniform highp sampler2D u_amounts;
uniform float u_reach, u_squares, u_sweep, u_strength, u_lines;
uniform vec3 u_color;
uniform vec4 u_ring;
const float STEPS = 5.0;
vec4 over(vec4 top, vec4 under) { return top + under * (1.0 - top.a); }
vec4 patches() {
  float amount = texture(u_amounts, v_spot).r;
  float steps = amount * STEPS;
  float away = abs(fract(steps + 0.5) - 0.5) / max(fwidth(steps), 0.0001);
  float line = (1.0 - smoothstep(0.6, 1.6, away)) * step(0.5, steps) * u_lines;
  float fill = smoothstep(0.02, 0.16, amount) * (0.16 + 0.56 * amount);
  return over(vec4(vec3(1.0), 1.0) * line * 0.5, vec4(u_color, 1.0) * fill);
}
float marked(ivec2 at) {
  ivec2 last = ivec2(int(u_squares) - 1);
  return any(lessThan(at, ivec2(0))) || any(greaterThan(at, last)) ? 0.0 : texelFetch(u_amounts, at, 0).g;
}
vec4 squares() {
  vec2 grid = v_spot * u_squares;
  ivec2 at = ivec2(floor(grid));
  vec2 in_square = fract(grid);
  float middle = (float(at.x) + 0.5) / u_squares;
  float passed = step(middle, u_sweep * 1.3);
  float fresh = passed * clamp(1.0 - (u_sweep * 1.3 - middle) / 0.3, 0.0, 1.0);
  float sure = texelFetch(u_amounts, at, 0).r;
  float edge = min(min(in_square.x, 1.0 - in_square.x), min(in_square.y, 1.0 - in_square.y));
  vec4 look = vec4(1.0) * fresh * (sure * sure * 0.85 + 0.35 * (1.0 - step(0.05, edge)));
  float mine = marked(at);
  float side = 0.0;
  if (abs(marked(at + ivec2(1, 0)) - mine) > 0.5) side = max(side, in_square.x);
  if (abs(marked(at - ivec2(1, 0)) - mine) > 0.5) side = max(side, 1.0 - in_square.x);
  if (abs(marked(at + ivec2(0, 1)) - mine) > 0.5) side = max(side, in_square.y);
  if (abs(marked(at - ivec2(0, 1)) - mine) > 0.5) side = max(side, 1.0 - in_square.y);
  vec4 outline = mine > 0.5 ? vec4(1.0) * step(0.74, side) : vec4(vec3(0.0), 1.0) * step(0.82, side);
  float line = 1.0 - smoothstep(0.0, 0.004, abs(v_spot.x - u_sweep * 1.3));
  return over(vec4(1.0) * line, over(outline * passed, look));
}
void main() {
  vec4 paint = u_squares > 0.0 ? squares() : patches();
  vec2 place = (v_spot * 2.0 - 1.0) * u_reach;
  float far = distance(place, u_ring.xy);
  float wide = max(fwidth(far) * 1.6, 4.0);
  float ring = 1.0 - smoothstep(wide * 0.5, wide * 0.5 + fwidth(far), abs(far - u_ring.z));
  float inside = 1.0 - step(u_ring.z, far);
  paint = over(vec4(u_color, 1.0) * u_ring.w * max(ring, inside * 0.2), paint);
  color = paint * u_strength;
}`

function meshOf(across) {
  const corners = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]
  return Float32Array.from(Array.from({ length: across ** 2 }, (_, i) => corners.flatMap(([x, y]) => [((i % across) + x) / across, (Math.floor(i / across) + y) / across])).flat())
}
/** Two numbers per square: how much, and whether it belongs to what was picked. */
const packed = (amounts, picked) => Uint8Array.from({ length: amounts.length * 2 }, (_, i) => (i % 2 ? (picked?.has(i >> 1) ? HALF_BYTE : 0) : Math.round(Math.min(1, amounts[i >> 1]) * HALF_BYTE)))

function sendAmounts(gl, texture, { across, amounts, picked, isSquares }) {
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, across, across, 0, gl.RG, gl.UNSIGNED_BYTE, packed(amounts, picked))
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  const filter = isSquares ? gl.NEAREST : gl.LINEAR
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
}

const ORANGE = [1, 0.478, 0.102]

/** A MapLibre layer. Rows of amounts go from south to north, and from west to east inside each row. */
export function createPaintLayer({ isStill }) {
  let [map, gl, kit, scene, look] = [null, null, null, null, CLEAR]
  let [strength, goal, before] = [0, 0, 0]
  const repaint = () => map?.triggerRepaint()

  function draw(view) {
    const { program, settings, shape } = kit
    const { matrix } = lens(map, scene.origin, view)
    layOver(gl)
    gl.useProgram(program)
    gl.bindVertexArray(shape)
    ;[[kit.ground, settings.ground], [kit.amounts, settings.amounts]].forEach(([texture, setting], at) => {
      gl.activeTexture(gl.TEXTURE0 + at)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1i(setting, at)
    })
    gl.uniformMatrix4fv(settings.matrix, false, matrix)
    gl.uniform1f(settings.reach, scene.half)
    gl.uniform1f(settings.squares, scene.isSquares ? scene.across : 0)
    gl.uniform1f(settings.sweep, look.sweep)
    gl.uniform1f(settings.lines, Number(scene.hasLines))
    gl.uniform1f(settings.strength, strength)
    gl.uniform3fv(settings.color, ORANGE)
    gl.uniform4fv(settings.ring, look.ring)
    gl.drawArrays(gl.TRIANGLES, 0, MESH * MESH * 6)
    gl.bindVertexArray(null)
    gl.activeTexture(gl.TEXTURE0)
  }

  return {
    id: 'paint', type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      const program = compile(gl, VERTEX, FRAGMENT, 'Paint')
      const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()]
      gl.bindVertexArray(shape)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, meshOf(MESH), gl.STATIC_DRAW)
      describe(gl, program, buffer, [['a_spot', 2]])
      gl.bindVertexArray(null)
      kit = { program, shape, ground: gl.createTexture(), amounts: gl.createTexture(), settings: settingsOf(gl, program, ['matrix', 'ground', 'reach', 'amounts', 'squares', 'sweep', 'strength', 'lines', 'color', 'ring']) }
    },
    /** Puts paint on a square of ground around a place. "half" is how many metres it goes each way. */
    show({ origin, half, across, amounts, picked = null, isSquares = false, hasLines = false }) {
      scene = { origin, half, across, isSquares, hasLines }
      look = CLEAR
      sendGround(gl, kit.ground, groundGrid(map, origin, half))
      sendAmounts(gl, kit.amounts, { across, amounts, picked, isSquares })
      goal = 1
      repaint()
    },
    /** New amounts for the same square of ground. */
    fill(amounts) {
      if (!scene) return
      sendAmounts(gl, kit.amounts, { ...scene, amounts })
      repaint()
    },
    /** sweep: how far the line has gone, 0 to 1. ring: [east, north, metres, how strong]. */
    set(next) {
      look = { ...look, ...next }
      repaint()
    },
    hide() {
      goal = 0
      repaint()
    },
    fitGround: () => { if (scene) sendGround(gl, kit.ground, groundGrid(map, scene.origin, scene.half)) },
    render(_, { defaultProjectionData: view }) {
      const time = performance.now() / 1000
      const step = isStill ? 1 : FADE_PER_SECOND * Math.min(0.1, time - before)
      before = time
      strength += Math.sign(goal - strength) * Math.min(step, Math.abs(goal - strength))
      if (scene && strength > 0) draw(view)
      if (strength !== goal) repaint()
      if (!strength && !goal) scene = null
    },
  }
}
