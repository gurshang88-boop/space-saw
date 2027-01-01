import { barChart, playThrough } from './bars.js'
import { el } from './build.js'
import { count, hourOf, milesBetween, number, weekdayOf, whenOf } from './words.js'
import { pill } from './tag.js'
import { chooseRide } from './ride-math.js'
import { headingName, nextToward, pathOf } from './wind-math.js'

const NIGHT = 0.55
const HOUR_MS = 420
const TICK_HOURS = 12
const MIDNIGHT = 'T00'
const HALF_TURN = 180
/** Past this many miles, saying when the wind turns toward a city would only worry people. */
const SMELL_MILES = 15
const HOURS_SHOWN = 48
const LABEL_HOURS = 4
/** "Now" sits under the first bar, so the next label needs this many hours of space. */
const AFTER_NOW = 5

/** The hour with the most people in the wind's path. */
export const worstHour = (paths) => paths.reduce((best, path, at) => ((path?.people ?? 0) > (paths[best]?.people ?? 0) ? at : best), 0)

/** A short label under every sixth hour: the time, or the day's name at midnight. */
export function tickOf(at, position) {
  if (position === 0) return 'Now'
  if (Number(at.slice(11, 13)) % TICK_HOURS || position < AFTER_NOW || position > HOURS_SHOWN - LABEL_HOURS) return ''
  return at.includes(MIDNIGHT) ? weekdayOf(at) : hourOf(at)
}

/** One hour, in words. */
export function windLines({ hour, path, first }) {
  const when = whenOf(hour.at, first)
  if (!path) return ['Almost no wind', `${when}. Too light to tell where the air is going.`]
  const who = [path.people && count(path.people, 'person', 'people'), path.schools.length && count(path.schools.length, 'school')].filter(Boolean).join(' and ')
  return [who ? `Wind is blowing toward ${who}` : 'Wind is blowing away from homes', `${when}. Heading ${headingName(hour.from)} at ${Math.round(hour.mph)} mph.`]
}

/** Which homes and schools the landfill's air is heading toward, now and for two days. */
export function windTab(ctx) {
  const { landfill, world, town } = ctx
  let play = null

  function setUp(near, { hours, isOld }) {
    const paths = hours.map((hour) => pathOf(landfill, near, hour))
    const most = Math.max(1, ...paths.map((p) => p?.people ?? 0))
    const toTown = town && milesBetween(town, landfill) <= SMELL_MILES ? nextToward(landfill, town, hours) : -1
    const extra = [`${number(near.people)} people live within 3 miles.`, toTown >= 0 && `Next toward ${town.name}: ${whenOf(hours[toTown].at, hours[0].at).toLowerCase().replace(/ (am|pm)/, (m) => m.toUpperCase())}.`, isOld && 'This is the last saved forecast, because the internet is out.'].filter(Boolean).join(' ')
    function show(at) {
      const [big, small] = windLines({ hour: hours[at], path: paths[at], first: hours[0].at })
      ctx.say(big, [small, extra].filter(Boolean).join(' '), 'wind', 'census')
      world.blow(landfill, hours[at], paths[at])
    }
    const chart = barChart({
      items: hours.map((hour, at) => ({ share: (paths[at]?.people ?? 0) / most, turn: at % 2 ? null : (hour.from + HALF_TURN) % 360, tick: tickOf(hour.at, at), says: `${whenOf(hour.at, hours[0].at)}, ${number(paths[at]?.people ?? 0)} people in the path` })),
      start: 0, name: 'Pick an hour',
      onPick(at) {
        play.stop()
        show(at)
      },
    })
    play = playThrough(chart, { label: 'Play 2 days', ms: HOUR_MS, show })
    const worst = pill('Worst hour', () => {
      play.stop()
      chart.set(worstHour(paths))
      show(chart.at())
    })
    // Some landfills have nobody downwind for two days, and some have no school close by. Their buttons are left out.
    const ride = chooseRide({ landfill, near, hours }) && pill('Ride the wind', () => ctx.rideWind({ near, hours, from: chart.at() }), 'pill strong')
    const school = near.schools.length ? pill('School view', () => ctx.toSchool(near.schools[0])) : null
    const amount = near.schools.length ? pill('Gas at a school', () => ctx.gasAt(near.schools[0])) : null
    ctx.strip(chart.element, el('div', { class: 'side' }, ride, pill('A year of wind', ctx.playYear), amount, school, worst, play.button))
    show(0)
  }

  return {
    id: 'wind', name: 'Who it reaches',
    async open() {
      ctx.showGas(NIGHT)
      ctx.say('Loading the wind', '')
      ctx.strip()
      world.camera.wide(landfill)
      const [near, wind] = await Promise.all([ctx.near(), ctx.wind()])
      if (!ctx.isOpen()) return
      world.neighborhood.show(landfill, near, ctx.toSchool)
      setUp(near, wind)
    },
    close() {
      play?.stop()
      world.blow(landfill, null)
    },
    play: () => play?.play(),
  }
}
