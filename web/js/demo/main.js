import { loadHealth, loadLeaks, loadNext, loadOthers, loadTrashTest, loadWorld } from '../api.js'
import { createBar } from './bar.js'
import { createDriver } from './driver.js'
import { createHand } from './hand.js'
import { createLive } from './live.js'
import { PARTS, makeMoments } from './moments.js'
import { STOPPED, createRun } from './run.js'
import { createStage } from './stage.js'

/** The demo: a list of moments, each one steering the real app, with a live part anyone can take over. */
const SORRY_MS = 1500
const TITLE_MS = 1500
/** A title waits this long at most for the flight behind it. */
const LONGEST_TITLE_MS = 7000
const STEP_KEYS = { ' ': 1, ArrowRight: 1, ArrowLeft: -1 }
const frame = document.querySelector('#app')
const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const frameReady = () => new Promise((done) => {
  if (frame.contentWindow?.spaceSaw) { done(); return }
  const wait = setInterval(() => {
    if (!frame.contentWindow?.spaceSaw) return
    clearInterval(wait)
    done()
  }, 50)
})

/** How far through its own part a moment is. */
function shareOf(moments, at) {
  const mine = moments.map((m, i) => ({ ...m, i })).filter((m) => m.part === moments[at].part)
  return (mine.findIndex((m) => m.i === at) + 1) / mine.length
}

/** Shows the name of a part while the app gets ready behind it, then flies through the letters. */
const titleFor = (stage, driver) => async (name, work = async () => {}) => {
  const page = stage.title(name)
  await Promise.all([driver.wait(TITLE_MS), Promise.race([work(), driver.wait(LONGEST_TITLE_MS)])])
  await driver.wait(page.open() / 2)
}

function createShow({ moments, bar, live, hand, stage }) {
  let [at, run, isLive, isPlaying, isFinished] = [0, createRun(), false, false, false]

  function setPlaying(isOn) {
    isPlaying = isOn
    bar.setPlaying(isOn)
  }
  async function play(next) {
    run.stop()
    hand.hide()
    run = createRun()
    const mine = run
    // Going on by itself keeps the last picture up until the next one is ready. Jumping starts clean.
    if (next !== at + 1 || !isFinished) stage.clear()
    at = next
    isFinished = false
    setPlaying(true)
    bar.mark(moments[at].part, shareOf(moments, at))
    const driver = createDriver({ frame, hand, run: mine })
    try {
      await moments[at].play({ ...driver, say: stage.say, setFigure: stage.setFigure, cover: stage.cover, look: stage.look, title: titleFor(stage, driver), isStill })
    } catch (error) {
      if (error === STOPPED) return
      // One slow server must never leave the demo stuck in front of people.
      document.querySelector('#problem').textContent = error.message
      await new Promise((done) => setTimeout(done, SORRY_MS))
      document.querySelector('#problem').textContent = ''
    }
    if (mine !== run) return
    isFinished = true
    if (at + 1 < moments.length) play(at + 1)
    else {
      // The demo ends with a city box waiting for whoever is there.
      frame.contentWindow.spaceSaw.home()
      setLive(true)
    }
  }
  function pause() {
    run.stop()
    run = createRun()
    hand.hide()
    setPlaying(false)
  }
  function setLive(isOn) {
    isLive = isOn
    document.body.toggleAttribute('data-live', isOn)
    live.show(isOn)
    if (!isOn) { play(isFinished ? 0 : at); return }
    pause()
    stage.clear()
    stage.look('live')
    // A letter or flyer the demo left open would be in the way.
    frame.contentDocument.querySelectorAll('dialog[open]').forEach((panel) => panel.close())
    frame.focus()
  }
  return {
    play, pause, setLive,
    isLive: () => isLive,
    at: () => at,
    step: (by) => play(Math.min(moments.length - 1, Math.max(0, at + by))),
    toggle: () => (isPlaying ? pause() : play(at)),
    toPart: (part) => play(moments.findIndex((m) => m.part === part)),
  }
}

function listen(show) {
  const isTyping = (event) => ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && event.target.type !== 'range'
  function onKey(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || !event.isTrusted) return
    if (event.key.toLowerCase() === 'l' && !isTyping(event)) { show.setLive(!show.isLive()); return }
    if (show.isLive() || !STEP_KEYS[event.key]) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) show.step(STEP_KEYS[event.key])
  }
  ;[window, frame.contentWindow].forEach((place) => place.addEventListener('keydown', onKey, true))
  // The moment someone takes hold of the app, it is theirs.
  frame.contentWindow.addEventListener('pointerdown', (event) => { if (event.isTrusted && !show.isLive()) show.pause() }, true)
}

async function start() {
  const [world, health, next, unmeasured, leaks, trash] = await Promise.all([loadWorld(), loadHealth(), loadNext().catch(() => null), loadOthers().catch(() => []), loadLeaks(), loadTrashTest(), frameReady()])
  const moments = makeMoments({ ...world, health, next, unmeasured, leaks, trash })
  const hand = createHand({ frame, isStill })
  const stage = createStage({ frame, isStill })
  let show = null
  const bar = createBar({ parts: PARTS, onPart: (part) => show.toPart(part), onPlay: () => show.toggle(), onLive: () => show.setLive(true) })
  const live = createLive({ frame, onBack: () => show.setLive(false) })
  document.body.append(...stage.elements, bar.element, live.element)
  show = createShow({ moments, bar, live, hand, stage })
  listen(show)
  window.spaceSawDemo = { ...show, moments }
  show.play(0)
}

start().catch((error) => { document.querySelector('#problem').textContent = error.message })
