/** Each puff starts at a measured spot, rises, and drifts the way the wind blew that day. */
export const VERTEX = `#version 300 es
precision highp float;
in vec3 a_spot;
in vec4 a_seed;
uniform mat4 u_matrix;
uniform float u_time, u_share, u_scale, u_fade, u_big;
uniform vec2 u_wind;
uniform vec3 u_move;
out float v_alpha; out float v_heat; out float v_turn;
void main() {
  float life = mix(6.0, 12.0, a_seed.y);
  float age = fract(u_time / life + a_seed.x);
  float turn = a_seed.x * 6.2832;
  vec2 swirl = vec2(sin(u_time * 0.35 + turn * 3.0 + a_spot.y * 0.02), cos(u_time * 0.31 + turn * 5.0 + a_spot.x * 0.02)) * (6.0 + 34.0 * age) * u_big;
  float rise = 5.0 + pow(age, 0.75) * mix(35.0, 170.0, a_seed.y * a_seed.y) * (0.45 + 0.55 * a_seed.w) * u_big;
  gl_Position = u_matrix * vec4(a_spot.xy + u_move.xy + u_wind * age + swirl, a_spot.z + u_move.z + rise, 1.0);
  float shown = smoothstep(a_seed.z - 0.01, a_seed.z, u_share);
  gl_PointSize = clamp(mix(24.0, 104.0, sqrt(age)) * u_big * u_scale / gl_Position.w, 1.0, 64.0);
  v_alpha = shown * u_fade * smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.3) * (0.35 + 0.65 * a_seed.w);
  v_heat = (1.0 - age) * a_seed.w;
  v_turn = turn + u_time * (a_seed.y - 0.5) * 0.5;
  if (v_alpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`

export const FRAGMENT = `#version 300 es
precision mediump float;
in float v_alpha; in float v_heat; in float v_turn;
out vec4 color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float edge = 1.0 - dot(p, p);
  if (edge <= 0.0) discard;
  vec2 q = mat2(cos(v_turn), sin(v_turn), -sin(v_turn), cos(v_turn)) * p * 2.2 + v_turn * 7.0;
  float puff = edge * edge * (0.45 + 0.75 * noise(q));
  float a = puff * v_alpha * 0.34;
  color = vec4(a, a * v_heat, 0.0, a);
}`

/** Turns the finished gas picture into matte orange smoke: pale where it is thin, deep where it is thick, shaded as if the sun were up and to the left. */
export const COVER_VERTEX = `#version 300 es
out vec2 v_at;
void main() {
  v_at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v_at * 2.0 - 1.0, 0.0, 1.0);
}`
export const COVER_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 v_at;
uniform sampler2D u_picture;
out vec4 color;
const vec3 THIN = vec3(1.0, 0.80, 0.58), MIDDLE = vec3(1.0, 0.48, 0.10), THICK = vec3(0.80, 0.24, 0.02);
const vec3 SUN = vec3(-0.52, 0.62, 0.59);
float gasAt(vec2 step) { return texture(u_picture, v_at + step).a; }
void main() {
  float amount = texture(u_picture, v_at).a;
  if (amount < 0.004) discard;
  vec2 near = 3.0 / vec2(textureSize(u_picture, 0));
  vec2 slope = vec2(gasAt(vec2(near.x, 0.0)) - gasAt(vec2(-near.x, 0.0)), gasAt(vec2(0.0, near.y)) - gasAt(vec2(0.0, -near.y)));
  float light = dot(normalize(vec3(-slope * 3.2, 0.42)), SUN);
  vec3 smoke = mix(mix(THIN, MIDDLE, smoothstep(0.08, 0.5, amount)), THICK, smoothstep(0.5, 1.0, amount));
  float a = smoothstep(0.0, 0.8, amount) * 0.9;
  color = vec4(smoke * mix(0.62, 1.16, clamp(light, 0.0, 1.0)) * a, a);
}`
