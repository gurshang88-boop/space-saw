import { loadLeaks, loadTrash, loadTrashTest } from './api.js'
import { el } from './build.js'
import { metresFrom } from './gas-math.js'
import { compareBars, pill, playFor, tagFor } from './tag.js'
import { ACROSS, SQUARE_M, trashIn, unpackSure } from './trash-math.js'
import { monthOf, number } from './words.js'

const SCAN_MS = 4200
const POLE = { wide: 2, size: 150 }
const METRES_PER_DEGREE = 111_195
const ACRE_M2 = 4046.9
const FEET_PER_METRE = 3.281
const HALF_M = (ACROSS * SQUARE_M) / 2
const ROUND_FEET = 50
/** Looks straight down to scan, then swoops low to show what it found. */
const TOP = { metres: 560, pitch: 0, bearing: 0, duration: 2200 }
const LOW = { metres: 330, pitch: 58, bearing: 24, duration: 3000 }

/** The photo is not always centered on the landfill's own spot on the map, so everything is measured from the middle of the photo. */
export const middleOf = ({ west, east, south, north }) => ({ lon: (west + east) / 2, lat: (south + north) / 2 })
/** The place some metres east and north of another. */
const placeFrom = ({ lon, lat }, [east, north]) => ({ lon: lon + east / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180)), lat: lat + north / METRES_PER_DEGREE })

/** The photo starts at the top. The map wants the bottom row first. */
const flipped = (at) => (ACROSS - 1 - Math.floor(at / ACROSS)) * ACROSS + (at % ACROSS)
export function acresLine(metres) {
  const acres = metres / ACRE_M2
  return acres < 1 ? 'Less than an acre' : `About ${number(acres)} ${Math.round(acres) === 1 ? 'acre' : 'acres'}`
}
/** How far the open trash is from where the gas keeps starting, when both are known. */
export function gapLine(middle, found, spot) {
  if (!spot || !found) return ''
  const [east, north] = metresFrom(middle, [spot.lon, spot.lat])
  const feet = Math.round((Math.hypot(east - found.spot[0], north - found.spot[1]) * FEET_PER_METRE) / ROUND_FEET) * ROUND_FEET
  return feet <= ROUND_FEET ? 'The gas keeps starting right here too.' : `The gas keeps starting about ${number(feet)} feet from here.`
}

/** The AI looks over the newest photo, square by square, and outlines the trash nobody has covered yet. */
export function trashView(ctx, onBack) {
  const { landfill, world, isStill } = ctx
  let [playing, isDone] = [null, false]

  async function finish({ found, date, middle }) {
    const [test, { spots }] = await Promise.all([loadTrashTest(), loadLeaks()])
    if (playing === null) return
    isDone = true
    const taken = `The photo is from ${monthOf(date)}.`
    if (found) {
      world.shapes.grow([POLE.size])
      world.camera.around(placeFrom(middle, found.spot), LOW.metres, LOW)
      ctx.say('The AI found open trash', `${acresLine(found.metres)} not covered yet. ${gapLine(middle, found, spots[landfill.id])} ${taken}`.replace(/ {2,}/g, ' '))
    } else ctx.say('The AI cannot tell here', `Nothing in this photo looks enough like open trash. ${taken}`)
    ctx.strip(
      el('div', { class: 'proof' }, el('p', {}, `We tested it on ${test.landfills} landfills it had never seen. Its best guess was open trash on ${test.hits}. It can be wrong.`), compareBars([
        { label: 'Our AI', value: `${Math.round((100 * test.hits) / test.landfills)}%`, share: test.hits / test.landfills, isGas: false },
        { label: 'A random guess', value: `${Math.round(100 * test.luck)}%`, share: test.luck },
      ])),
      el('div', { class: 'choices' }, pill('Back', onBack, 'pill strong'), pill('Look again', scan)))
  }
  let look = null
  async function scan() {
    playing?.stop()
    ctx.say('The AI is looking for open trash', 'It checks 3,600 small squares of an aerial photo. Brighter means more sure.')
    world.shapes.grow([0])
    world.paint.set({ sweep: 0 })
    if (!(await world.camera.around(look.middle, TOP.metres, TOP)) || !ctx.isExtra('trash')) return
    playing = playFor(SCAN_MS, (share) => world.paint.set({ sweep: share }), isStill)
    if (await playing.done) await finish(look)
  }

  return {
    /** What the AI saw, once it is done looking. */
    found: () => (isDone ? look : null),
    async open() {
      ctx.setAmount(0)
      world.setNight(0)
      ctx.strip(pill('Back', onBack, 'pill strong'))
      ctx.say('Loading the photo', '')
      const { sure: packed, date, box } = await loadTrash(landfill)
      if (!ctx.isExtra('trash')) return
      const sure = unpackSure(packed)
      const found = trashIn(sure)
      const middle = middleOf(box)
      look = { found, date, middle }
      const tag = tagFor('Open trash', '', { isStrong: true })
      world.paint.show({ origin: middle, half: HALF_M, across: ACROSS, isSquares: true, amounts: Float32Array.from(sure, (_, at) => sure[flipped(at)]), picked: new Set((found?.cells ?? []).map(flipped)) })
      world.shapes.show(middle, found ? [{ kind: 'post', east: found.spot[0], north: found.spot[1], ...POLE, size: 0, color: 'white', tag: tag.element }] : [])
      await scan()
    },
    close() {
      playing?.stop()
      playing = null
      world.shapes.clear()
      world.paint.hide()
    },
  }
}
