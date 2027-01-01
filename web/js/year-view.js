import { loadYear } from './api.js'
import { el } from './build.js'
import { metresFrom } from './gas-math.js'
import { pill, playFor, tagFor } from './tag.js'
import { count } from './words.js'
import { DAYS, addWays, busiest, daysToward, monthOfDay, paintOf, schoolDays, spotsAround, unpackYear, waysByDay } from './year-math.js'

const DARK = 0.5
const YEAR_MS = 10_000
const ACROSS = 128
const HALF_M = 5200
/** A post this tall would mean every single school day. */
const TALLEST_M = 2600
const POST_M = 55
const NAMED = 6
const CAUTION = 'This is where the air went, not how much gas was in it.'

/** The schools with the most days first, each with a running count for every day of the year. */
export function schoolCounts(landfill, schools, hours) {
  return schools.map((school) => {
    const hit = daysToward(landfill, school, hours)
    let sum = 0
    return { school, byDay: hit.map((isHit) => (sum += Number(isHit))), total: hit.filter(Boolean).length }
  }).sort((a, b) => b.total - a.total)
}

/** A whole year of wind in ten seconds. The ground fills in where the landfill's air went most. */
export function yearView(ctx, onBack) {
  const { landfill, world, isStill } = ctx
  let [playing, found, month] = [null, null, '']

  function finish(counts, play) {
    const [first] = counts
    found = { first, days: schoolDays() }
    const all = schoolDays()
    if (first?.total) ctx.say(`${count(first.total, 'school day')} at ${first.school.name}`, `On ${first.total} of ${all} school days in 2025, the wind blew from the landfill to this school. ${CAUTION}`, 'wind')
    else ctx.say('A year of wind', `Brighter orange means the air went that way more often in 2025. ${counts.length ? 'It never reached a school close by in school hours.' : 'There is no school within 3 miles.'} ${CAUTION}`, 'wind')
    ctx.strip(
      el('div', { class: 'schools' }, el('div', {}, counts.map(({ school, total }) => {
        const button = pill(school.name, () => ctx.gasAt(school))
        button.append(el('small', {}, count(total, 'day')))
        return button
      }))),
      el('div', { class: 'choices' }, pill('Back', onBack, 'pill strong'), pill('Play again', play)))
  }

  return {
    /** The month on screen, and at the end what came out of it. */
    month: () => month,
    found: () => found,
    async open() {
      ctx.setAmount(0)
      world.setNight(DARK)
      ctx.strip(pill('Back', onBack, 'pill strong'))
      ctx.say('Loading a year of wind', '')
      world.neighborhood.clear()
      const [near, packed] = await Promise.all([ctx.near(), loadYear(landfill), world.camera.wide(landfill)])
      if (!ctx.isExtra('year')) return
      world.neighborhood.show(landfill, { ...near, schools: [] }, ctx.toSchool)
      const hours = unpackYear(packed)
      const [days, spots, counts] = [waysByDay(hours), spotsAround(ACROSS, HALF_M), schoolCounts(landfill, near.schools, hours)]
      const most = busiest(days.reduce(addWays))
      const tags = counts.map(({ school }, at) => (at < NAMED ? tagFor(school.name, '0', { onClick: () => ctx.gasAt(school) }) : null))
      async function play() {
        playing?.stop()
        let [ways, day] = [new Float32Array(days[0].length), 0]
        world.paint.show({ origin: landfill, half: HALF_M, across: ACROSS, amounts: paintOf(ways, spots, most) })
        world.shapes.show(landfill, counts.map(({ school }, at) => {
          const [east, north] = metresFrom(landfill, [school.lon, school.lat])
          return { kind: 'post', east, north, wide: POST_M, size: 0, color: 'white', tag: tags[at]?.element }
        }))
        playing = playFor(YEAR_MS, (share) => {
          const until = Math.round(share * DAYS)
          if (until === day) return
          for (; day < until; day += 1) ways = addWays(ways, days[day])
          world.paint.fill(paintOf(ways, spots, most))
          const now = Math.max(0, day - 1)
          world.shapes.grow(counts.map(({ byDay }) => (byDay[now] / schoolDays()) * TALLEST_M))
          counts.forEach(({ byDay }, at) => tags[at]?.set(String(byDay[now])))
          month = monthOfDay(now)
          ctx.say(month, 'Every hour of wind in 2025. The number is school days with the wind blowing from the landfill to the school.')
        }, isStill)
        if (await playing.done) finish(counts, play)
      }
      await play()
    },
    close() {
      playing?.stop()
      playing = null
      world.shapes.clear()
      world.paint.hide()
    },
  }
}
