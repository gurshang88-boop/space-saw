import { el } from './build.js'
import { openFlyer } from './flyer.js'
import { openPanel } from './panel.js'
import { choiceLine, count, dayOf, number, stateName } from './words.js'

const COPIED_MS = 2000

const reportedLine = ({ usesAverage, kg, firstYear, year }) => (usesAverage
  ? `The landfill reported an average of ${number(kg)} kilograms of methane an hour to the EPA for ${firstYear} to ${year}.`
  : `The landfill reported ${number(kg)} kilograms of methane an hour to the EPA for ${year}.`)

function peopleLine(near) {
  if (!near) return null
  const schools = near.schools.length ? ` and ${count(near.schools.length, 'school')}` : ''
  return `About ${number(near.people)} people${schools} are within ${near.miles} miles of this landfill.`
}

function measuredLine({ days, daysChecked, seen }) {
  if (daysChecked === 1) return `On ${dayOf(days[0].date)}, the one day it was measured from the air or from space, it was leaking ${number(seen.kg)} kilograms an hour.`
  const most = days.reduce((a, b) => (b.kg > a.kg ? b : a))
  return `On the ${daysChecked} days it was measured from the air or from space, it averaged ${number(seen.kg)}. The highest day was ${dayOf(most.date)}, at ${number(most.kg)}.`
}

/** Where to start looking, when most measured days point at one place. */
const startLine = (leak) => (leak ? `Please start near ${leak.lat.toFixed(4)}, ${leak.lon.toFixed(4)}. On ${leak.days} of the ${leak.of} measured days that show where the gas began, it began within ${leak.metres} meters of that spot.` : null)

/** A polite letter that asks for an inspection and does not accuse anyone. */
export function letterText(landfill, near, today, office = null, leak = null) {
  const state = stateName(landfill.state)
  return [
    today, `To the ${office?.office ?? `${state} environmental agency`}:`,
    `I am writing to ask for a methane inspection at ${landfill.name} in ${landfill.city}, ${state}.`,
    'Please tell me when the site was last checked for methane leaks, what was found, and whether you will inspect it.',
    `${reportedLine(landfill.reported)} ${measuredLine(landfill)}`,
    choiceLine(landfill), startLine(leak), peopleLine(near),
    'These measurements are snapshots, so they do not prove the report is wrong. They do raise a question that an inspection could answer.',
    'The measurements are public at carbonmapper.org. The reports are public at epa.gov/ghgreporting.',
    'Thank you,\n[Your name]\n[Your address]',
  ].filter(Boolean).join('\n\n')
}

/** The real office that takes complaints in this state, with its page and phone. */
function sendTo(office) {
  if (!office) return null
  const phone = office.phone ? el('a', { href: `tel:+${office.phone.replace(/\D/g, '')}` }, office.phone) : null
  return el('div', { class: 'send-to' }, el('b', {}, office.office), el('a', { href: office.page, target: '_blank', rel: 'noreferrer' }, office.what), phone)
}

export function openLetter({ landfill, near, office, leak = null }) {
  const text = el('textarea', { 'aria-label': 'Your letter', spellcheck: 'false' })
  text.value = letterText(landfill, near, new Date().toLocaleDateString('en-US', { dateStyle: 'long' }), office, leak)
  const copy = el('button', { type: 'button', class: 'pill strong' }, 'Copy')
  const print = el('button', { type: 'button', class: 'pill' }, 'Print')
  const flyer = el('button', { type: 'button', class: 'pill' }, 'Flyer for neighbors')
  const close = el('button', { type: 'button', class: 'pill' }, 'Close')
  const panel = openPanel(el('div', { class: 'letter' }, el('h3', {}, 'Ask for an inspection'), sendTo(office), text, el('div', { class: 'choices' }, copy, print, flyer, close)), 'Letter asking for an inspection')
  copy.focus()
  copy.addEventListener('click', async () => {
    const isCopied = await navigator.clipboard.writeText(text.value).then(() => true, () => false)
    if (!isCopied) text.select()
    copy.textContent = isCopied ? 'Copied' : 'Press Cmd or Ctrl + C'
    setTimeout(() => { copy.textContent = 'Copy' }, COPIED_MS)
  })
  print.addEventListener('click', () => window.print())
  close.addEventListener('click', () => panel.close())
  flyer.addEventListener('click', () => {
    panel.close()
    openFlyer({ landfill, near, office })
  })
}
