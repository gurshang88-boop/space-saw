import { loadOffices } from './api.js'
import { el } from './build.js'
import { searchBox } from './search.js'
import { needsDays, openStateList, rankIn, statesOf } from './state-list.js'
import { number, stateName, timesOf } from './words.js'

const SHOWN = 4
const EVERYWHERE = ''

/** The first screen: what this is, one box, and where to inspect first. */
export function startView({ isFramed = false, landfills, summary, onTown, onLandfill, onPoint, onPast, onNext, onProblem, onMaybeTown = () => {} }) {
  const byId = new Map(landfills.map((l) => [l.id, l]))

  function rowOf(landfill, at) {
    const about = needsDays(landfill) ? 'needs more days' : `${number(landfill.near.people)} people nearby`
    const button = el('button', { type: 'button' }, el('em', {}, String(at + 1)), el('span', {}, landfill.name, el('small', {}, `${landfill.city}, ${landfill.state} · ${about}`)), el('b', {}, timesOf(landfill.times)))
    button.addEventListener('click', () => onLandfill(landfill))
    button.addEventListener('pointerenter', () => onPoint(landfill))
    button.addEventListener('pointerleave', () => onPoint(null))
    button.addEventListener('focus', () => onPoint(landfill))
    return el('li', {}, button)
  }
  const list = el('ol', { class: 'first' })
  const print = el('button', { type: 'button', class: 'pill small', hidden: '' }, 'Print')
  const pickState = el('select', { 'aria-label': 'Pick a state' }, el('option', { value: EVERYWHERE }, 'All states'), statesOf(landfills).map(({ code, name }) => el('option', { value: code }, name)))
  function show(state) {
    const shown = state ? rankIn(landfills, state) : summary.inspect.map(({ id }) => byId.get(id)).filter(Boolean)
    list.replaceChildren(...(shown.length ? shown.slice(0, SHOWN).map(rowOf) : [el('li', { class: 'none' }, `No measured landfill in ${stateName(state)} is clearly over its report.`)]))
    print.toggleAttribute('hidden', !state)
    print.setAttribute('aria-label', `Print the list for ${stateName(state)}`)
  }
  pickState.addEventListener('change', () => show(pickState.value))
  print.addEventListener('click', async () => {
    const state = pickState.value
    const offices = await loadOffices().catch(() => ({}))
    openStateList({ state, landfills, office: offices[state] ?? null })
  })
  show(EVERYWHERE)

  const past = el('button', { type: 'button', class: 'pill' }, 'See the past test')
  past.addEventListener('click', onPast)
  const next = onNext ? el('button', { type: 'button', class: 'pill' }, 'Where to measure next') : null
  next?.addEventListener('click', onNext)
  const demo = isFramed ? null : el('a', { class: 'pill strong', href: 'demo.html' }, 'Watch the demo')
  return el('section', { class: 'start' },
    el('h1', {}, 'Find leaking landfills near you'),
    el('p', { class: 'why' }, 'Buried trash leaks methane, a gas that heats the planet and helps make smog. Landfills report how much. Planes and satellites check.'),
    searchBox({ onPick: onTown, onProblem, onMaybe: onMaybeTown }).element,
    el('h3', { role: 'heading', 'aria-level': 2 }, el('span', {}, 'Where to inspect first'), pickState, print), el('p', { class: 'rule' }, el('span', {}, 'Most extra gas near the most people'), el('span', {}, 'vs reported')),
    list, el('div', { class: 'choices' }, demo, next, past))
}
