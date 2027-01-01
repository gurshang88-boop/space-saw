/** One made-up landfill in the shape the page gets it. Reported 100, measured 1,000 on average over 4 days. */
const HOME = { lat: 44.7, lon: -123.23 }
const DAYS = [['2024-03-05', 500], ['2024-06-10', 2000], ['2025-01-15', 0], ['2025-07-04', 1500]]

export const sampleLandfill = (over = {}) => ({
  id: 7, name: 'Sample Hill Landfill', city: 'Smalltown', state: 'OR', owner: 'Someone', ...HOME,
  reported: { year: 2023, firstYear: 2019, usesAverage: false, kg: 100, sharedWith: [] },
  answers: null, seen: { kg: 1000, low: 600, high: 1500 }, times: 10, daysSeen: 3, daysChecked: 4, list: 'first',
  near: { people: 1200, schools: 2 }, checks: null,
  days: DAYS.map(([date, kg]) => ({ date, kg, by: kg ? 'plane' : null })), ...over,
})

/** The same landfill, measured at half of what it reported. */
export const underReport = (over = {}) => sampleLandfill({ seen: { kg: 50, low: 20, high: 80 }, times: 0.5, list: null, ...over })

/** Measured on a single day. */
export const oneDay = (over = {}) => sampleLandfill({ daysSeen: 1, daysChecked: 1, days: [{ date: '2024-03-05', kg: 1000, by: 'satellite' }], ...over })

export const sampleNear = (over = {}) => ({ miles: 3, people: 1200, schools: [{ name: 'Hill School', lat: 44.71, lon: -123.23 }, { name: 'Creek School', lat: 44.69, lon: -123.23 }], blocks: [], ...over })
