import { loadYear } from './api.js'
import { el } from './build.js'
import { metresFrom } from './gas-math.js'
import { NORMAL_PPM, extraPpm, plumeOver, timesNormal } from './plume-math.js'
import { compareBars, pill, tagFor } from './tag.js'
import { count, timesOf } from './words.js'
import { daysToward, unpackYear, usualWind } from './year-math.js'

const DARK = 0.5
const ACROSS = 128
const HALF_M = 5200
const POST = { kind: 'post', wide: 45 }
const TALLEST_M = 900
const MIDDAY = 11
const USUAL_MPH = 6
/** Close to the landfill the gas is so thick that everything else would look empty, so the colors top out at this distance. */
const FULL_COLOR_M = 700
const MOST_BUTTONS = 12

/** What the air at one school is like when the wind blows straight there from the landfill, at the usual speed. */
export function airAtSchool(landfill, school, hours) {
  const [east, north] = metresFrom(landfill, [school.lon, school.lat])
  const far = Math.hypot(east, north)
  const mph = usualWind(landfill, school, hours) ?? USUAL_MPH
  const air = { kg: landfill.seen.kg, mph, hour: MIDDAY }
  const extra = extraPpm(air, far)
  return { spot: [east, north], toward: [east / far, north / far], air, extra, times: timesNormal(extra), days: daysToward(landfill, school, hours).filter(Boolean).length, most: extraPpm(air, FULL_COLOR_M) }
}
const ppm = (value) => value.toFixed(1)

/** How much of the gas gets to a school, worked out with the same math used for smokestacks. */
export function amountView(ctx, { school, schools }, onBack) {
  const { landfill, world } = ctx
  let found = null
  function show(one, hours) {
    found = { school: one, ...airAtSchool(landfill, one, hours) }
    const { spot: [east, north], toward, air, extra, times, days, most } = found
    const total = NORMAL_PPM + extra
    world.paint.show({ origin: landfill, half: HALF_M, across: ACROSS, hasLines: true, amounts: plumeOver(air, toward, { across: ACROSS, half: HALF_M, most }) })
    const tag = tagFor(one.name, timesOf(times), { isStrong: true })
    world.shapes.show(landfill, [{ ...POST, east, north, size: TALLEST_M * Math.min(1, extra / total), tag: tag.element }])
    ctx.say(`About ${timesOf(times)} normal air`, `Methane at ${one.name} when the wind blows there at ${Math.round(air.mph)} mph. ${days ? `It blew that way on ${count(days, 'school day')} in 2025.` : ''} This is an estimate, and it could be off by double or half.`, 'wind', 'plume')
    const others = [one, ...schools.filter((other) => other !== one)].slice(0, MOST_BUTTONS)
    ctx.strip(
      el('div', { class: 'proof' }, compareBars([
        { label: 'Normal air', value: ppm(NORMAL_PPM), share: NORMAL_PPM / total },
        { label: 'Air at the school', value: ppm(total), share: 1, isGas: true },
      ]), el('p', {}, 'Parts of methane per million parts of air. This much is not dangerous to breathe. It shows how much landfill air gets to the school.')),
      others.length > 1 ? el('div', { class: 'schools' }, el('div', {}, others.slice(1).map((other) => pill(other.name, () => show(other, hours))))) : null,
      el('div', { class: 'choices' }, pill('Back', onBack, 'pill strong'), pill('Stand at the school', () => ctx.toSchool(one))))
  }
  return {
    /** The numbers on screen, once they are worked out. */
    found: () => found,
    async open() {
      ctx.setAmount(0)
      world.setNight(DARK)
      ctx.strip(pill('Back', onBack, 'pill strong'))
      ctx.say('Working out the air', '')
      world.neighborhood.clear()
      const [near, packed] = await Promise.all([ctx.near(), loadYear(landfill), world.camera.wide(landfill)])
      if (!ctx.isExtra('amount')) return
      world.neighborhood.show(landfill, { ...near, schools: [] }, ctx.toSchool)
      show(school, unpackYear(packed))
    },
    close() {
      world.shapes.clear()
      world.paint.hide()
    },
  }
}
