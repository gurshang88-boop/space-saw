import { count, monthOf, number, wholeList } from '../../words.js'
import { LINK } from '../links.js'
import { COFFIN_BUTTE, big, byId, huge, small } from './shared.js'

const TON_STEP = 1000
const tons = (value) => number(Math.round(value / TON_STEP) * TON_STEP)

/** From "somewhere in there" to one spot, one letter, and what fixing it is worth. */
export function fixStory({ summary, landfills }) {
  const coffin = byId(landfills, COFFIN_BUTTE)
  const first = byId(landfills, summary.inspect[0].id)
  const all = wholeList(landfills)

  async function theLeak({ title, goTo, look, cover, screen, extra, until, say, wait }) {
    look('full', { left: 0.36 })
    await title('The fix', async () => {
      cover(null)
      await goTo(coffin.id)
    })
    // The flight can outlast the title, so there is something to read on the way.
    say({ lines: [big('Where is it leaking?')] })
    await goTo(coffin.id)
    screen().show.leak()
    say({ lines: [big('Where is it leaking?'), small(`Every post is a place the gas started on one of ${count(coffin.days.length, 'day')}. Taller means more gas.`)], proof: [LINK.carbonMapper] })
    const spot = await until(() => extra()?.name === 'leak' && extra().found())
    say({ lines: [huge(`${spot.days} of ${spot.of}`), big('days, it started right here'), small('So check here first. It marks an area, not the exact crack.')], proof: [LINK.carbonMapper] })
    await wait(4000)
  }
  async function theTrash({ goTo, look, screen, extra, until, say, wait }) {
    look('full', { left: 0.36 })
    say({ lines: [big('AI looks for trash nobody covered')] })
    await goTo(first.id)
    screen().show.trash()
    say({ lines: [big('AI looks for trash nobody covered'), small('It checks 3,600 small squares of an aerial photo.')], proof: [LINK.photos] })
    const { found, date } = await until(() => extra()?.name === 'trash' && extra().found())
    say({ lines: [huge('Found it'), big(found ? 'Open trash, not covered yet' : 'Nothing it is sure about'), small(`The photo is from ${monthOf(date)}. The AI can be wrong, so it says where to look, not what is true.`)], proof: [LINK.photos] })
    await wait(4000)
  }
  async function theLetter({ goTo, look, press, find, until, closePanel, say, wait }) {
    look('window')
    say({ place: 'side', lines: [big('One click writes the letter'), small('It has the spot to check first, and the right state office.')] })
    await goTo(first.id)
    await press('Write a letter')
    await until(() => find('dialog[open]'))
    await wait(2500)
    say({ place: 'side', lines: [big('And a flyer for the school'), small(`In English and Spanish. ${number(summary.near.schools)} schools are within 3 miles of a measured landfill.`)], proof: [LINK.schools] })
    await press('Flyer for neighbors')
    await wait(1500)
    await press('Español')
    await wait(2300)
    closePanel()
  }
  async function theRepair({ goTo, openTab, look, pour, say, setFigure, wait }) {
    look('full', { left: 0.42 })
    say({ lines: [huge('30'), big('big landfill leaks already stopped in California'), small('Satellites saw them first. From January 2027, landfills there have to fix a leak seen from above.')], proof: [LINK.california, LINK.newRule] })
    await goTo(first.id)
    await openTab('Fix it', { isQuiet: true })
    await wait(3100)
    say({ lines: [huge('0'), big('fewer asthma emergencies a year'), small(`If all ${all.landfills} landfills we would inspect first got fixed. A UN estimate for the whole world, from the low end.`)], proof: [LINK.visits] })
    await pour('fix', (share) => setFigure(number(all.visits * share)))
    setFigure(`${number(all.visits)}`)
    await wait(3100)
  }
  /** The ball is all the gas that gets out while everyone waits, to scale. Then it goes back to nothing. */
  async function theWait({ goTo, look, screen, extra, until, follow, say, setFigure, wait }) {
    look('full', { left: 0.36 })
    say({ lines: [big('What if nobody fixes it?')] })
    await goTo(coffin.id)
    screen().show.later()
    const later = await until(() => extra()?.name === 'later' && extra())
    say({ lines: [huge(String(later.now().year)), big('What if nobody fixes it?'), small('The ball is all the extra methane from this one landfill, to scale.')], proof: [LINK.epa, LINK.carbonMapper] })
    await follow(() => {
      setFigure(String(later.now().year))
      return later.now().year >= later.last
    })
    // The slider says 2050 a little before the year is over, so go to the very end before reading the total.
    later.jump(later.last)
    const worst = later.now()
    await wait(700)
    say({ lines: [huge(tons(worst.tons), 'gas'), big(`tons by ${worst.year}`), small(`And about ${number(worst.visits)} asthma emergencies around the world, if the leak stays the same.`)], proof: [LINK.visits] })
    await wait(3100)
    later.jump(later.first)
    say({ lines: [huge('0'), big('if someone fixes it now')] })
    await wait(2500)
  }
  return [theLeak, theTrash, theLetter, theRepair, theWait]
}
