/**
 * What a state did about a landfill, for the ones where EPA's file alone would leave people with the wrong idea.
 * Written by hand from each state's own page. Checked in a search on December 25, 2026.
 */
const NEWS = {
  1002992: ['California declared a state of emergency here on December 24, 2026, because heat is building up under the trash.', 'State of California', 'https://www.gov.ca.gov/2026/12/24/governor-newsom-proclaims-state-of-emergency-for-chiquita-canyon-landfill-in-los-angeles-county/'],
  1007054: ['Oregon fined it $3 million in March 2026 over how it checks and controls its gas. The company is appealing.', 'State of Oregon', 'https://www.oregon.gov/deq/Programs/Pages/Coffin-Butte-Landfill.aspx'],
}

export function newsOf({ id }) {
  const found = NEWS[id]
  return found ? { text: found[0], from: found[1], link: found[2] } : null
}
