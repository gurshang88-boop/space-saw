const HOLD_MS = 2600
const LET_GO_SPEED = 1.8
const HOLD_KEYS = [' ', 'Enter']

/** How full the bar is after some time passes: fills while held, drains faster once let go. */
export const nextAmount = (amount, isHeld, passedMs) => Math.min(1, Math.max(0, amount + (isHeld ? 1 : -LET_GO_SPEED) * (passedMs / HOLD_MS)))

/** Listens for every way to hold a button: mouse, finger, keyboard, and screen readers, which can only click. */
function listen(button, hold, release) {
  button.addEventListener('pointerdown', (event) => {
    hold()
    button.setPointerCapture(event.pointerId)
  })
  ;['pointerup', 'pointercancel', 'blur', 'keyup'].forEach((kind) => button.addEventListener(kind, release))
  button.addEventListener('contextmenu', (event) => event.preventDefault())
  button.addEventListener('keydown', (event) => {
    if (!HOLD_KEYS.includes(event.key)) return
    event.preventDefault()
    if (!event.repeat) hold()
  })
  button.addEventListener('click', (event) => { if (event.detail === 0) hold() })
}

/** Calls onChange with 0 to 1 as the bar fills, onLetGo if released early, and onDone once when full. */
export function makeHoldable(button, { isStill, onChange, onLetGo, onDone }) {
  let isHeld = false
  let amount = 0
  let before = 0
  let isRunning = false
  let isOver = false

  function step(now) {
    if (isOver) return undefined
    amount = nextAmount(amount, isHeld, now - before)
    before = now
    onChange(amount)
    if (amount >= 1) return onDone()
    isRunning = isHeld || amount > 0
    return isRunning ? requestAnimationFrame(step) : undefined
  }
  function hold() {
    if (isOver || button.disabled || amount >= 1) return
    isHeld = true
    if (isStill) amount = 1
    if (isRunning) return
    isRunning = true
    before = performance.now()
    requestAnimationFrame(step)
  }
  function release() {
    if (isHeld && amount < 1) onLetGo()
    isHeld = false
  }
  listen(button, hold, release)
  /** Someone went to another tab. Whatever was still moving stops, and says nothing more. */
  const stop = () => { isOver = true }
  return { hold, stop, amount: () => amount }
}
