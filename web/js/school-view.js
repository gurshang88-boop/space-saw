import { el } from './build.js'
import { count } from './words.js'

const NIGHT = 0.75
const MOST_BUTTONS = 12
const DRAWN = 'You cannot see methane, so orange shows where it was measured. How high it rises is our drawing.'

/** How long the air takes, the way people say it. */
export const minutesLabel = (minutes) => (minutes < 1 ? 'less than a minute' : count(Math.round(minutes), 'minute'))

/** Standing at one school, looking at the landfill. "ride" is there when someone just followed the wind to it. */
export function schoolView(ctx, { school, schools, ride = null }, onBack) {
  function pill(other) {
    const button = el('button', { type: 'button', class: 'pill', 'aria-pressed': String(other === school) }, other.name, el('small', {}, `${other.miles} mi`))
    button.addEventListener('click', () => ctx.toSchool(other))
    return button
  }
  const firstThis = [school, ...schools.filter((other) => other.name !== school.name || other.lat !== school.lat)]
  const back = el('button', { type: 'button', class: 'pill strong' }, 'Back')
  back.addEventListener('click', onBack)
  const gas = el('button', { type: 'button', class: 'pill' }, 'How much gas gets here')
  gas.addEventListener('click', () => ctx.gasAt(school))
  const look = () => ctx.world.camera.toSchool(school, ctx.landfill)
  return {
    look,
    open() {
      ctx.showGas(NIGHT)
      if (ride) ctx.say(`The air reaches ${school.name} in ${minutesLabel(ride.minutes)}`, `${ride.when}, at ${Math.round(ride.hour.mph)} mph. This is where the air goes, not how much gas is in it.`, 'wind', 'kids')
      else ctx.say(school.name, `${school.miles} miles from the landfill. ${DRAWN}`, 'gasMap', 'kids')
      ctx.strip(el('div', { class: 'schools' }, el('span', {}, 'View from a school'), el('div', {}, back, gas, firstThis.slice(0, MOST_BUTTONS).map(pill))))
      return look()
    },
    close: () => null,
  }
}
