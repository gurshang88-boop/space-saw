import { placeLine } from '../../words.js'
import { LINK } from '../links.js'
import { createDuel } from '../pieces/duel.js'
import { COFFIN_BUTTE, big, byId, counted, huge, small } from './shared.js'

/** Opens on the gap, then says what the gas is, what it does, and how many landfills this is about. */
export function problemStory({ summary, landfills }) {
  const coffin = byId(landfills, COFFIN_BUTTE)
  const fine = landfills.filter((l) => l.seen.kg <= l.reported.kg).length

  async function theGap({ goTo, find, openTab, look, say, pour, wait }) {
    look('full', { left: 0.46 })
    say({ lines: [small(`${coffin.name}, ${placeLine(coffin)}`), big('Every year, landfills tell the government how much gas leaks out.')] })
    await goTo(coffin.id)
    if (!find('.hold')) await openTab('See it')
    const duel = createDuel({ reported: coffin.reported.kg, measured: coffin.seen.kg })
    say({ piece: duel.element, proof: [LINK.epa, LINK.carbonMapper] })
    await wait(1500)
    await pour('gas', duel.set)
    await wait(2900)
  }
  /** The words follow the steps in the app, so nobody has to already know what methane is. */
  async function theMethane({ goTo, find, openTab, look, poke, until, say, wait }) {
    const isOn = (step) => until(() => find('.steps [aria-pressed="true"]', step))
    look('full', { left: 0.42 })
    say({ lines: [big('What is that gas?')] })
    await goTo(coffin.id)
    if (!find('button', 'Cut it open')) await openTab('See it', { isQuiet: true })
    await poke('Cut it open')
    await isOn('Trash')
    say({ lines: [big('Trash gets buried. No air gets in.')] })
    await isOn('Gas')
    say({ lines: [big('It rots, and makes methane.'), small('You cannot see it or smell it.')], proof: [LINK.gas] })
    await isOn('Pipes')
    say({ lines: [huge('80×'), big('the heat of carbon dioxide'), small('over 20 years')], proof: [LINK.heat] })
    await isOn('Leaks')
    say({ lines: [huge('1 million'), big('early deaths a year are tied to smog'), small('Methane helps make smog. It is behind half of the rise.')], proof: [LINK.smog] })
    await wait(3800)
  }
  async function theReports({ home, look, say, wait }) {
    look('full', { left: 0.4 })
    say({ lines: [huge(counted(summary.reporting)), big('landfills report their own leak'), small('Together they are the third biggest source of methane from people in the US.')], proof: [LINK.epa, LINK.gas] })
    await home()
    await wait(3400)
    say({ lines: [huge(counted(summary.shown), 'gas'), big('were measured from the sky'), small(`${fine} were at or under their report. This finds the ones that were not.`)], proof: [LINK.carbonMapper] })
    await wait(3400)
  }
  return [theGap, theMethane, theReports]
}
