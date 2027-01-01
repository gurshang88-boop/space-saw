import { loadHealth, loadLeaks, loadNear, loadOffices, loadWind } from './api.js'
import { el } from './build.js'
import { amountView } from './amount-view.js'
import { pastChecks } from './checks.js'
import { insideView } from './inside.js'
import { laterView } from './later-view.js'
import { leakView } from './leak-view.js'
import { openLetter } from './letter.js'
import { openFacts } from './panel.js'
import { openReport, pictureOf } from './report.js'
import { rideView } from './ride.js'
import { schoolView } from './school-view.js'
import { fixTab } from './tab-fix.js'
import { gasTab } from './tab-gas.js'
import { whyTab } from './tab-why.js'
import { windTab } from './tab-wind.js'
import { tell } from './tell.js'
import { trashView } from './trash-view.js'
import { yearView } from './year-view.js'
import { checkIt } from './sources.js'
import { factGroups, milesLabel } from './words.js'

const GAS_IN_MS = 700
/** The four big buttons, in order. */
const SCREENS = [gasTab, windTab, whyTab, fixTab]
const [SEE, REACHES, WHY, FIX] = [0, 1, 2, 3]
/** Screens that show the whole neighborhood, with its school pins and ring. */
const WITH_NEIGHBORS = new Set([REACHES, WHY])

/** Loads something once, and lets people try again if it fails. */
function once(load) {
  let work = null
  return () => {
    work ??= load().catch((error) => {
      work = null
      throw error
    })
    return work
  }
}

function linkButton(label, onClick) {
  const button = el('button', { type: 'button', class: 'link' }, label)
  button.addEventListener('click', onClick)
  return button
}

/** Someone's own landfill may never have been measured. This says so, and goes there. */
const closerLine = (town, { landfill, miles }, onCloser) => el('span', { class: 'closer' }, `Closer to ${town.name}: ${landfill.name}, ${milesLabel(miles)}. No public measurement yet. `, linkButton('See it', onCloser))

/** Everything on screen at one landfill: a headline, one strip of controls, and four big buttons. */
export function landfillView({ landfill, summary, town, world, isStill, onProblem, closer = null, onCloser, onList }) {
  const [big, small] = [el('h2'), el('p')]
  const words = el('div', { class: 'words', 'aria-live': 'polite' }, big, small)
  const strip = el('div', { class: 'strip' })
  const near = once(() => loadNear(landfill))
  /** What is open now, and anything it opened on top of itself: the inside, the ride, a school or past inspections. */
  let [open, extra, isRevealed] = [null, null, false]

  const ctx = {
    landfill, town, world, isStill, onProblem, near, closer: closer && closerLine(town, closer, onCloser), leak: () => loadLeaks().then(({ spots }) => spots[landfill.id] ?? null, () => null), health: () => loadHealth().then(({ landfills }) => landfills[landfill.id] ?? null, () => null), wind: once(() => loadWind(landfill)),
    /** One big line, one small one, and links to check both. */
    say(headline, detail = '', ...links) {
      big.replaceChildren(headline)
      big.classList.toggle('plain', typeof headline === 'string')
      small.replaceChildren(detail, ...(links.length ? [checkIt(landfill, ...links)] : []))
    },
    strip: (...parts) => strip.replaceChildren(...parts.filter(Boolean)),
    showGas: (night) => tabs[SEE].showAll(night),
    setAmount: (kg) => tabs[SEE].setAmount(kg),
    cutOpen() {
      tell('cut')
      return openExtra(SEE, 'inside', (onBack) => insideView(ctx, onBack))
    },
    rideWind(wind) {
      tell('ride')
      return openExtra(REACHES, 'ride', (onBack, isOpen) => rideView(ctx, wind, { onBack, isOpen, onSchool: toSchool }))
    },
    findLeak: async () => {
      const spot = await ctx.leak()
      return spot && view.isConnected ? openExtra(SEE, 'leak', (onBack) => leakView(ctx, spot, onBack)) : null
    },
    findTrash: () => openExtra(SEE, 'trash', (onBack) => trashView(ctx, onBack)),
    playYear: () => openExtra(REACHES, 'year', (onBack) => yearView(ctx, onBack)),
    async gasAt(school) {
      const { schools } = await near().catch(() => ({ schools: [school] }))
      return openExtra(REACHES, 'amount', (onBack) => amountView(ctx, { school, schools }, onBack))
    },
    nowOrLater: () => openExtra(FIX, 'later', (onBack) => laterView(ctx, onBack)),
    /** True while this is still the screen on top. */
    isExtra: (name) => extra?.name === name,
    pastChecks: () => openExtra(FIX, 'checks', (onBack) => pastChecks(ctx, onBack)),
    toSchool: (school) => toSchool(school), askForInspection, onList,
    onFixed: () => world.camera.fit(),
    onReveal() {
      isRevealed = true
      world.camera.fit()
      tell('gas')
    },
  }
  const tabs = SCREENS.map((make) => {
    const tab = make({ ...ctx, isOpen: () => open === tab && !extra })
    return tab
  })
  const buttons = tabs.map((tab, at) => {
    const button = el('button', { type: 'button', 'aria-pressed': 'false' }, tab.name)
    button.addEventListener('click', () => go(at))
    return button
  })

  /** Closes whatever is open and lights up the right button. */
  function turnTo(at, name) {
    const isBack = open !== null
    ;[extra, open].forEach((part) => part?.close())
    ;[extra, open] = [null, tabs[at]]
    if (!WITH_NEIGHBORS.has(at)) world.neighborhood.clear()
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === at)))
    view.dataset.tab = name
    return isBack
  }
  async function run(part, isBack) {
    try {
      await part.open(isBack)
      // At a school the camera stands on a spot of its own, so the words do not push it around.
      if ((extra ?? open) === part && part.name !== 'school') world.camera.fit()
    } catch (error) {
      onProblem(error.message)
      if (view.isConnected && (extra ?? open) === part) ctx.say('That did not load', 'Try again in a moment.')
    }
  }
  const go = (at) => {
    const isBack = turnTo(at, tabs[at].id)
    return run(tabs[at], isBack)
  }
  function openExtra(at, name, make) {
    turnTo(at, name)
    const mine = { name, ...make(() => go(at), () => extra === mine) }
    extra = mine
    return run(mine, true)
  }
  async function toSchool(school, ride = null) {
    tell('school')
    const { schools } = await near().catch(() => ({ schools: [school] }))
    return openExtra(REACHES, 'school', (onBack) => schoolView(ctx, { school, schools, ride }, onBack))
  }

  /** The report always has the gas in its picture, even if nobody has held the button yet. */
  async function showForPicture() {
    const isHidden = tabs[SEE].amount() < 1
    await tabs[SEE].showAll(0)
    if ((isHidden && open === tabs[SEE]) || extra?.name === 'inside') go(SEE)
    if (isHidden) await new Promise((done) => setTimeout(done, GAS_IN_MS))
  }

  async function askForInspection() {
    const [nearby, offices, leak] = await Promise.all([near().catch(() => null), loadOffices().catch(() => ({})), ctx.leak()])
    if (!view.isConnected) return
    openLetter({ landfill, near: nearby, office: offices[landfill.state] ?? null, leak })
    tell('letter')
  }

  const papers = el('span', { class: 'papers' },
    linkButton('Write a letter', askForInspection),
    linkButton('Print a report', async () => {
      const [nearby, health] = await Promise.all([near().catch(() => null), ctx.health(), showForPicture()])
      const picture = await pictureOf(world.map)
      // Taking the picture can take a moment. Someone may have gone somewhere else by then.
      if (view.isConnected) openReport({ landfill, near: nearby, health, picture })
    }),
    linkButton('About the data', () => openFacts(landfill.name, factGroups(landfill, summary))))
  const view = el('section', { class: 'dock' }, words, strip, el('nav', { class: 'tabs', 'aria-label': 'Views' }, el('span', { class: 'names' }, buttons), papers))
  return {
    element: view, go, toSchool, near,
    show: { leak: ctx.findLeak, trash: ctx.findTrash, year: ctx.playYear, amount: ctx.gasAt, later: ctx.nowOrLater },
    tab: (id) => tabs.find((tab) => tab.id === id),
    isRevealed: () => isRevealed,
    /** What is open on top of a screen, or null. Its look() puts the camera back where that needs it. */
    extra: () => extra,
    /** Forgets the open tab too, so anything still loading for it is never drawn. */
    leave() {
      ;[extra, open].forEach((part) => part?.close())
      ;[extra, open] = [null, null]
    },
  }
}
