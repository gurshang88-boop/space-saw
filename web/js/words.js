const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ENOUGH_DAYS = 4
const EARTH_MILES = 3958.8
const NEAR_MILES = 40
const RIGHT_HERE = 1
const EXACT_BELOW = 1000
const HOURS_A_YEAR = 8760
const METHANE_VS_CO2 = 28
const TONS_PER_CAR = 4.6
const KG_PER_TON = 1000
/** UN Global Methane Assessment, 2021: about 4,000 asthma emergency visits in the world for every million tons of methane. */
const TONS_PER_VISIT = 250
const DAYS_A_YEAR = 365
const SEEN_BY = { plane: 'by a plane', satellite: 'by a satellite', 'space station': 'from the space station' }
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}
const rad = (deg) => (deg * Math.PI) / 180

export const number = (value) => Math.round(value).toLocaleString('en-US')
/** Estimates are rounded, so they never look more exact than they are. */
export const about = (value) => {
  const step = value < EXACT_BELOW ? 10 : 100
  return Math.round(value / step) * step
}
export const monthOf = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`
export const dayOf = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}, ${date.slice(0, 4)}`
/** "2026-10-24" becomes "Oct 24, 2026". */
export const shortDayOf = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)} ${Number(date.slice(8, 10))}, ${date.slice(0, 4)}`
export const timesOf = (times) => `${times < 10 ? times.toFixed(1) : Math.round(times)}×`
export const count = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`
export const stateName = (code) => STATES[code] ?? code
export const milesLabel = (miles) => (miles < RIGHT_HERE ? 'less than a mile' : count(Math.round(miles), 'mile'))

export function milesBetween(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * EARTH_MILES * Math.asin(Math.sqrt(h))
}
export const nearestLandfill = (town, landfills) => landfills.map((landfill) => ({ landfill, miles: milesBetween(town, landfill) })).reduce((a, b) => (b.miles < a.miles ? b : a))

/** A landfill nobody has measured is worth a mention when it is this much closer to someone's city. */
const CLOSER_BY = 3
/** Past this many miles, a measured landfill is somebody else's. The one close by comes first then. */
const TOO_FAR = 250
export const isTooFar = (miles) => miles > TOO_FAR
export function closerOne(town, miles, others) {
  // Small, old landfills we cannot guess for are only worth a mention when nothing measured is around.
  const worth = others.filter((l) => l.guess || miles > NEAR_MILES)
  if (!worth.length) return null
  const found = nearestLandfill(town, worth)
  return miles - found.miles >= CLOSER_BY ? found : null
}

/** What to say while flying from a city to the landfill. */
export const awayLines = (miles) => (miles > NEAR_MILES
  ? [`Closest landfill with gas measured: ${number(miles)} miles away`, 'Only some landfills have been measured so far.']
  : [`Closest landfill: ${milesLabel(miles)} away`, ''])
export const placeLine = ({ city, state }, town = null, miles = 0) => `${city}, ${stateName(state)}${town ? ` · ${milesLabel(miles)} from ${town.name}` : ''}`

/** "2026-12-25T15:00" becomes "3 PM". */
export function hourOf(at) {
  const hour = Number(at.slice(11, 13))
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
}
export const weekdayOf = (at) => WEEKDAYS[new Date(`${at.slice(0, 10)}T00:00Z`).getUTCDay()]
/** When an hour is, the way people say it, counted from the first hour of the forecast. */
export function whenOf(at, first) {
  if (at === first) return 'Right now'
  const days = Math.round((Date.parse(at.slice(0, 10)) - Date.parse(first.slice(0, 10))) / 86_400_000)
  const day = ['Today', 'Tomorrow'][days] ?? weekdayOf(at)
  return `${day} at ${hourOf(at)}`
}

/** Two leading digits are plenty for a comparison like this. */
function roughly(value) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(value, 1))) - 1)
  return Math.round(value / step) * step
}
export const carsFor = (kgAnHour) => roughly((kgAnHour * HOURS_A_YEAR * METHANE_VS_CO2) / KG_PER_TON / TONS_PER_CAR)

const tonsAYear = (kgAnHour) => (kgAnHour * HOURS_A_YEAR) / KG_PER_TON
/** Asthma emergency visits a year tied to this much methane, anywhere in the world. */
export const visitsFor = (kgAnHour) => Math.round(tonsAYear(kgAnHour) / TONS_PER_VISIT)
/** The landfills to inspect first in every state, and what bringing them all down to their reports is worth, counted from the low end of what was measured. */
export function wholeList(landfills) {
  const list = landfills.filter((l) => l.daysSeen >= ENOUGH_DAYS && l.near && l.seen.low > l.reported.kg)
  return { landfills: list.length, visits: roughly(visitsFor(list.reduce((sum, l) => sum + l.seen.low - l.reported.kg, 0))) }
}
export const daysPerVisit = (kgAnHour) => Math.round(DAYS_A_YEAR / (tonsAYear(kgAnHour) / TONS_PER_VISIT))

/** The one line under the two numbers. */
export function averageLine({ days, daysChecked, times, seen, reported }) {
  const compared = seen.kg > reported.kg ? `${timesOf(times)} the reported amount. ` : 'No more than the report. '
  if (daysChecked === 1) return `${compared}Measured on one day only, ${dayOf(days[0].date)}.`
  return `${compared}Average of ${daysChecked} days since ${monthOf(days[0].date)}.${daysChecked < ENOUGH_DAYS ? ' More days are needed to be sure.' : ''}`
}
/** A separate satellite, only where it is sure. */
export const secondLine = ({ alsoSeen }) => (alsoSeen ? 'A second satellite, a blurry one, also sees methane coming from around here.' : '')
/** How far off the average could be, from reshuffling the measured days. One day alone cannot say. */
export const rangeLine = ({ daysChecked, seen }) => (daysChecked > 1 && seen.high > seen.low ? `Most likely between ${number(seen.low)} and ${number(seen.high)}.` : '')
const NO_PICTURE = 'Only the amount was published, not a picture of the gas.'
/** For the rare landfill where no day at all has a picture. */
export const pictureLine = ({ days }) => (days.some((day) => day.by && !day.noPicture) ? '' : NO_PICTURE)
export const dayLine = (day) => (day.kg > 0 ? `${dayOf(day.date)}. Measured ${SEEN_BY[day.by] ?? 'from above'}.${day.noPicture ? ` ${NO_PICTURE}` : ''}` : `${dayOf(day.date)}. No gas was seen that day.`)

const reportLine = ({ usesAverage, firstYear, year }) => (usesAverage
  ? `The landfill's own average from ${firstYear} to ${year}. We use it because it is higher than its latest report.`
  : `What the landfill told the EPA for ${year}, the newest year the EPA has published.`)

/** The report for a year the EPA has not published. It stands next to the main numbers and is not part of them. */
export const newerLine = ({ newer, seen }) => (newer
  ? `For ${newer.year} it told the EPA ${number(newer.kg)} kilograms an hour. What was measured is ${timesOf(seen.kg / newer.kg)} that. The EPA has not published ${newer.year}, so the big numbers here do not use it. The Environmental Integrity Project got it from the EPA through a records request.`
  : null)

export function choiceLine({ answers, reported }) {
  if (!answers || answers.chosen >= answers.other) return null
  return `The EPA has this landfill work out its leak two ways and pick one to report. For ${reported.year} it picked ${number(answers.chosen)}. The other answer was ${number(answers.other)}. If a landfill does not pick, the EPA's form uses the higher one. Picking the lower one is allowed.`
}

const pickedLine = ({ lower, higher }) => `The ${lower.count} measured landfills that picked the lower answer reported ${number(lower.reported)} kilograms an hour on average, and ${number(lower.measured)} was measured. The ${higher.count} that picked the higher one reported ${number(higher.reported)}, and ${number(higher.measured)} was measured. Both picks are allowed.`

/** Everything someone should know before leaning on these numbers. */
export function factGroups(landfill, summary) {
  const shared = landfill.reported.sharedWith.length ? `The report includes ${landfill.reported.sharedWith.join(' and ')} next door.` : null
  const groups = [
    ['Reported', [
      reportLine(landfill.reported), newerLine(landfill), shared, choiceLine(landfill), choiceLine(landfill) && summary.picked ? pickedLine(summary.picked) : null,
    ]],
    ['Measured', [
      `Gas was seen on ${landfill.daysSeen} of the ${count(landfill.daysChecked, 'day')} someone looked. Days with no gas count as zero.`,
      landfill.movedMiles ? `The EPA has two spots on the map for this landfill, ${landfill.movedMiles} miles apart. The gas was seen at the one shown here.` : null,
      landfill.alsoSeen ? `A second satellite: Europe's Sentinel-5P is blurry, but adding up 8 years of passes and following the wind gives about ${number(landfill.alsoSeen.kg)} kilograms an hour here, give or take ${number(landfill.alsoSeen.give)}.${landfill.alsoSeen.isShared ? ' Another landfill is close by, and this satellite cannot tell the two apart.' : ''} We ran the same check on ${number(summary.secondSatellite.spots)} spots with no landfill, and it was fooled ${count(summary.secondSatellite.times, 'time')}.` : null,
    ]],
    ['What a gap means', [
      'Each measurement is one moment, and a report covers a whole year. A big gap is a good reason to inspect. It does not prove anyone broke a rule. Something next door, like a compost yard, could add to it.',
    ]],
    ['Health', [
      'In a study of 242,409 people living near nine landfills in Italy, more landfill gas went along with slightly more hospital stays for breathing problems. That is a link, not proof of cause (Mataloni and others, 2016). Some other studies found no link.',
      'Adults with asthma is a CDC estimate of who lives here. It does not say the landfill caused it.',
      'Asthma emergencies: the UN estimates about one emergency room visit for every 250 tons of methane, because methane helps make smog. That is for the whole world, not for people living nearby (Global Methane Assessment, 2021).',
    ]],
    ['The 3D view', [
      'Where the gas is, how thick it is and the wind that day are real. How high it rises and how it swirls is our drawing. Wind shows where the air is going, not how much gas is in it.',
    ]],
    ['Our own math', [
      'Find the leak: the middle of the places the gas started, on landfills where most days agree. It marks an area about 650 feet around, and not a crack.',
      'Find open trash: a computer learned from 47 landfills that an AI marked by looking at aerial photos. It is only ever tested on landfills it did not learn from. It can be wrong, and the photo can be a year or two old.',
      'A year of wind: every hour of 2025 from Open-Meteo. A school day counts if the wind blew from the landfill to the school for at least one hour between 8 AM and 3 PM. Weekends, July and August are left out, and holidays are not.',
      'Gas at a school: the usual math for air pollution, called a Gaussian plume, at 11 AM with the usual wind. It is an estimate, and it could be off by double or half. Hills and buildings are left out.',
      'Fix it now or later: the measured amount minus the reported amount, every hour until that year. Real leaks go up and down.',
    ]],
    ['Where it all comes from', [
      `Gas from Carbon Mapper, through ${dayOf(summary.newestReading)}. Reports and inspections from the US EPA. Its 2024 reports from the Environmental Integrity Project. People from the 2020 Census. Schools from OpenStreetMap. Wind from Open-Meteo. Photos from USGS, USDA and NASA. Contains modified Copernicus Sentinel data 2024 and 2025.`,
      `Cars: one ton of methane counts as ${METHANE_VS_CO2} tons of carbon dioxide over 100 years, and a typical car makes ${TONS_PER_CAR} tons a year. Both numbers are from the EPA.`,
    ]],
  ]
  return groups.map(([title, lines]) => ({ title, lines: lines.filter(Boolean) }))
}
/** The same facts as one plain list. */
export const factLines = (landfill, summary) => factGroups(landfill, summary).flatMap((group) => group.lines)
