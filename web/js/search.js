import { el } from './build.js'
import { findPlaces } from './api.js'

const WAIT_MS = 90
const LABEL = 'City or ZIP code'
const label = ({ name, state }) => (state ? `${name}, ${state}` : name)

/** The city box with suggestions. */
export function searchBox({ onPick, onProblem, onMaybe = () => {}, id = 'town' }) {
  let places = []
  let chosen = 0
  let timer = null
  let asked = 0
  /** What was typed when the list on screen was made. */
  let listFor = ''
  const list = el('ul', { id: `${id}-places`, role: 'listbox', hidden: '' })
  const input = el('input', { type: 'text', id, placeholder: LABEL, 'aria-label': LABEL, autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-controls': `${id}-places`, 'aria-expanded': 'false' })

  function draw() {
    list.replaceChildren(...places.map((place, i) => el('li', { role: 'option', id: `${id}-place-${i}`, 'aria-selected': String(i === chosen) }, label(place))))
    list.toggleAttribute('hidden', !places.length)
    input.setAttribute('aria-expanded', String(places.length > 0))
    if (places.length) input.setAttribute('aria-activedescendant', `${id}-place-${chosen}`)
    else input.removeAttribute('aria-activedescendant')
  }
  async function look() {
    const [mine, typed] = [++asked, input.value]
    try {
      const found = await findPlaces(typed)
      if (mine !== asked) return
      ;[places, chosen, listFor] = [found, 0, typed]
      draw()
      if (places.length) onMaybe(places[0])
    } catch (error) {
      onProblem(error.message)
    }
  }
  /** Goes in the list and not in the corner, so it never covers what was typed. */
  function sayNone(typed) {
    if (!typed) return
    list.replaceChildren(el('li', { class: 'none' }, `Nothing here is called "${typed}". Try a ZIP code.`))
    list.removeAttribute('hidden')
  }
  /** Closes the list, and ignores any answer still on its way. */
  function putAway() {
    clearTimeout(timer)
    asked += 1
    places = []
    draw()
  }
  function pick(place) {
    putAway()
    input.value = ''
    input.blur()
    onPick(place)
  }

  input.addEventListener('input', () => {
    clearTimeout(timer)
    timer = setTimeout(look, WAIT_MS)
  })
  input.addEventListener('blur', putAway)
  input.addEventListener('keydown', async (event) => {
    if (event.key === 'Escape') {
      // Only the list goes away. Without this, the same press would also leave the landfill.
      event.stopPropagation()
      input.blur()
      return putAway()
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!places.length || listFor !== input.value) { clearTimeout(timer); await look() }
      return places.length ? pick(places[chosen]) : sayNone(input.value.trim())
    }
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!move || !places.length) return undefined
    event.preventDefault()
    chosen = (chosen + move + places.length) % places.length
    return draw()
  })
  list.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    const at = [...list.children].indexOf(event.target.closest('li'))
    if (places[at]) pick(places[at])
  })
  return { element: el('div', { class: 'search' }, input, list), input, pick }
}
