import { CELLS, groundGrid, sendGround } from './ground.js'
import { compile, describe, layOver, lens, settingsOf } from './gl.js'
import { TOO_LIGHT, towardOf } from './wind-math.js'
import { STREAK_FRAGMENT, STREAK_VERTEX } from './wind-shaders.js'

const REACH_M = 5600
const STREAKS = 1500
const BENDS = 9
const WIDTH_PX = 1.7
const FADE_PER_SECOND = 1.6
/** Streaks run far faster than the real wind, or nobody would see them move. */
const METRES_PER_MPH = 46
const TAIL_PER_MPH = 42
const TAIL = { short: 260, long: 1100 }
const FASTEST = 28
const SEED_PARTS = 4
const TURN_SPEED = 3
const SETTINGS = ['matrix', 'toward', 'screen', 'time', 'speed', 'tail', 'width', 'fade', 'ground', 'reach']

/** A ribbon from head (0) to tail (1), drawn once per streak. */
const ribbon = () => new Float32Array(Array.from({ length: BENDS + 1 }, (_, i) => [i / BENDS, -1, i / BENDS, 1]).flat())
const seeds = () => Float32Array.from({ length: STREAKS * SEED_PARTS }, (_, i) => (i % SEED_PARTS === 1 ? Math.random() * 2 - 1 : Math.random()))

function prepare(gl) {
  const program = compile(gl, STREAK_VERTEX, STREAK_FRAGMENT, 'Wind')
  const [shape, one, many, ground] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer(), gl.createTexture()]
  gl.bindVertexArray(shape)
  gl.bindBuffer(gl.ARRAY_BUFFER, one)
  gl.bufferData(gl.ARRAY_BUFFER, ribbon(), gl.STATIC_DRAW)
  describe(gl, program, one, [['a_shape', 2]])
  gl.bindBuffer(gl.ARRAY_BUFFER, many)
  gl.bufferData(gl.ARRAY_BUFFER, seeds(), gl.STATIC_DRAW)
  describe(gl, program, many, [['a_seed', SEED_PARTS]], true)
  gl.bindVertexArray(null)
  sendGround(gl, ground, new Float32Array(CELLS * CELLS))
  return { program, shape, ground, settings: settingsOf(gl, program, SETTINGS) }
}

/** Turns one direction toward another, a little at a time, so changing the hour swings the wind round. */
export function swing([east, north], [toEast, toNorth], amount) {
  const mixed = [east + (toEast - east) * amount, north + (toNorth - north) * amount]
  const size = Math.hypot(...mixed)
  return size < 0.05 ? [toEast, toNorth] : mixed.map((n) => n / size)
}

/** A MapLibre layer that draws moving wind around a landfill. */
export function createWindLayer({ isStill }) {
  let [map, gl, kit, origin] = [null, null, null, null]
  let [toward, goal, mph] = [[0, 1], [0, 1], 0]
  let [fade, isOn, before, clock] = [0, false, 0, 0]

  function step(seconds) {
    clock += isStill ? 0 : seconds * Math.min(mph, FASTEST)
    toward = swing(toward, goal, isStill ? 1 : Math.min(1, seconds * TURN_SPEED))
    fade = Math.min(1, Math.max(0, fade + (isOn ? 1 : -1) * FADE_PER_SECOND * seconds))
  }
  function draw(view) {
    const { matrix } = lens(map, origin, view)
    const { width, height } = map.getCanvas()
    const { settings } = kit
    gl.useProgram(kit.program)
    gl.bindVertexArray(kit.shape)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, kit.ground)
    gl.uniform1i(settings.ground, 0)
    gl.uniformMatrix4fv(settings.matrix, false, matrix)
    gl.uniform2fv(settings.toward, toward)
    gl.uniform2f(settings.screen, width / 2, height / 2)
    for (const [name, value] of Object.entries({ time: clock, speed: METRES_PER_MPH / 2, tail: Math.min(TAIL.long, TAIL.short + TAIL_PER_MPH * mph), width: WIDTH_PX * map.getPixelRatio(), fade, reach: REACH_M })) gl.uniform1f(settings[name], value)
    layOver(gl)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (BENDS + 1) * 2, STREAKS)
    gl.bindVertexArray(null)
  }

  return {
    id: 'wind', type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      kit = prepare(gl)
    },
    /** Shows the wind for one hour around a landfill. */
    show(landfill, hour) {
      const isNew = origin?.id !== landfill.id || fade === 0
      origin = landfill
      goal = towardOf(hour.from)
      if (isNew) toward = goal
      mph = hour.mph
      isOn = hour.mph >= TOO_LIGHT
      map.triggerRepaint()
    },
    /** Call once the hills have loaded, so the streaks follow them. */
    fitGround() {
      if (origin) sendGround(gl, kit.ground, groundGrid(map, origin, REACH_M))
    },
    hide() {
      isOn = false
      map?.triggerRepaint()
    },
    render(_, { defaultProjectionData: view }) {
      const now = performance.now() / 1000
      step(Math.min(0.1, now - before))
      before = now
      if (!origin || fade <= 0) return
      draw(view)
      map.triggerRepaint()
    },
  }
}
