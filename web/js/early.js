import { firstPieces, flightPieces } from './pieces.js'

/**
 * Loads map pieces before anyone gets there, so the ground is never empty. The browser keeps them, and the map then finds them right away.
 * This is only a head start. If a piece fails here, the map asks for it again by itself, so nothing is lost.
 */
const AT_ONCE = 14
/** Someone on a slow or paid connection should not load places they may never visit. */
export const isCareful = (connection) => Boolean(connection?.saveData) || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType)

export function createEarly({ load = (address) => fetch(address, { priority: 'low' }), atOnce = AT_ONCE } = {}) {
  const asked = new Map()
  let waiting = []
  let busy = 0

  function next() {
    while (busy < atOnce && waiting.length) {
      const { address, done } = waiting[0]
      waiting = waiting.slice(1)
      busy += 1
      load(address).then((answer) => answer.arrayBuffer()).catch(() => null).then(() => {
        busy -= 1
        done()
        next()
      })
    }
  }
  /** Puts pieces at the front of the line. Each one is only ever asked for once. */
  function add(addresses) {
    const fresh = addresses.filter((address) => !asked.has(address)).map((address) => {
      let done = null
      asked.set(address, new Promise((finish) => { done = finish }))
      return { address, done }
    })
    const wanted = new Set(addresses)
    waiting = [...waiting.filter(({ address }) => wanted.has(address)), ...fresh, ...waiting.filter(({ address }) => !wanted.has(address))]
    next()
  }
  return {
    /** Just enough to land on. For places someone might pick. */
    maybe: (landfill) => add(firstPieces(landfill)),
    /** Everything the flight needs. For the place someone did pick. */
    surely: (landfill) => add(flightPieces(landfill)),
    /** Waits for the ground to land on, but never longer than this. */
    ready: (landfill, most) => Promise.race([Promise.all(firstPieces(landfill).map((address) => asked.get(address))), new Promise((done) => setTimeout(done, most))]),
  }
}
