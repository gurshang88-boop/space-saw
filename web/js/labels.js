/** Keeps school names from sitting on top of each other. The first ones in the list win, so the closest schools keep their names. */
const ROOM_PX = 4

const isApart = (a, b) => a.right + ROOM_PX < b.left || b.right + ROOM_PX < a.left || a.bottom + ROOM_PX < b.top || b.bottom + ROOM_PX < a.top

/** Which of these boxes fit without touching one that came before, or anything in taken. */
export const whichFit = (boxes, taken = []) => boxes.reduce(({ kept, fits }, box) => {
  const isFree = box.width > 0 && kept.every((other) => isApart(box, other))
  return { kept: isFree ? [...kept, box] : kept, fits: [...fits, isFree] }
}, { kept: taken, fits: [] }).fits

/** Hides the names that do not fit. The dots always stay. */
export function tidyLabels(pins, taken = []) {
  const names = pins.map((pin) => pin.querySelector('span'))
  const fits = whichFit(names.map((name) => name.getBoundingClientRect()), taken.map((node) => node.getBoundingClientRect()))
  names.forEach((name, i) => name.classList.toggle('covered', !fits[i]))
}
