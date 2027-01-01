/** A small grid of ground heights around a place, so streaks and lights can follow the hills. */
export const CELLS = 48
const METRES_PER_DEGREE = 111_195

export function groundGrid(map, { lat, lon }, reach) {
  const heights = new Float32Array(CELLS * CELLS)
  const wide = METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)
  for (let row = 0; row < CELLS; row += 1) {
    for (let column = 0; column < CELLS; column += 1) {
      const [east, north] = [column, row].map((n) => (n / (CELLS - 1) - 0.5) * 2 * reach)
      heights[row * CELLS + column] = map.queryTerrainElevation([lon + east / wide, lat + north / METRES_PER_DEGREE]) ?? 0
    }
  }
  return heights
}

export function sendGround(gl, texture, heights) {
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CELLS, CELLS, 0, gl.RED, gl.FLOAT, heights)
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value)
}

/** Reads the grid inside a shader, smoothly. */
export const GROUND_AT = `
uniform sampler2D u_ground;
uniform float u_reach;
float groundAt(vec2 spot) {
  vec2 grid = clamp((spot / u_reach * 0.5 + 0.5) * ${CELLS - 1}.0, 0.0, ${CELLS - 1}.0 - 0.001);
  ivec2 i = ivec2(grid);
  vec2 f = fract(grid);
  float low = mix(texelFetch(u_ground, i, 0).r, texelFetch(u_ground, i + ivec2(1, 0), 0).r, f.x);
  float high = mix(texelFetch(u_ground, i + ivec2(0, 1), 0).r, texelFetch(u_ground, i + ivec2(1, 1), 0).r, f.x);
  return mix(low, high, f.y);
}`
