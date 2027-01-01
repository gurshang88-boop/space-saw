/** Draws the inside of the landfill: a hole in the ground with trash in its walls, pipes, and gas moving up. */
import { ACROSS, DEEP } from './cut-math.js'

export const MOST_PIPES = 6
/** Shared by all three: where the ground is, how far the cut has opened, and whether a spot can be seen through the hole. */
const SHARED = `
uniform sampler2D u_ground;
uniform vec3 u_eye;
uniform vec2 u_size;
uniform float u_floor, u_open;
float groundAt(vec2 spot) {
  vec2 grid = clamp((spot / u_size * 0.5 + 0.5) * vec2(${ACROSS}.0, ${DEEP}.0), vec2(0.0), vec2(${ACROSS}.0, ${DEEP}.0) - 0.001);
  ivec2 i = ivec2(grid);
  vec2 f = fract(grid);
  float low = mix(texelFetch(u_ground, i, 0).r, texelFetch(u_ground, i + ivec2(1, 0), 0).r, f.x);
  float high = mix(texelFetch(u_ground, i + ivec2(0, 1), 0).r, texelFetch(u_ground, i + ivec2(1, 1), 0).r, f.x);
  return mix(low, high, f.y);
}
float frontEdge() { return mix(u_size.y, -u_size.y, u_open); }
float sideEdge() { return u_size.x * smoothstep(0.0, 0.35, u_open); }
bool isSeen(vec3 spot) {
  float front = frontEdge();
  if (spot.z >= groundAt(spot.xy)) return true;
  if (u_eye.y >= front) return true;
  float t = (front - u_eye.y) / (spot.y - u_eye.y);
  vec3 over = mix(u_eye, spot, t);
  return over.z > groundAt(over.xy) && abs(over.x) < sideEdge();
}`
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`

export const HOLE_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 a_step;
uniform mat4 u_matrix;
out vec3 v_at;
${SHARED}
void main() {
  vec2 spot = (a_step * 2.0 - 1.0) * u_size;
  v_at = vec3(spot, groundAt(spot));
  gl_Position = u_matrix * vec4(v_at, 1.0);
}`

/** Every dot of the hole looks along its own line of sight and paints whichever wall it hits first. */
export const HOLE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 v_at;
out vec4 color;
uniform float u_rot;
${SHARED}
${NOISE}
const vec3 SOIL = vec3(0.45, 0.36, 0.26), CLAY = vec3(0.40, 0.39, 0.38);
vec3 bagColor(float pick) {
  if (pick < 0.20) return vec3(0.80, 0.80, 0.78);
  if (pick < 0.38) return vec3(0.11, 0.11, 0.12);
  if (pick < 0.54) return vec3(0.60, 0.49, 0.35);
  if (pick < 0.68) return vec3(0.42, 0.44, 0.45);
  if (pick < 0.78) return vec3(0.26, 0.36, 0.42);
  if (pick < 0.86) return vec3(0.36, 0.41, 0.31);
  return vec3(0.34, 0.27, 0.21);
}
/** Pieces of trash of one size. The last number is how solid the piece is here, with zero for the gaps between them. */
vec4 pieces(vec2 at, vec2 size, float share) {
  vec2 p = at / size, cell = floor(p);
  float near = 9.0; vec2 piece = vec2(0.0), off = vec2(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 id = cell + vec2(x, y);
    vec2 to = id + 0.15 + 0.7 * vec2(hash(id), hash(id + 7.7)) - p;
    float lean = (hash(id + 2.3) - 0.5) * 1.6;
    to = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * to;
    float far = hash(id + 4.4) < 0.4 ? max(abs(to.x) * 0.8, abs(to.y) * 1.25) : length(to * vec2(0.85, 1.2));
    far *= 0.8 + 0.7 * hash(id + 6.1);
    if (hash(id + 5.2) < share && far < near) { near = far; piece = id; off = to; }
  }
  vec3 paint = bagColor(hash(piece + 3.1)) * (0.75 + 0.5 * hash(piece + 9.4)) * (1.0 - 0.55 * off.y) * (0.78 + 0.44 * noise(at * 1.7));
  return vec4(paint, smoothstep(0.52, 0.42, near));
}
/** Crushed trash: a dirty mass, full of small bits, with bigger bags and boxes and flattened plastic in it. */
vec3 trash(vec2 at, float deep) {
  vec2 q = at + vec2(noise(at * 0.05), noise(at * 0.05 + 9.0)) * vec2(16.0, 9.0);
  vec3 mass = mix(vec3(0.17, 0.145, 0.12), vec3(0.42, 0.37, 0.31), 0.6 * noise(q * 0.17) + 0.4 * noise(q * 0.8));
  vec4 bits = pieces(q, vec2(3.4, 1.9), 0.6);
  mass = mix(mass, bits.rgb, bits.a * 0.8);
  vec4 bags = pieces(q + 31.0, vec2(9.5, 5.2), 0.42);
  mass = mix(mass, bags.rgb, bags.a);
  mass = mix(mass, vec3(0.70, 0.71, 0.70), 0.45 * smoothstep(0.80, 0.90, noise(vec2(q.x * 0.05, q.y * 0.8))));
  mass *= 0.72 + 0.5 * noise(at * 0.06 + 3.0);
  vec3 rotten = mix(vec3(0.20, 0.14, 0.09), mass * vec3(0.82, 0.62, 0.44), 0.62);
  return mix(mass, rotten, u_rot * smoothstep(8.0, 105.0, deep + 40.0 * noise(at * 0.03)));
}
vec3 wall(vec2 at, float top) {
  float deep = top - at.y + (noise(vec2(at.x * 0.03, 1.0)) - 0.5) * 9.0;
  float up = at.y - u_floor;
  if (up < 7.0) return up < 2.4 ? CLAY * 0.7 : vec3(0.05);
  if (up < 13.0) return CLAY * (0.8 + 0.3 * noise(at * 0.4));
  float grain = 0.72 + 0.5 * noise(at * 0.55);
  if (deep < 9.0) return mix(vec3(0.33, 0.37, 0.20), SOIL, smoothstep(0.6, 2.6, top - at.y)) * grain;
  float layer = fract((deep - 9.0) / 27.0);
  float ragged = 0.13 + 0.05 * noise(vec2(at.x * 0.09, floor((deep - 9.0) / 27.0)));
  return layer < ragged ? SOIL * grain * 0.82 : trash(at, deep);
}
void main() {
  float ragged = (noise(v_at.xy * 0.11) - 0.5) * 9.0;
  float front = frontEdge(), side = sideEdge();
  float inside = min(v_at.y - front, min(side - abs(v_at.x), u_size.y - 1.0 - v_at.y)) + ragged;
  if (u_open <= 0.0 || inside < -5.0) discard;
  if (inside < 0.0) { color = vec4(SOIL * (0.6 + 0.4 * noise(v_at.xy * 0.5)), 1.0); return; }
  vec3 look = v_at - u_eye;
  float back = look.y > 0.0 ? (u_size.y - v_at.y) / look.y : 1e9;
  float ahead = look.y < 0.0 ? (front - v_at.y) / look.y : 1e9;
  float beside = look.x > 0.0 ? (side - v_at.x) / look.x : (-side - v_at.x) / look.x;
  float below = look.z < 0.0 ? (u_floor - v_at.z) / look.z : 1e9;
  float t = min(min(back, ahead), min(beside, below));
  vec3 hit = v_at + look * max(t, 0.0);
  vec3 paint;
  if (t == below) paint = CLAY * (0.34 + 0.16 * noise(hit.xy * 0.12)) * (0.6 + 0.4 * smoothstep(0.0, 70.0, u_size.y - hit.y));
  else {
    bool isSide = t == beside;
    float along = isSide ? hit.y + sign(hit.x) * 900.0 : hit.x;
    paint = wall(vec2(along, hit.z), groundAt(hit.xy)) * (isSide ? 0.56 : 1.0);
    paint *= isSide ? 0.75 + 0.25 * smoothstep(0.0, 60.0, u_size.y - hit.y) : 0.7 + 0.3 * smoothstep(0.0, 34.0, side - abs(hit.x));
    paint *= mix(0.72, 1.0, smoothstep(0.0, 60.0, hit.z - u_floor));
  }
  color = vec4(paint, 1.0);
}`

/** Pipes are upright strips, shaded so they look round. */
export const PIPE_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 a_step;
uniform mat4 u_matrix;
uniform float u_pipes[${MOST_PIPES}];
uniform float u_grown;
out vec2 v_across; out vec3 v_at;
${SHARED}
void main() {
  float x = u_pipes[gl_InstanceID] * u_size.x;
  float y = u_size.y - 6.0;
  float top = groundAt(vec2(x, y)) + 17.0;
  float bottom = mix(top, u_floor + 26.0, u_grown);
  v_at = vec3(x + a_step.x * 3.7, y, mix(bottom, top, a_step.y));
  v_across = vec2(a_step.x, top - v_at.z);
  gl_Position = u_matrix * vec4(v_at, 1.0);
}`
export const PIPE_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 v_across; in vec3 v_at;
out vec4 color;
uniform float u_grown;
${SHARED}
void main() {
  if (u_grown <= 0.0 || !isSeen(v_at)) discard;
  float round = sqrt(max(0.0, 1.0 - v_across.x * v_across.x));
  float hole = v_across.y > 58.0 && fract(v_across.y / 9.0) < 0.42 && abs(v_across.x) < 0.5 ? 0.35 : 1.0;
  float cap = v_across.y < 4.0 ? 0.55 : 1.0;
  color = vec4(vec3(0.94, 0.95, 0.96) * (0.38 + 0.62 * round) * hole * cap, 1.0);
}`

/** Gas is dots. Each one has its own fate: into the nearest pipe, or up through the dirt and out. */
export const GAS_VERTEX = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec4 a_seed;
uniform mat4 u_matrix;
uniform float u_pipes[${MOST_PIPES}];
uniform float u_time, u_scale, u_gas, u_grown, u_caught, u_leak;
uniform int u_count;
out float v_alpha; out float v_soft;
${SHARED}
float nearestPipe(float x) {
  float best = 1e9;
  for (int i = 0; i < u_count; i++) { float spot = u_pipes[i] * u_size.x; if (abs(spot - x) < abs(best - x)) best = spot; }
  return best;
}
void main() {
  float x = (a_seed.x * 2.0 - 1.0) * (u_size.x - 14.0);
  float y = u_size.y - 3.0;
  float top = groundAt(vec2(x, y));
  float start = mix(u_floor + 16.0, top - 14.0, a_seed.y);
  float age = fract(u_time / mix(5.0, 9.0, a_seed.w) + a_seed.z);
  bool isCaught = u_count > 0 && a_seed.w < u_caught && u_grown > a_seed.z * 0.9 + 0.1;
  vec3 spot; float size = 5.6; v_soft = 0.0;
  float shown = smoothstep(0.0, 0.08, age) * step(a_seed.y * 0.999, u_gas);
  if (isCaught) {
    float pipe = nearestPipe(x);
    float reach = smoothstep(0.0, 0.55, age), up = smoothstep(0.5, 1.0, age);
    float meet = min(start + 16.0, groundAt(vec2(pipe, y)) - 62.0);
    spot = vec3(mix(x, pipe, reach), y - 4.0, mix(mix(start, meet, reach), groundAt(vec2(pipe, y)) + 14.0, up * up));
    size = mix(5.6, 4.2, reach);
    shown *= (1.0 - smoothstep(0.93, 1.0, age)) * mix(1.0, 0.45, u_leak);
  } else {
    float under = smoothstep(0.0, 1.0, age / 0.62), over = max(0.0, (age - 0.62) / 0.38);
    float sway = sin(u_time * 1.3 + a_seed.z * 40.0) * 4.0;
    spot = vec3(x + sway * under + over * over * 26.0, y, mix(start, top + 2.0, under) + over * 105.0);
    size = mix(5.6 + 1.6 * u_leak, 34.0, over);
    v_soft = step(0.001, over);
    shown *= mix(1.0, 0.5 * (1.0 - over), v_soft);
  }
  gl_Position = u_matrix * vec4(spot, 1.0);
  gl_PointSize = clamp(size * u_scale / gl_Position.w, 3.0, 90.0);
  v_alpha = isSeen(spot) ? shown : 0.0;
  if (v_alpha < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`
export const GAS_FRAGMENT = `#version 300 es
precision mediump float;
in float v_alpha; in float v_soft;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float far = dot(p, p);
  if (far > 1.0) discard;
  vec3 gas = mix(vec3(1.0, 0.48, 0.10), vec3(1.0, 0.66, 0.36), clamp(-p.y * 0.5 + 0.35, 0.0, 1.0));
  if (v_soft > 0.5) { float a = v_alpha * (1.0 - far) * (1.0 - far); color = vec4(gas * a, a); return; }
  float rim = smoothstep(1.0, 0.62, far);
  color = vec4(mix(vec3(0.13, 0.05, 0.0), gas, rim) * v_alpha, v_alpha);
}`
