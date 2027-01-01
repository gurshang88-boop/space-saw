/** Moves one number smoothly, like how dark the map is. */
const FADE_MS = 420
/** Smaller steps than this come from something that already moves frame by frame, like holding a button. */
const SMALL_STEP = 0.12
const ease = (t) => t * t * (3 - 2 * t)

/**
 * The map library can fade colors by itself, but it only repaints the ground when the fade starts.
 * Some pieces then stay stuck halfway. Setting every step ourselves repaints the ground each time.
 */
export function createFader(set, { isStill = false } = {}) {
  let [now, trip] = [0, 0]
  const put = (value) => {
    now = value
    set(value)
  }
  return {
    to(goal) {
      const mine = ++trip
      const from = now
      if (isStill || Math.abs(goal - from) < SMALL_STEP) return put(goal)
      let began = null
      function step(time) {
        if (mine !== trip) return
        began ??= time
        const share = Math.min(1, (time - began) / FADE_MS)
        put(from + (goal - from) * ease(share))
        if (share < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
      return undefined
    },
  }
}
