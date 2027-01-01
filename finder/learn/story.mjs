/** The words the page shows next to the guesses. Every number in them comes from the test. */
const percent = (share) => `${Math.round(share * 100)}%`
const times = (value) => value.toFixed(1)
const rowOf = (rows, name) => rows.find((r) => r.name === name)

export function storyOf({ learned }) {
  return `Most landfills have no public measurement from above. A computer learned from ${learned} that do, and guessed which of the others leak the most. This list is about the most gas, not the biggest gap.`
}

export function scoreWords({ rows, luck, checked }) {
  const others = `Going by the reports finds ${percent(rowOf(rows, 'reported').found.mean)}. Picking at random finds ${percent(luck.found)}.`
  return {
    big: percent(rowOf(rows, 'model').found.mean), others,
    says: `of all the measured gas was at the ${checked} landfills it said to check first. ${others}`,
  }
}

const theBlindTest = ({ landfills, learnedFrom, checked, rows, perfect }) =>
  `We also ran a second test. We had missed ${landfills} measured landfills at first, because the spot in EPA’s gas reports is more than a mile off. So we let it learn from the other ${learnedFrom} only, and guess those ${landfills}. The first ${checked} it picked had ${percent(rowOf(rows, 'model').found)} of their gas. Going by the reports finds ${percent(rowOf(rows, 'reported').found)}, and a perfect list ${percent(perfect)}. That is a small test, so the one above counts more.`

const theSecondSatellite = ({ guess, reported }, checked) =>
  `We also asked a separate satellite, Europe’s Sentinel-5P, about landfills nobody has measured. It is blurry, so we added up 8 years. It sees ${times(guess)} times the average gas at our first ${checked} picks. Going by the reports, it is ${times(reported)} times.`

export function howTested({ learned, states, splits, rows, luck, perfect, checked, inside, blind, second, leftOut }) {
  const [model, reported] = [rowOf(rows, 'model'), rowOf(rows, 'reported')]
  return [
    `It learned from ${learned} landfills in ${states} states where gas was measured from above. It looks at how much gas the trash should make by EPA’s formula, how much trash comes in, what the landfill tells EPA, and how rainy and warm it is. It is never told where gas was seen or how often anyone looked.`,
    `To test it, we hid whole states, let it learn from the rest, and had it guess the hidden ones. We did that ${splits} times, with the states grouped differently each time.`,
    `The ${checked} landfills it said to check first had ${percent(model.found.mean)} of all the measured gas. Going by the reports finds ${percent(reported.found.mean)}, picking at random ${percent(luck.found)}, and a perfect list ${percent(perfect)}.`,
    blind ? theBlindTest(blind) : null,
    second ? theSecondSatellite(second, checked) : null,
    `One guess is usually off by about ${times(model.miss.mean)} times, up or down. The reports are off by about ${times(reported.miss.mean)} times. So trust the order more than the number. The real number lands between the low and the high one about ${Math.round(inside.mean * 10)} times out of 10.`,
    'It only learned from landfills where gas was seen, so it cannot tell when a landfill leaks nothing. We have no list of places where people looked and saw nothing.',
    'Two single EPA numbers do nearly as well on their own. We are probably ahead of them, but it is not certain.',
    'We checked Carbon Mapper and NASA. Someone else may have measured one of these and not made it public.',
    `We left out ${leftOut} landfills that look like nothing it learned from.`,
  ].filter(Boolean)
}
