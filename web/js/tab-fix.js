import { el } from './build.js'
import { holdBar } from './meter.js'
import { pill } from './tag.js'
import { carsFor, number, visitsFor } from './words.js'

const DIM = 0.3
const HOW = 'More gas wells, better covers and sealed cracks fix leaks. The asthma number is a UN estimate for the whole world, not just people nearby.'

/** What fixing this much gas is worth, as two numbers that count up together. */
function worth() {
  const [cars, visits] = [el('b'), el('b')]
  const element = el('div', { class: 'numbers who' }, el('div', {}, el('span', {}, 'Cars off the road'), cars), el('div', {}, el('span', {}, 'Fewer asthma emergencies a year'), visits))
  return {
    element,
    show(kg) {
      cars.textContent = number(carsFor(kg))
      visits.textContent = number(visitsFor(kg))
    },
  }
}

/** Hold again, and the leak shrinks to what was reported. */
export function fixTab(ctx) {
  const { landfill, world, isStill } = ctx
  const { seen, reported } = landfill
  const isOver = seen.kg > reported.kg
  const goal = reported.kg
  const saved = seen.kg - goal
  let bar = null
  const pastButton = () => pill('Past inspections', ctx.pastChecks)
  const laterButton = () => pill('Fix it now or later', ctx.nowOrLater)
  /** Plenty of landfills measure fine, and the app should say so. */
  function noExtraGas() {
    world.camera.back(landfill)
    ctx.say('No extra gas to fix here', 'This one measured no more than it reported.', 'epaReport', 'gasMap')
    ctx.strip(el('div', { class: 'choices' }, pill('See where to inspect first', ctx.onList), pastButton()))
  }
  return {
    id: 'fix', name: 'Fix it',
    open() {
      ctx.showGas(1)
      if (!isOver) return noExtraGas()
      const shown = worth()
      world.camera.back(landfill)
      ctx.say('Fix the leak', 'Bring it down to the reported amount.')
      bar = holdBar({
        landfill, from: seen.kg, to: goal, label: 'Hold to fix the leak', isStill,
        onChange({ open, kg }) {
          shown.show(saved * open)
          ctx.say(shown.element, 'The same help for the climate, every year.')
          world.reveal(DIM * (1 - open), 1 - open)
          ctx.setAmount(kg)
        },
        onDone() {
          shown.show(saved)
          ctx.say(shown.element, HOW, 'cars', 'visits')
          ctx.strip(el('div', { class: 'schools' }, el('span', {}, 'It starts with someone going to look.'), el('div', {}, pill('Ask for an inspection', ctx.askForInspection, 'pill strong'), laterButton(), pastButton())))
          ctx.onFixed()
        },
      })
      ctx.strip(bar.element, laterButton(), pastButton())
      bar.start()
    },
    close: () => bar?.stop(),
    hold: () => bar?.hold(),
    amount: () => (isOver ? bar?.amount() ?? 0 : 1),
  }
}
