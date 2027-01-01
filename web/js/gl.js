import { multiply } from './gas-math.js'

/** Small helpers every drawing layer shares. */
const WORLD_PIXELS = 512

export function compile(gl, vertex, fragment, name) {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${name} shader: ${gl.getShaderInfoLog(shader)}`)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${name} program: ${gl.getProgramInfoLog(program)}`)
  return program
}

/** Finds each setting by name, so the drawing code can say settings.time instead of looking it up every frame. */
export const settingsOf = (gl, program, names) => Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, `u_${name}`)]))

/** Tells the graphics card how a packed list is laid out: [name, how many numbers, once per copy?]. */
export function describe(gl, program, buffer, parts, perCopy = false) {
  const whole = parts.reduce((sum, [, size]) => sum + size, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  parts.reduce((from, [name, size]) => {
    const at = gl.getAttribLocation(program, name)
    if (at >= 0) {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, whole * 4, from * 4)
      gl.vertexAttribDivisor(at, perCopy ? 1 : 0)
    }
    return from + size
  }, 0)
}

/** Draws on top of what is there, letting light add up. */
export function layOver(gl) {
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.CULL_FACE)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
}

/** Where metres around a place land on screen, and how many picture pixels one metre covers up close. */
export function lens(map, origin, view, shrink = 1) {
  const spot = window.maplibregl.MercatorCoordinate.fromLngLat([origin.lon, origin.lat], 0)
  const metre = spot.meterInMercatorCoordinateUnits()
  const place = [metre, 0, 0, 0, 0, -metre, 0, 0, 0, 0, metre, 0, spot.x, spot.y, 0, 1]
  const camera = view.projectionTransition > 0 ? view.fallbackMatrix : view.mainMatrix
  return { matrix: new Float32Array(multiply(camera, place)), scale: metre * WORLD_PIXELS * 2 ** map.getZoom() * map.transform.cameraToCenterDistance * map.getPixelRatio() * shrink }
}
