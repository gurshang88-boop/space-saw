import { createOthers } from '../others.js'
import { small, tall } from './shared.js'

/** Good tools already exist. This says so, shows what each one does, and what ours adds. */
export function originalStory({ landfills, summary }) {
  const first = landfills.find((l) => l.id === summary.inspect[0].id)
  async function theOthers({ title, goTo, look, cover, say, wait }) {
    const others = createOthers()
    await title('Originality', async () => { look('full', { left: 0.3 }) })
    cover(others.element)
    goTo(first.id).catch(() => null)
    await wait(others.lasts + 2300)
    cover(null)
    say({ place: 'middle', lines: [tall('They show the gas.', 'white'), tall('Ours says what to do about it.'), small('We use the readings from Carbon Mapper, and give them credit.')] })
    await wait(3200)
  }
  return [theOthers]
}
