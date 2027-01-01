import { number, wholeList } from '../../words.js'
import { LINK } from '../links.js'
import { createList } from '../pieces/list.js'
import { big, huge, millions, percent, small, tall } from './shared.js'

/** Canada comes into view while the list of next steps is up. */
const NORTH = { lon: -100, bearing: 0 }
export const NEXT_STEPS = [
  { name: 'Ask the neighbors', more: 'Show it to people who live close by and to inspectors, and fix what confuses them.' },
  { name: 'Send every state its list', more: 'Each office gets its own landfills to check first.' },
  { name: 'Check for new gas every day', more: 'And email the town when a leak gets bigger.' },
  { name: 'Match smell complaints to the wind', more: 'So a complaint points at the landfill it came from.' },
  { name: 'Add Canada', more: 'The same satellites pass over it too.' },
]

export function endStory({ summary, landfills, health, leaks }) {
  const all = wholeList(landfills)
  const board = [
    { name: 'Health impact', more: `${millions(health.totalAll.people)} people live close by, and ${millions(health.totalAll.kids)} are kids. We follow the air to their schools.` },
    { name: 'Evidence', more: `Public data, tested on the past. Our spot was right ${percent((100 * leaks.test.hits) / leaks.test.days)} of the time, and the EPA's map ${percent((100 * leaks.test.epaHits) / leaks.test.days)}.` },
    { name: 'Originality', more: 'Where to look first, which school is downwind, and the letter to send.' },
    { name: 'It can happen', more: `One letter starts an inspection. Fixing ${all.landfills} landfills means about ${number(all.visits)} fewer asthma emergencies a year.` },
    { name: 'It works', more: 'The real app ran this whole demo. You can use it right now.' },
  ]
  async function theApp({ title, home, look, cover, say, wait }) {
    await title('It works', async () => {
      look('full', { left: 0.46 })
      cover(null)
      await home()
    })
    say({ lines: [tall(`${number(summary.readings)} gas measurements`, 'gas'), tall(`${summary.shown} landfills in 3D`), tall(`${number(summary.near.schools)} schools`), tall('600+ automatic tests'), small('All free public data. Everything you just saw was the real app, not a video.')], proof: [LINK.carbonMapper, LINK.epa] })
    await wait(4600)
  }
  async function theNextSteps({ title, app, home, look, cover, say, wait }) {
    const list = createList({ title: 'If we had more time', rows: NEXT_STEPS })
    await title("What's next", async () => {
      look('full', { left: 0.6 })
      // Someone can jump here from anywhere, even from a landfill with things standing on it.
      await home()
      app().world.camera.face(NORTH)
    })
    cover(null)
    say({ place: 'wide', piece: list.element })
    await wait(list.lasts + 2500)
  }
  async function theBoard({ look, cover, say, wait }) {
    const list = createList({ title: 'What we showed you', rows: board, isChecked: true })
    look('full')
    say({})
    cover(list.element)
    await wait(list.lasts + 3200)
  }
  async function theLastWord({ home, look, cover, say, wait }) {
    look('full', { left: 0.46 })
    cover(null)
    say({ lines: [huge('They said.', 'white'), huge('Space saw.', 'gas'), big('Now someone can go and look.')] })
    await home()
    await wait(3800)
  }
  return { works: [theApp], next: [theNextSteps, theBoard, theLastWord] }
}
