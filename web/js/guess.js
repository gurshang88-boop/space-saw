import { el } from './build.js'
import { openPanel } from './panel.js'
import { checkIt } from './sources.js'
import { number, stateName } from './words.js'

const list = (reasons) => el('ul', { class: 'why-list' }, reasons.map((reason) => el('li', {}, reason)))

/** A polite letter that asks for a first measurement, and says plainly that the number is only a guess. */
export function askText(landfill, office, today) {
  const state = stateName(landfill.state)
  return [
    today, `To the ${office?.office ?? `${state} environmental agency`}:`,
    `I am writing to ask that ${landfill.name} in ${landfill.city}, ${state} be measured for methane from the air or from space.`,
    `The landfill reported ${number(landfill.reported)} kilograms of methane an hour to the EPA.${landfill.guess ? ` A computer model that learned from landfills that have been measured predicts about ${number(landfill.guess)}, and most likely between ${number(landfill.low)} and ${number(landfill.high)}.` : ''}`,
    `${landfill.guess ? 'This is a prediction, not a measurement. ' : ''}I could not find a public measurement of this landfill from above, so nobody can check the report yet.`,
    landfill.alsoSeen ? `A blurry satellite, Sentinel-5P, sees about ${number(landfill.alsoSeen.kg)} kilograms an hour coming from around there, give or take ${number(landfill.alsoSeen.give)}. Something else nearby could be part of it, so it needs a closer look.` : null,
    landfill.people ? `About ${number(landfill.people)} people live within 3 miles.` : null,
    'Please tell me if it has been measured, and whether you can ask for it to be.',
    'Thank you,\n[Your name]\n[Your address]',
  ].filter(Boolean).join('\n\n')
}

function whyBox({ guess, why, alsoSeen }) {
  if (!guess && alsoSeen) return el('div', { class: 'schools' }, el('span', {}, 'Why it is on the list'), el('p', {}, 'The satellite sees more gas than it reported. A mine, gas wells or a big farm nearby could be part of it, so it needs a closer look.'))
  if (!guess) return el('div', { class: 'schools' }, el('span', {}, 'Why there is no guess'), el('p', {}, 'It is too different from the landfills the computer learned from.'))
  return why.length ? el('div', { class: 'schools' }, el('span', {}, 'What sets it apart'), list(why)) : null
}

/** The screen for a landfill nobody has measured: what it reported, what we predict, and why. */
export function guessView({ landfill, onAsk, onMeasured = null }) {
  const shown = [['Reported', landfill.reported], ...(landfill.guess ? [['Predicted', landfill.guess]] : []), ...(landfill.alsoSeen && !landfill.guess ? [['Second satellite', landfill.alsoSeen.kg]] : [])].map(([label, kg]) => el('div', { class: label.toLowerCase() }, el('span', {}, label), el('b', {}, number(kg))))
  const ask = el('button', { type: 'button', class: 'pill strong' }, 'Ask for a measurement')
  ask.addEventListener('click', onAsk)
  const back = onMeasured ? el('button', { type: 'button', class: 'pill' }, 'Closest measured landfill') : null
  back?.addEventListener('click', onMeasured)
  const people = landfill.people ? `${number(landfill.people)} people live within 3 miles. ` : ''
  const element = el('section', { class: 'dock', 'data-tab': 'guess' },
    el('div', { class: 'words' }, el('h2', {}, el('div', { class: 'numbers' }, shown, el('small', {}, 'kilograms of methane an hour'))),
      el('p', {}, `${landfill.guess ? `Most likely between ${number(landfill.low)} and ${number(landfill.high)}. ` : ''}We found no public measurement of it from above. ${people}${landfill.alsoSeen ? `But a blurry satellite, Sentinel-5P, sees about ${number(landfill.alsoSeen.kg)} coming from around here, give or take ${number(landfill.alsoSeen.give)}.${landfill.alsoSeen.isShared ? ' Another landfill is close by, and it cannot tell them apart.' : ''}` : ''}`, checkIt(landfill, 'epaReport', ...(landfill.alsoSeen ? ['second'] : [])))),
    el('div', { class: 'strip' }, whyBox(landfill), el('div', { class: 'choices' }, back, ask)))
  return { element }
}

export function openAsk(landfill, office) {
  const text = el('textarea', { 'aria-label': 'Your letter', spellcheck: 'false' })
  text.value = askText(landfill, office, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }))
  const close = el('button', { type: 'button', class: 'pill strong' }, 'Close')
  const panel = openPanel(el('div', { class: 'letter' }, el('h3', {}, 'Ask for a measurement'), office ? el('div', { class: 'send-to' }, el('b', {}, office.office), el('a', { href: office.page, target: '_blank', rel: 'noreferrer' }, office.what)) : null, text, el('div', { class: 'choices' }, close)), 'Letter asking for a measurement')
  close.addEventListener('click', () => panel.close())
}
