/** How much gas gets how far downwind. This is the standard way air pollution is estimated, called a Gaussian plume. No drawing here, so it can be tested. */

/** How fast gas spreads sideways and up in open country, for six kinds of air, from stirred up (A) to very still (F). Briggs, 1973. */
const SPREADS = {
  A: { side: [0.22, 1e-4, -0.5], up: [0.2, 0, 1] },
  B: { side: [0.16, 1e-4, -0.5], up: [0.12, 0, 1] },
  C: { side: [0.11, 1e-4, -0.5], up: [0.08, 2e-4, -0.5] },
  D: { side: [0.08, 1e-4, -0.5], up: [0.06, 1.5e-3, -0.5] },
  E: { side: [0.06, 1e-4, -0.5], up: [0.03, 3e-4, -1] },
  F: { side: [0.04, 1e-4, -0.5], up: [0.016, 3e-4, -1] },
}
const DAY = { from: 8, to: 18 }
/** Less extra gas than this is not worth painting. */
const LEAST = 0.05
const EDGE = 0.08
const [HOUR_S, MG] = [3600, 1e6]
/** One part per million of methane weighs this many milligrams in a cubic metre of air. */
const MG_PER_PPM = 0.656
/** The methane in clean air everywhere on Earth, in parts per million. NOAA, 2024. */
export const NORMAL_PPM = 1.93
const METRES_PER_SECOND = 0.44704
const SLOWEST = 1
/** The gas starts from an area and not from one point, so the cloud already has some size when it leaves. */
const START = { side: 60, up: 6 }
/** By day, air mixes up to about this height and not much past it. */
const LID = 1200

/** What the air is like, from the wind and the time of day. Sunny and calm air is stirred up, windy air is in between, and calm nights are still. */
export function airAt({ mph, hour }) {
  const speed = mph * METRES_PER_SECOND
  if (hour >= DAY.from && hour < DAY.to) return ['A', 'B', 'B', 'C', 'C'][Math.floor(speed)] ?? 'D'
  if (speed < 2) return 'F'
  return speed < 3.5 ? 'E' : 'D'
}
const grow = ([share, bend, power], along) => share * along * (1 + bend * along) ** power

/** Extra methane at breathing height, in parts per million. "along" is metres downwind, and "across" is metres to the side. */
export function extraPpm({ kg, mph, hour }, along, across = 0) {
  if (along <= 0) return 0
  const { side, up } = SPREADS[airAt({ mph, hour })]
  const [wide, tall] = [Math.hypot(grow(side, along), START.side), Math.min(LID, Math.hypot(grow(up, along), START.up))]
  const speed = Math.max(SLOWEST, mph * METRES_PER_SECOND)
  const grams = (kg * MG) / HOUR_S / (Math.PI * speed * wide * tall)
  return (grams * Math.exp(-(across ** 2) / (2 * wide ** 2))) / MG_PER_PPM
}
/** How many times the methane in normal air that is. */
export const timesNormal = (extra) => (NORMAL_PPM + extra) / NORMAL_PPM

/** The same amounts over a square of ground, from south to north, as a share of "most". Doubling the gas is one step up, so far away places still show. */
export function plumeOver(air, [towardEast, towardNorth], { across, half, most }) {
  const least = Math.log2(1 + LEAST / most)
  return Float32Array.from({ length: across ** 2 }, (_, at) => {
    const [east, north] = [at % across, Math.floor(at / across)].map((n) => ((n + 0.5) / across - 0.5) * 2 * half)
    const extra = extraPpm(air, east * towardEast + north * towardNorth, north * towardEast - east * towardNorth)
    const edge = Math.min(1, (half - Math.max(Math.abs(east), Math.abs(north))) / (half * EDGE))
    return extra < LEAST ? 0 : edge * Math.min(1, Math.max(0, (Math.log2(1 + extra) - least) / Math.log2(1 + most)))
  })
}
