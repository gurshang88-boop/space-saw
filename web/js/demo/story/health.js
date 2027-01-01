import { count, number, timesOf } from '../../words.js'
import { LINK } from '../links.js'
import { createPeople } from '../pieces/people.js'
import { big, byId, huge, millions, small } from './shared.js'

/** The ride can take a while when the wind is slow to load. */
const RIDE_WAIT_MS = 45_000

/** Who lives close by, how often the wind takes the air to their school, how much gets there, and what that does. */
export function healthStory({ summary, landfills, health }) {
  const first = byId(landfills, summary.inspect[0].id)

  async function thePeople({ title, goTo, look, cover, say, wait, isStill }) {
    const crowd = createPeople({ people: health.totalAll.people, kids: health.totalAll.kids, isStill })
    // The flight to the next landfill happens behind the crowd.
    await title('Health impact', async () => { look('full', { left: 0.36 }) })
    cover(crowd.element)
    crowd.start()
    const flight = goTo(first.id).catch(() => null)
    say({ lines: [huge(millions(health.totalAll.people)), big('people live within 3 miles of a landfill')], proof: [LINK.census, LINK.epa] })
    await wait(3300)
    crowd.showKids()
    say({ lines: [huge(millions(health.totalAll.kids), 'white'), big('are kids'), small('Smog hurts kids the most. Their lungs are still growing.')], proof: [LINK.kids, LINK.census] })
    await Promise.all([wait(3600), flight])
  }
  async function theYear({ goTo, look, cover, screen, extra, until, follow, say, setFigure, wait }) {
    look('full', { left: 0.36 })
    say({ lines: [huge('January'), big('We followed the wind for a whole year'), small(`Every hour of 2025, from ${first.name} in Georgia to the schools around it.`)], proof: [LINK.wind, LINK.schools] })
    await goTo(first.id)
    screen().show.year()
    await until(() => extra()?.month?.())
    cover(null)
    await follow(() => {
      setFigure(extra()?.month?.() ?? '')
      return !extra()?.month || extra().found()
    })
    const { first: most, days } = await until(() => extra()?.found?.())
    say({ lines: [huge(String(most.total)), big(`school days, the wind blew to ${most.school.name}`), small(`Out of ${days} in the year. It shows where the air went, not how much gas was in it.`)], proof: [LINK.wind] })
    await wait(4000)
  }
  async function theAmount({ goTo, look, near, screen, extra, until, say, wait }) {
    look('full', { left: 0.36 })
    say({ lines: [big('How much gas gets to a school?')] })
    await goTo(first.id)
    const { schools: [closest] } = await near()
    screen().show.amount(closest)
    const { times } = await until(() => extra()?.name === 'amount' && extra().found())
    say({ lines: [huge(timesOf(times)), big(`the normal methane at ${closest.name}`), small('When the wind blows straight there. This is an estimate, and it could be off by double or half. It is not dangerous to breathe.')], proof: [LINK.plume, LINK.wind] })
    await wait(4500)
  }
  /** One puff, from the landfill to a real school, at the speed in the forecast. */
  async function theRide({ goTo, openTab, look, poke, extra, until, say, wait }) {
    look('full', { left: 0, bottom: 0.2 })
    say({ place: 'low', lines: [big('Now ride the wind to a school'), small('This is the real forecast, at its real speed.')], proof: [LINK.wind] })
    await goTo(first.id)
    await openTab('Who it reaches', { isQuiet: true })
    await poke('Ride the wind')
    const { ride } = await until(() => extra()?.ride && extra())
    await until(() => extra()?.name === 'school' || extra()?.hasArrived?.(), RIDE_WAIT_MS)
    const minutes = Math.max(1, Math.round(ride.minutes))
    say({ place: 'low', lines: [huge(count(minutes, 'minute')), big(`from the landfill to ${ride.place.name}`)], proof: [LINK.wind] })
    await wait(3600)
    say({ place: 'low', lines: [huge('4×'), big('the odds of a cough or sore throat on smelly days'), small(`Smelly gases leak out too. ${number(23)} people in North Carolina, 2011. A link, not proof.`)], proof: [LINK.diary] })
    await wait(4000)
  }
  return [thePeople, theYear, theAmount, theRide]
}
