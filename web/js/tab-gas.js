import { barChart, playThrough } from './bars.js'
import { el } from './build.js'
import { dayGas, typicalDay } from './day-gas.js'
import { holdBar, numbers } from './meter.js'
import { pill } from './tag.js'
import { averageLine, dayLine, dayOf, number, pictureLine, rangeLine, secondLine } from './words.js'

const DIM = 0.3
const DAY_MS = 1700

/** Two labels closer than this would sit on top of each other. */
const APART = 0.34
/** The reported amount as a line across the days. When the landfill had a higher answer it did not pick, that is a second line. */
export function reportLines({ reported, answers }, most) {
  const line = { share: reported.kg / most, text: `Reported ${number(reported.kg)}` }
  const other = answers && answers.other > answers.chosen ? answers.other / most : null
  if (other === null || other > 1 || other - line.share < APART) return [line]
  return [line, { share: other, text: `Its other answer ${number(answers.other)}`, isQuiet: true }]
}

/** Hold to show the gas, then drag through every day it was measured. */
export function gasTab(ctx) {
  const { landfill, world, isStill } = ctx
  const gas = dayGas({ landfill, layer: world.gas, onProblem: ctx.onProblem, onSpread: (spread) => world.camera.aimAt(landfill, spread) })
  const typical = typicalDay(landfill)
  const shown = numbers(landfill)
  let [isOut, bar, play] = [false, null, null]
  const loaded = gas.showDay(typical)

  function showDay(at) {
    const day = landfill.days[at]
    shown.show(day.kg)
    ctx.say(shown.element, dayLine(day), 'epaReport', 'gasMap')
    gas.setAmount(day.kg)
    return gas.showDay(day)
  }
  function showAverage() {
    shown.show(landfill.seen.kg)
    gas.setAmount(landfill.seen.kg)
    ctx.say(shown.element, [averageLine(landfill), rangeLine(landfill), pictureLine(landfill), secondLine(landfill)].filter(Boolean).join(' '), 'epaReport', 'gasMap', ...(landfill.alsoSeen ? ['second'] : []))
  }
  const cutButton = () => pill('Cut it open', ctx.cutOpen)
  /** Only landfills where most days point at one place get this button. */
  function toolButtons() {
    const tools = el('div', { class: 'tools' }, pill('Find open trash', ctx.findTrash), cutButton())
    ctx.leak().then((spot) => { if (spot) tools.replaceChildren(pill('Find the leak', ctx.findLeak, 'pill strong'), ...tools.children) })
    return tools
  }
  function daysStrip() {
    if (landfill.days.length < 2) return ctx.strip(toolButtons())
    const most = Math.max(landfill.reported.kg, ...landfill.days.map((d) => d.kg))
    const chart = barChart({
      items: landfill.days.map((day) => ({ share: day.kg / most, says: `${dayOf(day.date)}, ${number(day.kg)} kilograms an hour` })),
      start: typical.at, name: 'Pick a day it was measured', lines: reportLines(landfill, most),
      onPick(at) {
        play.stop()
        showDay(at)
      },
    })
    play = playThrough(chart, { label: 'Play all days', ms: DAY_MS, show: showDay })
    return ctx.strip(chart.element, el('div', { class: 'side' }, play.button), toolButtons())
  }
  /** Everything out: all the gas, the average, and the days to drag through. */
  function out() {
    isOut = true
    world.reveal(DIM, 1)
    showAverage()
    daysStrip()
  }
  async function askToHold() {
    shown.show(null)
    ctx.say(shown.element, ctx.closer ?? 'You cannot see methane, but special cameras can.')
    bar = holdBar({
      landfill, from: landfill.reported.kg, to: landfill.seen.kg, label: 'Hold to show the gas', isStill,
      onChange({ open, kg, amount }) {
        shown.show(amount > 0 ? kg : null)
        world.reveal(DIM * open, open)
        gas.setAmount(kg)
      },
      onDone: () => {
        out()
        ctx.onReveal()
      },
    })
    ctx.strip(bar.element, cutButton())
    world.reveal(0, 0)
    gas.setAmount(landfill.reported.kg)
    bar.wait('Loading the gas')
    await loaded
    bar.start()
  }

  return {
    id: 'gas', name: 'See it',
    open(isBack) {
      if (isBack) world.camera.back(landfill)
      return isOut ? out() : askToHold()
    },
    close() {
      play?.stop()
      bar?.stop()
    },
    /** Other tabs want the average cloud on screen without making anyone hold first. */
    showAll(night = DIM) {
      isOut = true
      gas.setAmount(landfill.seen.kg)
      world.reveal(night, 0)
      return gas.showDay(typical)
    },
    setAmount: gas.setAmount,
    hold: () => bar?.hold(),
    /** How far the bar has been held, from 0 to 1. */
    amount: () => (isOut ? 1 : bar?.amount() ?? 0),
    play: () => play?.play(),
  }
}
