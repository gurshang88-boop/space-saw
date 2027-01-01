import { monthOf, number, timesOf } from '../../words.js'
import { LINK } from '../links.js'
import { createBars } from '../pieces/bars.js'
import { createSpots } from '../pieces/spots.js'
import { COFFIN_BUTTE, big, byId, huge, percent, small } from './shared.js'

const FINE_MONTH = '2026-03'
const [MONTH_MS, QUICK_MONTH_MS] = [330, 150]

/** Why the reports come out low, what inspectors found, and every test we ran on our own work. */
export function evidenceStory({ summary, landfills, leaks, trash, next }) {
  const coffin = byId(landfills, COFFIN_BUTTE)
  const { lower, higher } = summary.picked
  const more = summary.pickedBySecond.lower.count + summary.pickedBySecond.higher.count
  const pair = ({ reported, measured }) => [{ label: 'Reported', value: reported, look: 'white', format: number }, { label: 'Measured', value: measured, look: 'gas', format: number }]

  async function theAnswers({ title, goTo, look, cover, say, wait, isStill }) {
    const [one, all] = [
      createBars({ most: coffin.answers.other, isStill, title: 'The rules gave it two answers. It reported the lower one.', groups: [{ rows: [
        { label: 'What it reported', value: coffin.reported.kg, look: 'white', format: number }, { label: 'Its other answer', value: coffin.answers.other, look: 'gray', format: number }, { label: 'What was measured', value: coffin.seen.kg, look: 'gas', format: number },
      ] }] }),
      createBars({ most: Math.max(lower.measured, higher.reported), isStill, title: 'It is not the only one.', groups: [
        { title: `${lower.count} picked their lower answer`, big: timesOf(lower.measured / lower.reported), rows: pair(lower) },
        { title: `${higher.count} picked their higher one`, big: timesOf(higher.measured / higher.reported), rows: pair(higher) },
      ] }),
    ]
    await title('Evidence', async () => { look('full') })
    cover(one.element)
    one.start()
    say({ place: 'foot', lines: [small('Kilograms of methane an hour. If nobody picks, the EPA uses the higher answer.')], proof: [LINK.twoAnswers, LINK.epa] })
    goTo(coffin.id).catch(() => null)
    await wait(4000)
    cover(all.element)
    all.start()
    say({ place: 'foot', lines: [small(`A second satellite sees the same split at ${number(more)} more. Both picks are allowed.`)], proof: [LINK.epa, LINK.carbonMapper, LINK.second] })
    await wait(4800)
  }
  async function theSpots({ cover, look, say, wait }) {
    look('full')
    cover(createSpots([{ label: 'leaks over the limit when it checked itself', count: 6, look: 'white' }, { label: 'two weeks later, when the EPA checked only part of it', count: 61, look: 'gas' }]))
    say({ place: 'foot', lines: [small(`${coffin.name}, June 2022. That is why someone has to go and look.`)], proof: [LINK.sixtyOne] })
    await wait(5600)
  }
  async function thePast({ app, screen, cover, look, until, say, setFigure, wait }) {
    look('window')
    say({ place: 'side', lines: [big('We tested it on the past'), small('Each month uses only data that was public by then.')], proof: [LINK.carbonMapper, LINK.epa] })
    app().showPast()
    const past = await until(() => screen()?.months && screen())
    cover(null)
    const top = past.months.findIndex((m) => m.top[0]?.id === COFFIN_BUTTE)
    const fined = past.months.findIndex((m) => m.day.startsWith(FINE_MONTH))
    const run = async (from, to, ms, step = () => {}) => {
      for (let at = from; at <= to; at += 1) {
        past.jump(at)
        step(at)
        await wait(ms)
      }
    }
    await wait(1200)
    await run(1, top, MONTH_MS)
    say({ place: 'side', lines: [huge('1'), big('months with the biggest gap in the country'), small(`${coffin.name}, since ${monthOf(past.months[top].day)}.`)] })
    await run(top + 1, fined, QUICK_MONTH_MS, (at) => setFigure(String(at - top)))
    await wait(900)
    say({ place: 'side', lines: [huge('$3 million'), big('Then Oregon fined it'), small(`${fined - top} months later. The company is appealing. The state already knew of problems.`)], proof: [LINK.fine] })
    await wait(4000)
  }
  /** Three tests, each on something it had never seen, next to the best simple guess. */
  async function theTests({ cover, look, say, wait, isStill }) {
    const against = (label, value) => ({ label, value, look: 'gray', format: percent })
    const ours = (value) => ({ label: 'Ours', value, look: 'white', format: percent })
    const tests = createBars({ most: 100, isStill, title: 'We tested it on things it had never seen.', groups: [
      { title: "Where will the next day's gas start?", rows: [ours((100 * leaks.test.hits) / leaks.test.days), against("The EPA's map spot", (100 * leaks.test.epaHits) / leaks.test.days)] },
      { title: 'Where is trash lying uncovered?', rows: [ours((100 * trash.hits) / trash.landfills), against('A random guess', 100 * trash.luck)] },
      ...(next ? [{ title: `How much of the gas is at our first ${next.score.checked} picks?`, rows: [ours(Number.parseInt(next.score.big, 10)), against('Picking at random', 100 * next.score.luck.found)] }] : []),
    ] })
    look('full')
    cover(tests.element)
    tests.start()
    say({ place: 'foot', lines: [small(`Gas starts: ${leaks.test.days} days at ${leaks.test.landfills} landfills. Trash photos: ${trash.landfills} landfills.`)], proof: [LINK.carbonMapper, LINK.photos] })
    await wait(5900)
  }
  return [theAnswers, theSpots, thePast, theTests]
}
