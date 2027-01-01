import { COVER_FRAGMENT, COVER_VERTEX, FRAGMENT, VERTEX } from './gas-shaders.js'
import { PARTS, dealPuffs, packPuffs, windPush } from './gas-math.js'
import { compile, describe, layOver, lens, settingsOf } from './gl.js'

const PUFFS = { big: 9000, small: 5000 }
const PICTURE_WIDTH = 860
const SMALL_SCREEN = 700
const FADE_PER_SECOND = 2.6
const STILL_TIME = 40
const LOOP_SECONDS = 3600
const NEAR_ENOUGH_M = 2
/** Seen from the side, all the puffs line up behind each other. Each one gets thinner there, so the cloud still looks like smoke. */
const SIDE_ON = { from: 66, to: 84, thin: 0.2 }
const thinAt = (pitch) => 1 - (1 - SIDE_ON.thin) * Math.min(1, Math.max(0, (pitch - SIDE_ON.from) / (SIDE_ON.to - SIDE_ON.from)))
const SETTINGS = ['matrix', 'time', 'share', 'scale', 'fade', 'wind', 'move', 'big']
const STAYS = [0, 0, 0]

/** A small off-screen picture. Gas is soft, so drawing it small looks the same and runs far faster. */
function createPicture(gl) {
  const [texture, frame] = [gl.createTexture(), gl.createFramebuffer()]
  let size = ''
  function resize(width, height) {
    size = `${width}x${height}`
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  }
  return {
    texture,
    open(width, height) {
      if (size !== `${width}x${height}`) resize(width, height)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.SCISSOR_TEST)
      gl.disable(gl.STENCIL_TEST)
      gl.colorMask(true, true, true, true)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
  }
}

/** Everything the graphics card needs, made once. */
function prepare(gl) {
  const [program, cover] = [compile(gl, VERTEX, FRAGMENT, 'Gas'), compile(gl, COVER_VERTEX, COVER_FRAGMENT, 'Gas picture')]
  const [shape, blank, buffer] = [gl.createVertexArray(), gl.createVertexArray(), gl.createBuffer()]
  gl.bindVertexArray(shape)
  describe(gl, program, buffer, [['a_spot', 3], ['a_seed', PARTS - 3]])
  gl.bindVertexArray(null)
  return { program, cover, settings: settingsOf(gl, program, SETTINGS), shape, blank, buffer, picture: createPicture(gl), pictureAt: gl.getUniformLocation(cover, 'u_picture') }
}

const groundUnder = (map, { lon, lat }) => map.queryTerrainElevation([lon, lat]) ?? 0

/** Hands one day's puffs to the graphics card. */
function sendPuffs(gl, kit, map, { plumes, origin }, count) {
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < SMALL_SCREEN
  const puffs = dealPuffs(plumes, isSmall ? count.small : count.big)
  const packed = packPuffs(puffs, origin, (cell) => groundUnder(map, cell))
  gl.bindBuffer(gl.ARRAY_BUFFER, kit.buffer)
  gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW)
  const biggest = plumes.reduce((a, b) => ((b.kg ?? 0) > (a.kg ?? 0) ? b : a))
  return { origin, plumes, ground: groundUnder(map, origin), count: puffs.length, wind: windPush(biggest.wind) }
}

function drawPuffs(gl, { program, settings, shape }, { matrix, scale }, { time, share, fade, scene, move, big }) {
  gl.useProgram(program)
  gl.bindVertexArray(shape)
  gl.uniformMatrix4fv(settings.matrix, false, matrix)
  gl.uniform1f(settings.time, time)
  gl.uniform1f(settings.share, share)
  gl.uniform1f(settings.scale, scale)
  gl.uniform1f(settings.fade, fade)
  gl.uniform2fv(settings.wind, scene.wind)
  gl.uniform3fv(settings.move, move)
  gl.uniform1f(settings.big, big)
  layOver(gl)
  gl.drawArrays(gl.POINTS, 0, scene.count)
  gl.bindVertexArray(null)
}

function drawPicture(gl, { cover, blank, picture, pictureAt }) {
  gl.useProgram(cover)
  gl.bindVertexArray(blank)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, picture.texture)
  gl.uniform1i(pictureAt, 0)
  layOver(gl)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindVertexArray(null)
}

/** A MapLibre layer that draws the measured gas as thousands of soft puffs. */
export function createGasLayer({ isStill, id = 'gas', puffs = PUFFS, big = 1 }) {
  let [map, gl, kit] = [null, null, null]
  let [scene, waiting] = [null, null]
  let [share, fade, before, move] = [0, 0, 0, STAYS]

  /** Old gas fades out, then the new day fades in. */
  function step(seconds) {
    if (waiting && (fade <= 0 || !scene)) {
      scene = sendPuffs(gl, kit, map, waiting, puffs)
      waiting = null
    }
    fade = Math.min(1, Math.max(0, fade + (waiting || !scene ? -1 : 1) * FADE_PER_SECOND * seconds))
  }

  return {
    id, type: 'custom', renderingMode: '3d',
    onAdd(owner, context) {
      [map, gl] = [owner, context]
      kit = prepare(gl)
    },
    show(plumes, origin) {
      if (!plumes.length) return
      waiting = { plumes, origin }
      map.triggerRepaint()
    },
    /** Hills can load after the gas does. This lifts the gas onto them, so it is never under the ground. */
    fitGround() {
      if (!scene || Math.abs(groundUnder(map, scene.origin) - scene.ground) < NEAR_ENOUGH_M) return
      scene = sendPuffs(gl, kit, map, scene, puffs)
      map.triggerRepaint()
    },
    clear: () => { [scene, waiting, fade, share, move] = [null, null, 0, 0, STAYS] },
    /** Slides the whole cloud, in metres east, north and up. Only the puff that rides the wind uses this. */
    moveTo(steps) {
      move = steps
      map.triggerRepaint()
    },
    setShare(value) {
      share = value
      map.triggerRepaint()
    },
    /** Draws the puffs small, off screen. */
    prerender(_, { defaultProjectionData: view }) {
      const now = performance.now() / 1000
      step(Math.min(0.1, now - before))
      before = now
      if (!scene) return
      const { width, height } = map.getCanvas()
      const shrink = Math.min(1, PICTURE_WIDTH / Math.max(width, height))
      kit.picture.open(Math.round(width * shrink), Math.round(height * shrink))
      drawPuffs(gl, kit, lens(map, scene.origin, view, shrink), { time: isStill ? STILL_TIME : now % LOOP_SECONDS, share, fade: fade * thinAt(map.getPitch()), scene, move, big })
      if (!isStill || fade < 1 || waiting) map.triggerRepaint()
    },
    render() {
      if (scene) drawPicture(gl, kit)
    },
  }
}
