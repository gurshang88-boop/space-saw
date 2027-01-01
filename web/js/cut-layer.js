import { ACROSS, DEEP, bestBearing, eyeOf, fitToward, frameCut, gridShape, measureCut, pipeSpots, sizeFor, turned } from './cut-math.js'
import { GAS_FRAGMENT, GAS_VERTEX, HOLE_FRAGMENT, HOLE_VERTEX, MOST_PIPES, PIPE_FRAGMENT, PIPE_VERTEX } from './cut-shaders.js'
import { multiply } from './gas-math.js'
import { compile, describe, layOver, lens, settingsOf } from './gl.js'

const DOTS = 620
const SEEDS = 4
const METRES_PER_DEGREE = 111_195
const LOOP_SECONDS = 3600
const STILL_TIME = 40
const PER_SECOND = 1.1
const SHARED = ['matrix', 'ground', 'eye', 'size', 'floor', 'open']
/** One upright strip, from its bottom left to its top right. */
const STRIP = new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1])
/** What is showing, each from 0 to 1. The layer moves each one a little every frame, so nothing pops. */
export const CLOSED = { open: 0, rot: 0, gas: 0, grown: 0, leak: 0 }

const placeAt = ({ lon, lat }, [east, north]) => [lon + east / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)), lat + north / METRES_PER_DEGREE]
/** Every value one small step closer to where it should be. */
export const nudge = (now, goal, step) => Object.fromEntries(Object.entries(goal).map(([name, value]) => [name, now[name] + Math.sign(value - now[name]) * Math.min(step, Math.abs(value - now[name]))]))

function shapeOf(gl, program, data, parts, perCopy = false) {
  const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()]
  gl.bindVertexArray(shape)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
  describe(gl, program, buffer, parts, perCopy)
  gl.bindVertexArray(null)
  return shape
}
function prepare(gl) {
  const make = (vertex, fragment, name, extra, data, parts) => {
    const program = compile(gl, vertex, fragment, name)
    return { program, settings: settingsOf(gl, program, [...SHARED, ...extra]), shape: shapeOf(gl, program, data, parts) }
  }
  return {
    ground: gl.createTexture(),
    hole: make(HOLE_VERTEX, HOLE_FRAGMENT, 'Cut', ['rot'], gridShape(), [['a_step', 2]]),
    pipe: make(PIPE_VERTEX, PIPE_FRAGMENT, 'Pipes', ['pipes', 'grown'], STRIP, [['a_step', 2]]),
    gas: make(GAS_VERTEX, GAS_FRAGMENT, 'Rising gas', ['pipes', 'time', 'scale', 'gas', 'grown', 'caught', 'leak', 'count'], Float32Array.from({ length: DOTS * SEEDS }, Math.random), [['a_seed', SEEDS]]),
  }
}
function sendHeights(gl, texture, heights) {
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, ACROSS + 1, DEEP + 1, 0, gl.RED, gl.FLOAT, heights)
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
}

/** A MapLibre layer that slices a landfill open. What is inside is our drawing. Only the ground's shape and the pipe numbers are real. */
export function createCutLayer({ isStill }) {
  let [map, gl, kit, scene] = [null, null, null, null]
  let [now, goal, before] = [CLOSED, CLOSED, 0]

  const heightAt = (origin) => (steps) => map.queryTerrainElevation(placeAt(origin, steps)) ?? 0
  function measure() {
    const cut = measureCut(heightAt(scene.origin), scene.size, scene.bearing)
    sendHeights(gl, kit.ground, cut.heights)
    scene = { ...scene, ...cut }
  }
  /** Turns the usual matrix so "right" and "away from us" are along the cut. */
  function viewOf(view) {
    const { matrix, scale } = lens(map, scene.origin, view)
    const [right, away] = [turned(scene.bearing, [1, 0]), turned(scene.bearing, [0, 1])]
    const own = multiply(matrix, [right[0], right[1], 0, 0, away[0], away[1], 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    return { matrix: new Float32Array(own), scale, eye: eyeOf(own) }
  }
  function begin({ program, settings, shape }, { matrix, eye }) {
    gl.useProgram(program)
    gl.bindVertexArray(shape)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, kit.ground)
    gl.uniform1i(settings.ground, 0)
    gl.uniformMatrix4fv(settings.matrix, false, matrix)
    gl.uniform3fv(settings.eye, eye)
    gl.uniform2f(settings.size, scene.size.half, scene.size.toward)
    gl.uniform1f(settings.floor, scene.floor)
    gl.uniform1f(settings.open, now.open)
    if (settings.pipes) gl.uniform1fv(settings.pipes, Float32Array.from({ length: MOST_PIPES }, (_, i) => scene.pipes[i] ?? 0))
    if (settings.grown) gl.uniform1f(settings.grown, now.grown)
  }
  function draw(view) {
    const seen = viewOf(view)
    layOver(gl)
    begin(kit.hole, seen)
    gl.uniform1f(kit.hole.settings.rot, now.rot)
    gl.drawArrays(gl.TRIANGLES, 0, ACROSS * DEEP * 6)
    if (scene.pipes.length && now.grown > 0) {
      begin(kit.pipe, seen)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.pipes.length)
    }
    if (now.gas > 0) {
      const { settings } = kit.gas
      begin(kit.gas, seen)
      gl.uniform1i(settings.count, scene.pipes.length)
      for (const [name, value] of Object.entries({ time: isStill ? STILL_TIME : (performance.now() / 1000) % LOOP_SECONDS, scale: seen.scale, gas: now.gas, caught: scene.caught, leak: now.leak })) gl.uniform1f(settings[name], value)
      gl.drawArrays(gl.POINTS, 0, DOTS)
    }
    gl.bindVertexArray(null)
  }

  return {
    id: 'cut', type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      kit = prepare(gl)
    },
    /** Measures the ground and says where the camera should stand. Nothing shows until something is set. */
    start(landfill, room, { wells, share }) {
      const ground = heightAt(landfill)
      const bearing = bestBearing(ground, sizeFor(room))
      const size = fitToward(ground, sizeFor(room), bearing)
      scene = { origin: landfill, size, bearing, pipes: pipeSpots(wells, room.height > room.width), caught: share }
      ;[now, goal] = [CLOSED, CLOSED]
      measure()
      const { zoom, center: [east, north] } = frameCut(landfill, ground, size, bearing, room)
      return { bearing, zoom, center: placeAt(landfill, [east, north]) }
    },
    set(next) {
      goal = { ...goal, ...next }
      map.triggerRepaint()
    },
    /** Better hills can load after the cut is made. */
    fitGround: () => { if (scene) measure() },
    stop() {
      scene = null
      map?.triggerRepaint()
    },
    render(_, { defaultProjectionData: view }) {
      const time = performance.now() / 1000
      now = isStill ? goal : nudge(now, goal, PER_SECOND * Math.min(0.1, time - before))
      before = time
      if (!scene) return
      if (now.open > 0) draw(view)
      map.triggerRepaint()
    },
  }
}
