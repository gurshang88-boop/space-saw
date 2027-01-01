import { GROUND_AT } from './ground.js'
import { SPREAD, START_WIDTH } from './wind-math.js'

/** Streaks slide with the wind over the hills. The ones that pass over the landfill turn orange. */
export const STREAK_VERTEX = `#version 300 es
precision highp float;
in vec2 a_shape;
in vec4 a_seed;
uniform mat4 u_matrix;
uniform vec2 u_toward, u_screen;
uniform float u_time, u_speed, u_tail, u_width;
out float v_alpha; out float v_hot; out float v_side;
${GROUND_AT}
void main() {
  vec2 side = vec2(-u_toward.y, u_toward.x);
  float across = a_seed.y * u_reach;
  float lane = sqrt(max(0.0, 1.0 - a_seed.y * a_seed.y)) * u_reach;
  float run = fract(a_seed.x + u_time * u_speed * mix(0.75, 1.25, a_seed.z) / max(lane, 400.0));
  float along = (run * 2.0 - 1.0) * lane - a_shape.x * u_tail;
  across += sin(along * 0.0012 + a_seed.w * 6.28) * 80.0;
  vec2 spot = u_toward * along + side * across;
  float tall = groundAt(spot) + mix(18.0, 110.0, a_seed.w);
  vec4 here = u_matrix * vec4(spot, tall, 1.0);
  vec4 ahead = u_matrix * vec4(spot + u_toward * 40.0, tall, 1.0);
  vec2 way = normalize((ahead.xy / ahead.w - here.xy / here.w) * u_screen + 1e-6);
  here.xy += vec2(-way.y, way.x) * a_shape.y * u_width * (1.0 - 0.7 * a_shape.x) / u_screen * here.w;
  gl_Position = here;
  float edge = 1.0 - smoothstep(0.82, 1.0, length(spot) / u_reach);
  float ends = smoothstep(0.0, 0.08, run) * smoothstep(1.0, 0.9, run);
  float reachIn = along * ${SPREAD.toFixed(5)} + ${START_WIDTH.toFixed(1)};
  v_hot = step(0.0, along) * (1.0 - smoothstep(0.8, 1.02, abs(across) / reachIn));
  v_alpha = edge * ends * (1.0 - a_shape.x) * mix(0.42, 1.0, v_hot * (1.0 - 0.45 * along / u_reach));
  v_side = a_shape.y;
}`

export const STREAK_FRAGMENT = `#version 300 es
precision mediump float;
in float v_alpha; in float v_hot; in float v_side;
uniform float u_fade;
out vec4 color;
void main() {
  vec3 tint = mix(vec3(1.0), vec3(1.0, 0.48, 0.10), v_hot);
  float a = v_alpha * u_fade * (1.0 - v_side * v_side);
  color = vec4(tint * a, a);
}`

/** One light for every few people, placed where the census counted them. */
export const LIGHT_VERTEX = `#version 300 es
precision highp float;
in vec3 a_spot;
in float a_phase;
uniform mat4 u_matrix;
uniform vec2 u_toward;
uniform float u_slice, u_size, u_time, u_fade;
out vec3 v_tint; out float v_alpha;
void main() {
  gl_Position = u_matrix * vec4(a_spot, 1.0);
  float along = dot(a_spot.xy, u_toward);
  float across = abs(dot(a_spot.xy, vec2(-u_toward.y, u_toward.x)));
  float hit = u_slice * step(0.0, along) * step(across, along * ${SPREAD.toFixed(5)} + ${START_WIDTH.toFixed(1)});
  float appear = smoothstep(a_phase * 0.8, a_phase * 0.8 + 0.2, u_fade);
  gl_PointSize = u_size * mix(0.62, 0.8, hit);
  v_tint = mix(vec3(1.0), vec3(1.0, 0.48, 0.10), hit);
  v_alpha = appear * mix(mix(0.85, 0.5, u_slice), 1.0, hit);
}`

export const LIGHT_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_tint; in float v_alpha;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float inside = smoothstep(0.62, 0.45, d);
  float a = smoothstep(1.0, 0.8, d) * v_alpha;
  color = vec4(v_tint * inside * a, a);
}`
