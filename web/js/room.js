/** How much of the map the words cover, so the camera can keep the landfill in what is left. */
export const WIDE_SCREEN = 900
const NOTHING = { top: 0, left: 0, right: 0, bottom: 0 }
/** Used on the way to a landfill, before its words are on the page. */
const USUAL = { height: 0.34, width: 0.3 }

const sizeOf = (selector) => {
  const piece = document.querySelector(selector)
  return { height: piece?.offsetHeight ?? 0, width: piece?.offsetWidth ?? 0, left: piece?.offsetLeft ?? 0 }
}
/** On wide screens the words are a card on the left, with the same space on both sides of it. */
function cardSide() {
  const { width, left } = sizeOf('.dock')
  return width ? width + left * 2 : Math.round(window.innerWidth * USUAL.width)
}
const isWide = () => window.innerWidth > WIDE_SCREEN
/** Name tags stick up, so the demo keeps this much of the top free. */
const DEMO_TOP = 0.09
/** The demo hides the app's own words and puts bigger ones over the map. "0.4 0" means they cover the left 40%, and nothing at the bottom. */
export function demoRoom() {
  const asked = globalThis.document?.body?.dataset?.bare
  if (!asked) return null
  const [left, bottom] = asked.split(' ').map(Number)
  return { ...NOTHING, top: Math.round(window.innerHeight * DEMO_TOP), left: Math.round(window.innerWidth * left), bottom: Math.round(window.innerHeight * bottom) }
}

/** Everything the words, the search and the buttons cover, on each side of the screen. */
export function roomTaken() {
  const demo = demoRoom()
  if (demo) return demo
  const top = sizeOf('.top').height
  if (!isWide()) return { ...NOTHING, top, bottom: sizeOf('.dock').height || Math.round(window.innerHeight * USUAL.height) }
  return { ...NOTHING, top, left: cardSide(), bottom: sizeOf('.names').height + sizeOf('.dock').left }
}
/** Only the card. Used where the camera stands on an exact spot, so nothing may push it up or down. */
export const cardOnly = () => (demoRoom() ? { ...NOTHING, left: demoRoom().left } : isWide() ? { ...NOTHING, left: cardSide() } : NOTHING)
