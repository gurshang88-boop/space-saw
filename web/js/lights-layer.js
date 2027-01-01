import { metresFrom } from './gas-math.js'
import { compile, describe, layOver, lens, settingsOf } from './gl.js'
import { LIGHT_FRAGMENT, LIGHT_VERTEX } from './wind-shaders.js'

const MOST_LIGHTS = 4200
const FEWEST_PEOPLE = 4
const PARTS = 4
const SCATTER_M = 95
const ABOVE_M = 6
const SIZE_PX = 9
const FADE_PER_SECOND = 0.9
const SETTINGS = ['matrix', 'toward', 'slice', 'size', 'time', 'fade']

/** How many people one light stands for, so big cities do not melt the graphics card. */
export const peoplePerLight = (people) => Math.max(FEWEST_PEOPLE, Math.ceil(people / MOST_LIGHTS))

/** Spreads lights around the middle of each census block. */
export function placeLights({ blocks, people }, origin, groundAt, random = Math.random) {
  const each = peoplePerLight(people)
  return blocks.flatMap(([lon, lat, count]) => {
    const [east, north] = metresFrom(origin, [lon, lat])
    const height = groundAt(lon, lat) + ABOVE_M
    return Array.from({ length: Math.max(1, Math.round(count / each)) }, () => {
      const [turn, far] = [random() * 2 * Math.PI, SCATTER_M * Math.sqrt(random())]
      return [east + Math.cos(turn) * far, north + Math.sin(turn) * far, height, random()]
    })
  })
}

/** A MapLibre layer with one small light for every few neighbors. */
export function createLightsLayer({ isStill }) {
  let [map, gl, kit, scene] = [null, null, null, null]
  let [fade, isOn, before] = [0, false, 0]
  let [toward, slice] = [[0, 1], 0]

  function fill() {
    const lights = placeLights(scene.near, scene.origin, (lon, lat) => map.queryTerrainElevation([lon, lat]) ?? 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lights.flat()), gl.STATIC_DRAW)
    scene = { ...scene, count: lights.length }
  }
  function draw(view) {
    const { settings } = kit
    gl.useProgram(kit.program)
    gl.bindVertexArray(kit.shape)
    gl.uniformMatrix4fv(settings.matrix, false, lens(map, scene.origin, view).matrix)
    gl.uniform2fv(settings.toward, toward)
    for (const [name, value] of Object.entries({ slice, size: SIZE_PX * map.getPixelRatio(), time: isStill ? 0 : performance.now() / 1000, fade })) gl.uniform1f(settings[name], value)
    layOver(gl)
    gl.drawArrays(gl.POINTS, 0, scene.count)
    gl.bindVertexArray(null)
  }

  return {
    id: 'lights', type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      const program = compile(gl, LIGHT_VERTEX, LIGHT_FRAGMENT, 'Lights')
      const [shape, buffer] = [gl.createVertexArray(), gl.createBuffer()]
      gl.bindVertexArray(shape)
      describe(gl, program, buffer, [['a_spot', PARTS - 1], ['a_phase', 1]])
      gl.bindVertexArray(null)
      kit = { program, shape, buffer, settings: settingsOf(gl, program, SETTINGS) }
    },
    show(landfill, near) {
      if (scene?.origin.id !== landfill.id) [scene, fade] = [{ origin: landfill, near, count: 0 }, 0]
      isOn = true
      fill()
      map.triggerRepaint()
    },
    /** Hills load a moment after the camera lands. This lifts the lights onto them. */
    fitGround: () => { if (scene && isOn) fill() },
    /** Turns lights in the wind's path hot. Pass null for no wind. */
    pointWind(direction) {
      slice = direction ? 1 : 0
      if (direction) toward = direction
      map.triggerRepaint()
    },
    hide() {
      isOn = false
      map?.triggerRepaint()
    },
    render(_, { defaultProjectionData: view }) {
      const now = performance.now() / 1000
      fade = isStill ? Number(isOn) : Math.min(1, Math.max(0, fade + (isOn ? 1 : -2) * FADE_PER_SECOND * Math.min(0.1, now - before)))
      before = now
      if (!scene?.count || fade <= 0) return
      draw(view)
      map.triggerRepaint()
    },
  }
}
