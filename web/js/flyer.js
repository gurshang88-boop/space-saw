import { el } from './build.js'
import { openPanel } from './panel.js'
import { dayOf, number } from './words.js'

/** One page to put up at a school, a library or a shop, in English or Spanish. It says what was measured and who to call. */
const ROUND_FROM = 10
const times = (value) => (value < ROUND_FROM ? value.toFixed(1) : String(Math.round(value)))
const MORE = 1.05
const SPANISH = 'es'

const ENGLISH_WORDS = {
  title: (name) => `Do you live near ${name}?`,
  gap: (l) => (l.times >= MORE ? `Methane measured from the air or from space was ${times(l.times)} times what this landfill reported${l.daysChecked === 1 ? ', on the one day it was measured' : ''}.` : 'The methane coming from this landfill has been measured from the air or from space.'),
  reported: 'Reported', measured: 'Measured', unit: 'kilograms of methane an hour',
  people: (near) => `${number(near.people)} people${near.schools.length ? ` and ${near.schools.length} ${near.schools.length === 1 ? 'school' : 'schools'}` : ''} are within 3 miles.`,
  ask: 'You can ask for an inspection',
  steps: (name) => [`Say the name: ${name}.`, 'Say what you smelled or saw, where you were, and the day and time.', 'Ask when it was last checked for methane leaks, and what they found.'],
  call: 'Who to ask', state: 'Your state environmental office',
  care: 'If you smell gas and feel sick, leave the area and call 911.',
  small: ({ daysChecked, days }) => `Measured on ${daysChecked} ${daysChecked === 1 ? 'day' : 'days'}, the last one on ${dayOf(days.at(-1).date)}. A gap is a reason to check. It is not proof that anyone broke a rule. Methane itself has no smell. Sources: EPA reports, Carbon Mapper, 2020 Census.`,
}
const SPANISH_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const spanishDay = (date) => `${Number(date.slice(8, 10))} de ${SPANISH_MONTHS[Number(date.slice(5, 7)) - 1]} de ${date.slice(0, 4)}`
const SPANISH_WORDS = {
  title: (name) => `¿Vive cerca del vertedero ${name.replace(/ Landfill$/, '')}?`,
  gap: (l) => (l.times >= MORE ? `El metano medido desde el aire o el espacio fue ${times(l.times)} veces lo que este vertedero reportó${l.daysChecked === 1 ? ', el único día en que se midió' : ''}.` : 'El metano que sale de este vertedero se ha medido desde el aire o el espacio.'),
  reported: 'Reportado', measured: 'Medido', unit: 'kilogramos de metano por hora',
  people: (near) => `${number(near.people)} personas${near.schools.length ? ` y ${near.schools.length} ${near.schools.length === 1 ? 'escuela' : 'escuelas'}` : ''} están a menos de 3 millas.`,
  ask: 'Usted puede pedir una inspección',
  steps: (name) => [`Diga el nombre: ${name}.`, 'Diga qué olió o vio, dónde estaba, y el día y la hora.', 'Pregunte cuándo fue la última revisión de fugas de metano y qué encontraron.'],
  call: 'A quién preguntar', state: 'La oficina ambiental de su estado',
  care: 'Si huele a gas y se siente mal, aléjese y llame al 911.',
  small: ({ daysChecked, days }) => `Medido en ${daysChecked} ${daysChecked === 1 ? 'día' : 'días'}. El último fue el ${spanishDay(days.at(-1).date)}. Una diferencia es una razón para revisar. No prueba que alguien haya violado una regla. El metano no tiene olor. Fuentes: informes de la EPA, Carbon Mapper, Censo de 2020.`,
}

const amount = (label, kg, look = '') => el('div', { class: look }, el('span', {}, label), el('b', {}, number(kg)))

export function flyerPage({ landfill, near, office }, language = 'en') {
  const words = language === SPANISH ? SPANISH_WORDS : ENGLISH_WORDS
  const page = office?.page.replace(/^https:\/\/(www\.)?/, '')
  return el('article', { class: 'flyer', lang: language },
    el('h3', {}, words.title(landfill.name)), el('p', { class: 'gap' }, words.gap(landfill)),
    el('div', { class: 'big' }, amount(words.reported, landfill.reported.kg), amount(words.measured, landfill.seen.kg, 'seen'), el('small', {}, words.unit)),
    near ? el('p', {}, words.people(near)) : null,
    el('div', { class: 'ask' }, el('h4', {}, words.ask), el('ol', {}, words.steps(landfill.name).map((step) => el('li', {}, step))),
      el('p', {}, el('span', {}, words.call), el('b', {}, office?.office ?? words.state), office?.phone ? el('b', { class: 'phone' }, office.phone) : null, page ? el('span', {}, page) : null)),
    el('p', {}, words.care), el('p', { class: 'small' }, words.small(landfill)))
}

export function openFlyer(parts) {
  let language = 'en'
  const print = el('button', { type: 'button', class: 'pill strong' }, 'Print')
  const swap = el('button', { type: 'button', class: 'pill' }, 'Español')
  const close = el('button', { type: 'button', class: 'pill' }, 'Close')
  const holder = el('div', {}, flyerPage(parts, language))
  const panel = openPanel(el('div', { class: 'paper' }, el('div', { class: 'choices' }, print, swap, close), holder), 'Flyer for neighbors')
  swap.addEventListener('click', () => {
    language = language === SPANISH ? 'en' : SPANISH
    swap.textContent = language === SPANISH ? 'English' : 'Español'
    holder.replaceChildren(flyerPage(parts, language))
  })
  print.addEventListener('click', () => window.print())
  close.addEventListener('click', () => panel.close())
  return panel
}
