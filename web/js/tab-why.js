import { el } from './build.js'
import { about, carsFor, number, visitsFor } from './words.js'

const NIGHT = 0.55

/** Who is close by, in one sentence. A landfill with no CDC number just leaves asthma out. */
export function closeBy(near, health) {
  if (!near.people) return 'Nobody lives within 3 miles of this one, but its gas still spreads.'
  const kids = health?.kids ? `about ${number(about(health.kids))} of them kids` : ''
  const asthma = health?.asthma ? `About ${number(about(health.asthma))} adults here have asthma.` : ''
  return [`${number(near.people)} people live within 3 miles${kids && `, ${kids}`}.`, asthma].filter(Boolean).join(' ')
}

/** The three things methane does, each with a number for this landfill. */
export function harms(landfill) {
  const { kg } = landfill.seen
  const visits = visitsFor(kg)
  return [
    { title: 'It heats the planet', figure: '80×', more: `the heat of carbon dioxide over 20 years. This leak is like ${number(carsFor(kg))} cars.` },
    { title: 'It helps make smog', figure: number(Math.max(1, visits)), more: `asthma emergenc${visits > 1 ? 'ies' : 'y'} a year in the world from a leak this size. Kids are at the most risk.` },
    { title: 'Smelly gases come too', figure: '4×', more: 'the odds of a cough or sore throat on smelly days, in one small study. A link, not proof.' },
  ]
}

const card = ({ title, figure, more }) => el('div', {}, el('span', {}, title), el('b', {}, figure), el('p', {}, more))

/** What methane is, what it does, and who lives close to this landfill. */
export function whyTab(ctx) {
  const { landfill, world } = ctx
  return {
    id: 'why', name: 'Why it matters',
    async open() {
      ctx.showGas(NIGHT)
      world.camera.wide(landfill)
      const [near, health] = await Promise.all([ctx.near(), ctx.health()])
      if (!ctx.isOpen()) return
      world.neighborhood.show(landfill, near, ctx.toSchool)
      ctx.say('Rotting trash makes methane', `You cannot see it or smell it. ${closeBy(near, health)}`, 'heat', 'kids', 'visits', 'diary')
      ctx.strip(el('div', { class: 'harms' }, harms(landfill).map(card)))
    },
    close: () => null,
  }
}
