import { loadLeaks } from './api.js'
import { el } from './build.js'
import { metresFrom } from './gas-math.js'
import { compareBars, pill, playFor, tagFor } from './tag.js'
import { count, dayOf } from './words.js'

const DARK = 0.42
const DAY_MS = 170
const LONGEST_MS = 5200
const TALLEST_M = 260
const SHORTEST_M = 16
const POST_M = 8
const POLE = { wide: 2.5, size: 330 }
const RING_MS = 700
/** Low and close, so the posts look as tall as they are. */
const CLOSE = { metres: 620, pitch: 66 }
const FLAT = 0

/** Every place the gas started, as a post. Taller means more gas. The ones outside the circle are gray. */
export function postsFor(landfill, spot) {
  const most = Math.max(...spot.starts.flatMap(({ spots }) => spots.map(([, , kg]) => kg)), 1)
  const middle = metresFrom(landfill, [spot.lon, spot.lat])
  return spot.starts.flatMap(({ spots }, day) => spots.map(([lon, lat, kg]) => {
    const [east, north] = metresFrom(landfill, [lon, lat])
    const isIn = Math.hypot(east - middle[0], north - middle[1]) <= spot.metres
    return { day, tall: Math.max(SHORTEST_M, (kg / most) * TALLEST_M), about: { kind: 'post', east, north, wide: POST_M, size: FLAT, color: isIn ? 'orange' : 'gray' } }
  }))
}
export const mapLink = ({ lat, lon }) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lon.toFixed(5)}`
const percent = (part, all) => `${Math.round((100 * part) / all)}%`

/** Goes through every measured day, and shows the one place the gas keeps starting from. */
export function leakView(ctx, spot, onBack) {
  const { landfill, world, isStill } = ctx
  const posts = postsFor(landfill, spot)
  const [east, north] = metresFrom(landfill, [spot.lon, spot.lat])
  const tag = tagFor('Check here first', '', { isStrong: true })
  let [playing, isFound] = [null, false]

  async function finish() {
    isFound = true
    world.shapes.grow([...posts.map(({ tall }) => tall), POLE.size])
    ctx.say('Check here first', `On ${spot.days} of ${count(spot.of, 'day')}, the gas started inside this circle. It marks an area, not the exact crack.`, 'gasMap')
    const { test } = await loadLeaks()
    if (playing === null) return
    const link = el('a', { class: 'pill', href: mapLink(spot), target: '_blank', rel: 'noreferrer' }, 'Open in Maps')
    ctx.strip(
      el('div', { class: 'proof' }, el('p', {}, `We tested it. Using only older days, did the next day's gas start in the circle?`), compareBars([
        { label: 'Our circle', value: percent(test.hits, test.days), share: test.hits / test.days, isGas: true },
        { label: "The EPA's map spot", value: percent(test.epaHits, test.days), share: test.epaHits / test.days },
      ])),
      el('div', { class: 'choices' }, pill('Back', onBack, 'pill strong'), link, pill('Ask for an inspection', ctx.askForInspection)))
    playing = playFor(RING_MS, (share) => world.paint.set({ ring: [east, north, spot.metres * (2 - share), share] }), isStill)
  }

  return {
    /** The spot, once the pin has dropped. */
    found: () => (isFound ? spot : null),
    async open() {
      ctx.setAmount(0)
      world.setNight(DARK)
      ctx.strip(pill('Back', onBack, 'pill strong'))
      ctx.say('Where does it start?', 'Going through every day it was measured.')
      world.camera.around(spot, CLOSE.metres, CLOSE)
      world.paint.show({ origin: landfill, half: 1400, across: 2, amounts: [0, 0, 0, 0] })
      world.shapes.show(landfill, [...posts.map(({ about }) => about), { kind: 'post', east, north, ...POLE, size: FLAT, color: 'white', tag: tag.element }])
      let shown = -1
      playing = playFor(Math.min(LONGEST_MS, spot.starts.length * DAY_MS), (share) => {
        const day = Math.min(spot.starts.length - 1, Math.floor(share * spot.starts.length))
        if (day === shown) return
        shown = day
        world.shapes.grow([...posts.map((post) => (post.day <= day ? post.tall : FLAT)), FLAT])
        ctx.say(dayOf(spot.starts[day].date), `Day ${day + 1} of ${spot.starts.length}. Each post is a place the gas started. Taller means more gas.`)
      }, isStill)
      if (await playing.done) await finish()
    },
    close() {
      playing?.stop()
      playing = null
      world.shapes.clear()
      world.paint.hide()
    },
  }
}
