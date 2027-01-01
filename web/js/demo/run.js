/** One playing of one moment. Once it is stopped, everything it was still waiting for gives up. */
const POLL_MS = 60
const LONGEST_MS = 25_000
export const STOPPED = Symbol('stopped')
const nextFrame = () => new Promise((done) => requestAnimationFrame(done))
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

export function createRun() {
  let isOver = false
  function check() {
    if (isOver) throw STOPPED
  }
  return {
    stop: () => { isOver = true },
    check,
    async wait(ms) {
      check()
      await pause(ms)
      check()
    },
    /** Waits until a test finds something, and hands it back. */
    async until(test, most = LONGEST_MS) {
      const end = performance.now() + most
      for (;;) {
        check()
        const found = test()
        if (found) return found
        if (performance.now() > end) throw new Error('The app took too long to answer.')
        await pause(POLL_MS)
      }
    },
    /** Runs on every frame until it returns true, so words can move together with the app. */
    async follow(step) {
      for (;;) {
        check()
        if (step()) return
        await nextFrame()
      }
    },
  }
}
