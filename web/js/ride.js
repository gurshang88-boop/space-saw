import { el } from './build.js'
import { chooseRide, ease, lineTo, rideMs } from './ride-math.js'
import { minutesLabel } from './school-view.js'
import { headingName } from './wind-math.js'
import { whenOf } from './words.js'

const NIGHT = 0.35
/** The camera flies this far behind the puff and this high, and looks a little past it. In metres. */
const CHASE = { behind: 640, up: 290, ahead: 130 }
const PUFF_UP = 55
/** How quickly the camera follows hills up and down, so it never jumps. */
const SMOOTH = 0.06
const PAUSE_MS = 900
/** Only a little of the measured gas stays at the start, or a big cloud would hide the puff. */
const GAS_LEFT = 0.1

/** Two numbers that move while the puff flies. */
function clock() {
  const [minutes, miles] = [el('b', {}, '0'), el('b')]
  const element = el('div', { class: 'numbers who' }, el('div', {}, el('span', {}, 'Minutes'), minutes), el('div', {}, el('span', {}, 'Miles to go'), miles))
  return {
    element,
    show(ride, share) {
      minutes.textContent = String(Math.round(ride.minutes * share))
      miles.textContent = (ride.miles * (1 - share)).toFixed(1)
    },
  }
}

/** Follows one puff of air from the landfill to a real place, at the speed in the forecast. */
export function rideView(ctx, { near, hours, from }, { onBack, isOpen, onSchool }) {
  const { landfill, world, isStill } = ctx
  const ride = chooseRide({ landfill, near, hours, from })
  const line = lineTo(landfill, ride.place)
  const when = whenOf(ride.hour.at, hours[0].at)
  const timer = clock()
  let [height, isThere] = [null, false]

  /** Puts the puff somewhere along the line, and the camera behind it. */
  function place(share, hold) {
    const far = line.metres * share
    const [spot, eye] = [line.at(far), line.at(far - CHASE.behind)]
    const ground = Math.max(world.groundAt(spot), world.groundAt(eye))
    height = height === null ? ground : height + (ground - height) * SMOOTH
    world.puff.moveTo(line.toward.map((step) => step * far), world.groundAt(spot) + PUFF_UP)
    hold?.look({ eye, up: height + CHASE.up, target: line.at(far + CHASE.ahead), targetUp: world.groundAt(spot) + PUFF_UP / 2 })
  }
  function arrive() {
    isThere = true
    timer.show(ride, 1)
    if (ride.isSchool) return onSchool(ride.place, { ...ride, when })
    ctx.say(`The air reaches ${ride.place.name} in ${minutesLabel(ride.minutes)}`, `${when}, at ${Math.round(ride.hour.mph)} mph. This is where the air goes, not how much gas is in it.`, 'wind', 'census')
    return undefined
  }
  function fly(hold) {
    const [start, length] = [performance.now(), rideMs(ride.miles)]
    return new Promise((done) => {
      function step(now) {
        if (!isOpen()) return done(false)
        const share = Math.min(1, Math.max(0, now - start) / length)
        place(ease(share), hold)
        timer.show(ride, ease(share))
        if (share < 1) return requestAnimationFrame(step)
        return setTimeout(() => done(isOpen()), PAUSE_MS)
      }
      requestAnimationFrame(step)
    })
  }

  return {
    ride,
    hasArrived: () => isThere,
    async open() {
      ctx.showGas(NIGHT)
      if (!isStill) ctx.setAmount(landfill.seen.kg * GAS_LEFT)
      const back = el('button', { type: 'button', class: 'pill strong' }, 'Back')
      back.addEventListener('click', onBack)
      timer.show(ride, 0)
      ctx.say(timer.element, `Riding the wind to ${ride.place.name}. ${when}, heading ${headingName(ride.hour.from)} at ${Math.round(ride.hour.mph)} mph.`, 'wind')
      ctx.strip(el('div', { class: 'choices' }, back))
      world.neighborhood.show(landfill, near, ctx.toSchool)
      world.blow(landfill, ride.hour, ride.path)
      world.route([landfill, ride.place])
      if (isStill) return arrive()
      const [spot, eye] = [line.at(0), line.at(-CHASE.behind)]
      height = Math.max(world.groundAt(spot), world.groundAt(eye))
      const hold = await world.camera.lend({ eye, up: height + CHASE.up, target: line.at(CHASE.ahead), targetUp: world.groundAt(spot) + PUFF_UP / 2 })
      if (!isOpen()) return undefined
      world.puff.start(landfill, line.toward)
      return (await fly(hold)) ? arrive() : undefined
    },
    close() {
      world.puff.stop()
      world.route([])
      world.blow(landfill, null)
    },
  }
}
