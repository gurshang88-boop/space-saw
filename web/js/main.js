import { loadNext, loadOffices, loadOthers, loadPast, loadWorld } from './api.js'
import { el } from './build.js'
import { guessView, openAsk } from './guess.js'
import { landfillView } from './landfill.js'
import { nextView } from './next.js'
import { pastView } from './past.js'
import { startView } from './start.js'
import { tell } from './tell.js'
import { topBar, viewButtons } from './top-bar.js'
import { awayLines, closerOne, isTooFar, nearestLandfill, placeLine } from './words.js'
import { createWorld } from './world.js'

const page = document.querySelector('#page')
const status = document.querySelector('#status')
const isFramed = new URLSearchParams(window.location.search).has('frame')
const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const SAY_MS = 6000
/** Leaning less than this many degrees counts as looking straight down. */
const FLAT = 5
/** How many on the first list start loading before anyone picks one. */
const LIKELY = 4
const PAST = 'past'
const NEXT = 'next'
const GUESS = 'guess-'
const NEXT_PLACE = { lon: -96, bearing: 0 }
const PAST_PLACE = { lon: -112, bearing: 0 }
const NO_3D = 'This needs a browser that can draw in 3D. Try the newest Chrome, Safari, Edge or Firefox.'
let quiet = null

function say(message) {
  clearTimeout(quiet)
  status.textContent = message
  quiet = setTimeout(() => { status.textContent = '' }, SAY_MS)
}
const isTyping = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) && document.activeElement.type !== 'range'
/** Inside the demo the app moves by itself, so it leaves the browser's back button alone. */
function setAddress(hash) {
  if (window.location.hash === hash) return
  const address = hash || `${window.location.pathname}${window.location.search}`
  if (isFramed) window.history.replaceState(null, '', address)
  else window.history.pushState(null, '', address)
}

async function start() {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error(NO_3D)
  // The list of guesses is an extra. Without it, everything else still works and its button is left out.
  const [{ landfills, summary }, hasNext] = await Promise.all([loadWorld(), loadNext().then(() => true, () => false)])
  const byId = new Map(landfills.map((l) => [l.id, l]))
  let screen = null
  const world = createWorld({ container: 'world', landfills, isStill, onPick: (id) => visit(byId.get(id)), onProblem: say })
  const bar = topBar({ onHome: home, onTown, onProblem: say })
  const isWide = () => ['wind', 'why', 'ride'].includes(screen?.element.dataset.tab)
  const buttons = viewButtons({
    onAbove: () => screen && world.camera.above(screen.landfill, isWide()),
    on3D() {
      const extra = screen?.extra?.()
      if (extra?.look) return extra.look()
      return screen && (isWide() ? world.camera.wide(screen.landfill) : world.camera.back(screen.landfill))
    },
    onZoom: (steps) => world.camera.zoomBy(steps),
  })
  document.body.append(bar.element, buttons.element)
  world.map.on('moveend', () => buttons.set(world.map.getPitch() < FLAT))
  await world.ready

  /** Leaves whatever is open, so nothing keeps playing in the background. */
  function leave() {
    world.pick(null)
    screen?.leave?.()
    screen = null
    buttons.show(false)
    buttons.set(false)
  }
  const flying = (title, line = '') => page.replaceChildren(el('section', { class: 'dock flying' }, el('div', { class: 'words' }, el('h2', { class: 'plain' }, title), el('p', {}, line))))

  async function visit(landfill, town = null, miles = 0, closer = null) {
    leave()
    world.surely(landfill)
    setAddress(`#${landfill.id}`)
    world.clear()
    document.body.dataset.at = 'landfill'
    bar.show(landfill.name, placeLine(landfill, town, miles))
    const view = landfillView({ landfill, summary, town, world, isStill, onProblem: say, onList: home, closer, onCloser: () => visitGuess(closer.landfill, { town, miles: closer.miles, onMeasured: () => visit(landfill) }) })
    if (town) {
      flying(town.name)
      if (!(await world.camera.toTown(town))) return null
      flying(...awayLines(miles))
    } else flying(landfill.name)
    if (!(await world.toLandfill(landfill))) return null
    screen = { ...view, landfill }
    page.replaceChildren(view.element)
    buttons.show(true)
    view.go(0)
    return screen
  }
  async function onTown(town) {
    const { landfill, miles } = nearestLandfill(town, landfills)
    const closer = closerOne(town, miles, await loadOthers().catch(() => []))
    const goClose = closer && isTooFar(miles)
    const arrived = goClose ? await visitGuess(closer.landfill, { town, miles: closer.miles, onMeasured: () => visit(landfill) }) : await visit(landfill, town, miles, closer)
    if (arrived) tell('town')
    return arrived
  }
  /** Pointing at a landfill rings its dot, and starts loading the ground there. */
  function point(landfill) {
    world.pick(landfill?.id ?? null)
    if (landfill) world.maybe(landfill)
  }
  const maybeTown = (town) => world.maybe(nearestLandfill(town, landfills).landfill)
  /** Once the Earth is up and nothing else is loading, the first few on the list get a head start. */
  async function loadAheadLater() {
    await world.map.once('idle')
    if (document.body.dataset.at === 'home') summary.inspect.slice(0, LIKELY).forEach(({ id }) => world.maybe(byId.get(id)))
  }
  function home() {
    leave()
    setAddress('')
    bar.hide()
    document.body.dataset.at = 'home'
    page.replaceChildren(startView({ isFramed, onMaybeTown: maybeTown, landfills, summary, onProblem: say, onLandfill: (landfill) => visit(landfill), onTown, onPast: showPast, onNext: hasNext ? showNext : null, onPoint: point }))
    loadAheadLater()
    return world.home()
  }
  async function showPast() {
    leave()
    setAddress(`#${PAST}`)
    bar.show('Past test', 'Biggest gaps, using only data that was public each month')
    document.body.dataset.at = 'past'
    try {
      const past = await loadPast()
      // Someone may have gone somewhere else while this was loading.
      if (window.location.hash !== `#${PAST}`) return null
      const view = pastView({ past, onVisit: (id) => visit(byId.get(id)) })
      screen = { ...view, leave: view.stop }
      page.replaceChildren(view.element)
      world.face(PAST_PLACE)
      world.pick(view.followed)
      return screen
    } catch (error) {
      say(error.message)
      return home()
    }
  }
  /** Landfills nobody has measured yet, with the ones worth measuring first on top. */
  async function showNext() {
    leave()
    setAddress(`#${NEXT}`)
    bar.show('Where to measure next', 'Landfills with no public measurement we could find')
    document.body.dataset.at = 'past'
    try {
      const [next, others] = await Promise.all([loadNext(), loadOthers().catch(() => [])])
      if (window.location.hash !== `#${NEXT}`) return null
      let shown = next.landfills
      const view = nextView({
        next, others, second: summary.secondSatellite ?? null, onVisit: visitGuess, onPoint: (landfill) => world.pick(landfill?.id ?? null),
        onList(landfills) {
          shown = landfills
          world.showGuesses(landfills)
        },
      })
      screen = { ...view, next }
      page.replaceChildren(view.element)
      world.face(NEXT_PLACE)
      // Turning the Earth clears it, so the dots go on last.
      world.showGuesses(shown)
      return screen
    } catch (error) {
      say(error.message)
      return home()
    }
  }
  async function visitGuess(landfill, { town = null, miles = 0, onMeasured = null } = {}) {
    leave()
    setAddress(`#${GUESS}${landfill.id}`)
    world.clear()
    document.body.dataset.at = 'landfill'
    bar.show(landfill.name, placeLine(landfill, town, miles))
    flying(landfill.name)
    if (!(await world.toLandfill(landfill))) return null
    const view = guessView({ landfill, onMeasured, onAsk: async () => openAsk(landfill, (await loadOffices().catch(() => ({})))[landfill.state] ?? null) })
    screen = { ...view, landfill }
    page.replaceChildren(view.element)
    buttons.show(true)
    world.camera.fit()
    return screen
  }
  const guessAt = async (id) => (await loadOthers().catch(() => [])).find((l) => l.id === id)

  async function follow() {
    const hash = window.location.hash.slice(1)
    if (hash === PAST) return showPast()
    if (hash === NEXT) return showNext()
    const guess = hash.startsWith(GUESS) ? await guessAt(Number(hash.slice(GUESS.length))) : null
    if (guess) return visitGuess(guess)
    const landfill = byId.get(Number(hash))
    return landfill ? visit(landfill) : home()
  }
  window.addEventListener('hashchange', follow)
  window.addEventListener('popstate', follow)
  window.addEventListener('keydown', (event) => {
    if (isTyping() || document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'Escape' && document.body.dataset.at !== 'home') home()
    if (!screen?.go) return
    if (/^[1-4]$/.test(event.key)) screen.go(Number(event.key) - 1)
    if (event.key.toLowerCase() === 't') buttons.toggle()
  })
  // The demo runs this page in a frame and steers it from outside.
  window.spaceSaw = { home, visit: (id, ...rest) => visit(byId.get(id), ...rest), onTown, showPast, showNext, visitGuess, world, screen: () => screen, landfills, summary }
  window.dispatchEvent(new Event('space-saw-ready'))
  follow()
}

start().catch((error) => { status.textContent = error.message })
