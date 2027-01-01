import { el } from './build.js'
import { LAST, NOW, costOf } from './later-math.js'
import { pill, playFor, tagFor } from './tag.js'
import { count, number } from './words.js'

const DARK = 0.45
const PLAY_MS = 6500
/** The camera leaves this many ball sizes of space, and never comes closer than this. */
const BALL_ROOM = 2.9
const CLOSEST_M = 500
/** The ball stands up from the ground, so a short piece of map, like on a phone, needs the camera farther back, and aimed at the ball. */
const SHORT = { height: 360, more: 1.9, lift: 0.85 }
export function roomFor(ballM, { height }) {
  const isShort = height < SHORT.height
  return { metres: Math.max(CLOSEST_M, ballM * BALL_ROOM * (isShort ? SHORT.more : 1)), tall: isShort ? ballM * SHORT.lift : 0 }
}
const FEET_PER_METRE = 3.281
const ROUND_FEET = 100
const [TON_STEP, FIX_LATER] = [1000, 10]
const rounded = (value, step) => Math.round(value / step) * step

/** Drag the year the leak gets fixed. The ball is all the gas that got out while everyone waited, to scale. */
export function laterView(ctx, onBack) {
  const { landfill, world, isStill } = ctx
  const extra = landfill.seen.kg - landfill.reported.kg
  const worst = costOf(extra, LAST)
  const tag = tagFor('of methane, to scale', '')
  const [tons, visits, year] = [el('b'), el('b'), el('output', { class: 'year' })]
  const shown = el('div', { class: 'numbers who' }, el('div', {}, el('span', {}, 'Tons of extra methane'), tons), el('div', {}, el('span', {}, 'Asthma emergencies'), visits))
  const slider = el('input', { type: 'range', min: NOW, max: LAST, step: 1, value: NOW, 'aria-label': 'The year the leak gets fixed' })
  let [playing, now] = [null, { year: NOW, ...costOf(extra, NOW) }]

  function show(at) {
    const cost = costOf(extra, at)
    now = { year: Math.round(at), ...cost }
    slider.value = String(Math.round(at))
    year.textContent = String(Math.round(at))
    tons.textContent = number(rounded(cost.tons, TON_STEP))
    visits.textContent = number(cost.visits)
    tag.set(`${number(rounded(2 * cost.ballM * FEET_PER_METRE, ROUND_FEET))} feet wide`)
    world.shapes.grow([cost.ballM])
    const years = Math.round(at) - NOW
    ctx.say(shown, years ? `If the leak stays the same and nobody fixes it for ${count(years, 'year')}. The asthma number is a UN estimate for the whole world.` : 'Fixed right away, none of this gets out.', 'visits')
  }
  function play() {
    playing?.stop()
    playing = playFor(PLAY_MS, (share) => show(NOW + share * (LAST - NOW)), isStill)
    return playing.done
  }
  const jump = (at) => {
    playing?.stop()
    show(at)
  }

  return {
    /** What the slider says right now. */
    now: () => now,
    first: NOW, last: LAST,
    jump,
    async open() {
      ctx.setAmount(0)
      world.setNight(DARK)
      slider.addEventListener('input', () => jump(Number(slider.value)))
      ctx.strip(
        el('div', { class: 'when' }, el('span', {}, 'Fixed in', year), slider, el('div', { class: 'ends', 'aria-hidden': 'true' }, el('span', {}, String(NOW)), el('span', {}, String(LAST)))),
        el('div', { class: 'choices' }, pill('Back', onBack, 'pill strong'), pill('Fix it now', () => jump(NOW)), pill('In 10 years', () => jump(NOW + FIX_LATER)), pill('Play', play)))
      world.shapes.show(landfill, [{ kind: 'ball', east: 0, north: 0, size: 0, tag: tag.element }])
      show(NOW)
      const { metres, tall } = roomFor(worst.ballM, world.camera.room())
      await world.camera.around(landfill, metres, { tall })
      if (ctx.isExtra('later')) await play()
    },
    close() {
      playing?.stop()
      world.shapes.clear()
    },
  }
}
