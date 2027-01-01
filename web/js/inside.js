import { el } from './build.js'
import { number } from './words.js'

const DARK = 0.45
/** Four steps of a little under 4 seconds each: the whole problem in about 15 seconds. */
const STEP_MS = 3800
const NOTE = 'Our drawing of the inside.'

/** What each step says and shows. The pipe numbers are what the landfill told the EPA. */
export function insideSteps({ pipes, reported }) {
  const { wells, share } = pipes ?? { wells: null, share: 0 }
  const caught = wells
    ? { big: 'Pipes catch some of it', small: `It told the EPA its ${number(wells)} wells catch about ${Math.round(100 * share)}% of the gas.` }
    : { big: wells === 0 ? 'It has no pipes to catch it' : 'Pipes can catch some of it', small: wells === 0 ? 'It told the EPA it has no gas pipes.' : 'The EPA file does not say how many this one has.' }
  return [
    { name: 'Trash', big: 'Trash gets buried here', small: `Dirt and tarps go on top, so you cannot see it from above. No air gets in. ${NOTE}`, shows: { open: 1 } },
    { name: 'Gas', big: 'It rots and makes methane', small: 'You cannot see methane or smell it. Orange shows where it goes.', shows: { open: 1, rot: 1, gas: 1 } },
    { name: 'Pipes', ...caught, links: ['pipes'], shows: { open: 1, rot: 1, gas: 1, grown: 1 } },
    { name: 'Leaks', big: 'The rest leaks into the air', small: `It told the EPA ${number(reported.kg)} kilograms an hour gets out. Planes and satellites can check that.`, links: ['epaReport'], shows: { open: 1, rot: 1, gas: 1, grown: 1, leak: 1 } },
  ]
}

/** The ground slices open and shows where the gas comes from, one step at a time. */
export function insideView(ctx, onBack) {
  const { landfill, world } = ctx
  const steps = insideSteps(landfill)
  let [timer, isOver, view] = [null, false, null]
  const buttons = steps.map(({ name }, at) => {
    const button = el('button', { type: 'button', 'aria-pressed': 'false' }, name)
    button.addEventListener('click', () => {
      clearTimeout(timer)
      show(at)
    })
    return button
  })
  function show(at) {
    const { big, small, links = [], shows } = steps[at]
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === at)))
    ctx.say(big, small, ...links)
    world.cut.set({ rot: 0, gas: 0, grown: 0, leak: 0, ...shows })
  }
  function play(at) {
    show(at)
    if (at + 1 < steps.length) timer = setTimeout(() => play(at + 1), STEP_MS)
  }
  const look = () => world.camera.toCut(view)
  return {
    look,
    /** How long all four steps take, for the demo. */
    lasts: STEP_MS * steps.length,
    async open() {
      const back = el('button', { type: 'button', class: 'pill strong' }, 'Back')
      back.addEventListener('click', onBack)
      ctx.setAmount(0)
      world.setNight(DARK)
      ctx.say(steps[0].big, steps[0].small)
      ctx.strip(el('div', { class: 'steps' }, buttons), back)
      world.camera.fit()
      view = world.cut.start(landfill, world.camera.room(), landfill.pipes ?? { wells: 0, share: 0 })
      await look()
      if (!isOver) play(0)
    },
    close() {
      isOver = true
      clearTimeout(timer)
      world.cut.stop()
    },
  }
}
