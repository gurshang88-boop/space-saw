/** A stand-in for the 3D world. It draws nothing, and remembers what it was asked to do. */
const AT_ONCE = 1e9

export function fakeWorld() {
  const did = []
  const note = (name, answer) => (...about) => {
    did.push([name, ...about])
    return answer
  }
  const parts = (names, prefix) => Object.fromEntries(names.map((name) => [name, note(`${prefix}.${name}`)]))
  return {
    did,
    /** Every call to this, oldest first. */
    calls: (name) => did.filter(([other]) => other === name).map(([, ...about]) => about),
    map: {},
    reveal: note('reveal'), blow: note('blow'), route: note('route'), setNight: note('setNight'),
    groundAt: () => 100,
    gas: parts(['setShare', 'show', 'clear'], 'gas'),
    neighborhood: parts(['show', 'clear'], 'neighborhood'),
    puff: parts(['start', 'moveTo', 'stop'], 'puff'),
    paint: parts(['show', 'fill', 'set', 'hide'], 'paint'), shapes: parts(['show', 'grow', 'clear'], 'shapes'),
    cut: { ...parts(['set', 'stop'], 'cut'), start: note('cut.start', { bearing: 90, zoom: 15, center: [0, 0] }) },
    camera: { ...parts(['fit', 'back', 'wide', 'aimAt', 'toSchool', 'toCut'], 'camera'), around: note('camera.around', Promise.resolve(true)), room: () => ({ width: 1440, height: 580 }), lend: async (first) => {
      did.push(['camera.lend', first])
      return { look: note('camera.look') }
    } },
  }
}

/** Frames that jump far ahead in time, so a flight that takes seconds is over in two. */
export function fastFrames() {
  let time = performance.now()
  return (step) => setTimeout(() => step((time += AT_ONCE)), 0)
}
