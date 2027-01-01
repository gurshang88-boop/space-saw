import { el } from './build.js'
import { openFacts } from './panel.js'
import { checkSecond } from './sources.js'
import { number } from './words.js'

/** Where to measure next, two ways that know nothing about each other: what our computer guesses, and where a second satellite already sees extra gas. */
const SHOWN = 6

/** How many times its own error the satellite has to be above the report. */
const WELL_ABOVE = 2
/** Landfills nobody has measured, where the satellite sees clearly more than the report. Most extra gas first. */
export const leadsFrom = (others) => others.filter((l) => l.alsoSeen && l.alsoSeen.kg - l.reported >= WELL_ABOVE * l.alsoSeen.give).sort((a, b) => (b.alsoSeen.kg - b.reported) - (a.alsoSeen.kg - a.reported))

export function nextView({ next, others = [], second = null, onVisit, onPoint, onList }) {
  function rowOf(landfill, at, amount) {
    const near = landfill.people === undefined ? '' : ` · ${number(landfill.people)} people`
    const button = el('button', { type: 'button' }, el('em', {}, String(at + 1)), el('span', {}, landfill.name, el('small', {}, `${landfill.city}, ${landfill.state}${near} · reported ${number(landfill.reported)}`)), el('b', {}, number(amount)))
    button.addEventListener('click', () => onVisit(landfill))
    ;['pointerenter', 'focus'].forEach((kind) => button.addEventListener(kind, () => onPoint(landfill)))
    button.addEventListener('pointerleave', () => onPoint(null))
    return el('li', {}, button)
  }
  const how = el('button', { type: 'button', class: 'pill' }, 'How we tested it')
  how.addEventListener('click', () => openFacts('How we tested it', next.howTested))
  const leads = leadsFrom(others)
  const [story, unit, list, foot] = [el('p', { class: 'story' }), el('small'), el('ol', { class: 'first' }), el('div', { class: 'foot' })]

  const lists = {
    guess: {
      name: 'Our guesses', story: next.story, unit: 'predicted kilograms an hour', landfills: next.landfills, amount: (l) => l.guess,
      foot: () => [el('p', { class: 'score' }, el('b', {}, next.score.big), next.score.says), el('div', { class: 'choices' }, how)],
    },
    ...(leads.length && second ? {
      second: {
        name: 'A second satellite', unit: 'estimated kilograms an hour', landfills: leads, amount: (l) => l.alsoSeen.kg,
        story: `Europe's Sentinel-5P passes over every day, but it is blurry. After adding up 8 years, it sees clearly more gas than reported at these ${leads.length} landfills. We could not find a closer look at any of them.`,
        foot: () => [el('p', { class: 'score' }, el('b', {}, `${second.times} of ${number(second.spots)}`), 'spots with no landfill fooled it. It can still mix up a landfill with a mine, gas wells or a big farm nearby, so these need a closer look.'), checkSecond()],
      },
    } : {}),
  }
  const buttons = new Map(Object.entries(lists).map(([key, { name }]) => {
    const button = el('button', { type: 'button', 'aria-pressed': 'false' }, name)
    button.addEventListener('click', () => show(key))
    return [key, button]
  }))
  function show(key) {
    const chosen = lists[key]
    buttons.forEach((button, name) => button.setAttribute('aria-pressed', String(name === key)))
    story.textContent = chosen.story
    unit.textContent = chosen.unit
    list.replaceChildren(...chosen.landfills.slice(0, SHOWN).map((l, at) => rowOf(l, at, chosen.amount(l))))
    foot.replaceChildren(...chosen.foot())
    onList(chosen.landfills)
  }
  const element = el('section', { class: 'past next' },
    el('h2', { class: 'plain' }, 'No public measurement yet'),
    buttons.size > 1 ? el('div', { class: 'names', role: 'group', 'aria-label': 'Two ways to choose' }, [...buttons.values()]) : null,
    story, el('h3', {}, 'Check these first', unit), list, foot)
  show('guess')
  return { element, show }
}
