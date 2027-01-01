/** Runs a number up from zero, so eyes land on it. */
const COUNT_MS = 1100
const ease = (t) => 1 - (1 - t) ** 4

/** value is text, or { to, format } to count up. */
export function countUp(node, value, isStill) {
  if (typeof value === 'string') { node.textContent = value; return }
  const { to, format } = value
  if (isStill) { node.textContent = format(to); return }
  node.textContent = format(0)
  let start = null
  function step(now) {
    start ??= now
    if (start !== now && !node.isConnected) return
    const share = Math.min(1, (now - start) / COUNT_MS)
    node.textContent = format(to * ease(share))
    if (share < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
