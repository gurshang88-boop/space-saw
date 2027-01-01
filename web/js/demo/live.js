import { el } from '../build.js'

/** The live part: the whole app belongs to whoever is there, with four things to try. Each one ticks itself off. */
const TRY = [['town', 'Type your city'], ['gas', 'Hold to show the gas'], ['cut', 'Cut it open'], ['ride', 'Ride the wind']]

export function createLive({ frame, onBack }) {
  const steps = new Map(TRY.map(([did, says]) => [did, el('li', {}, says)]))
  const back = el('button', { type: 'button' }, 'Back to the demo')
  back.addEventListener('click', onBack)
  const element = el('header', { class: 'live', hidden: '' }, el('b', {}, 'Your turn'), el('ol', {}, [...steps.values()]), back)
  frame.contentWindow.addEventListener('space-saw-did', ({ detail }) => {
    if (!element.hidden) steps.get(detail)?.classList.add('done')
  })
  return {
    element,
    show(isOn) {
      element.toggleAttribute('hidden', !isOn)
      if (isOn) steps.forEach((step) => step.classList.remove('done'))
    },
  }
}
