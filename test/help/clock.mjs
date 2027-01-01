import { lend } from './page.mjs'

const FRAME_MS = 100

/** Lets everything that is already on its way finish. */
export const settle = () => new Promise((done) => setImmediate(done))

/** Waits become instant, for code that pauses before trying again. */
export const noWaiting = (t) => t.mock.method(globalThis, 'setTimeout', (job) => setImmediate(job))

/** A clock the test moves by hand. Drawing frames, timers and performance.now all follow it. */
export function fakeClock(t) {
  let [now, waiting] = [0, []]
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(performance, 'now', () => now)
  lend(t, 'requestAnimationFrame', (draw) => { waiting = [...waiting, draw] })
  function frame(ms) {
    const due = waiting
    waiting = []
    now += ms
    due.forEach((draw) => draw(now))
    t.mock.timers.tick(ms)
    return settle()
  }
  return {
    /** Lets some time go by, one frame at a time. */
    async pass(ms, frameMs = FRAME_MS) {
      for (let left = ms; left > 0; left -= frameMs) await frame(Math.min(left, frameMs))
    },
    isDrawing: () => waiting.length > 0,
  }
}
