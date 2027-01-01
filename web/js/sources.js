import { el } from './build.js'

/** Where every number comes from, so anyone can check it themselves. */
const EPA = 'https://data.epa.gov/efservice'
const CLOSE_UP = 14

export const SOURCES = {
  epaReport: ({ id }) => ['EPA report', `${EPA}/hh_subpart_level_information/facility_id/${id}/JSON`],
  gasMap: ({ lat, lon }) => ['Carbon Mapper', `https://data.carbonmapper.org/#${CLOSE_UP}/${lat}/${lon}`],
  epaRecord: ({ checks }) => ['EPA inspection record', `https://echo.epa.gov/detailed-facility-report?fid=${encodeURIComponent(checks?.registryId ?? '')}`],
  census: () => ['2020 Census', 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/'],
  asthma: () => ['CDC asthma map', 'https://www.cdc.gov/places/'],
  schools: ({ lat, lon }) => ['OpenStreetMap', `https://www.openstreetmap.org/#map=${CLOSE_UP}/${lat}/${lon}`],
  second: () => ['Sentinel-5P', 'https://registry.opendata.aws/sentinel5p/'],
  study: () => ['The study', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5005946/'],
  wind: () => ['Open-Meteo', 'https://open-meteo.com/'],
  visits: () => ['UN on methane and asthma', 'https://www.unep.org/gef/focal-areas/climate-change-mitigation/our-work/methane'],
  heat: () => ['UN on methane', 'https://www.unep.org/en/news-and-stories/story/methane-emissions-are-driving-climate-change-heres-how-reduce-them'],
  smog: () => ['UN on smog', 'https://www.ccacoalition.org/short-lived-climate-pollutants/tropospheric-ozone'],
  kids: () => ['EPA on kids and smog', 'https://www.epa.gov/ground-level-ozone-pollution/health-effects-ozone-pollution'],
  diary: () => ['The smell study', 'https://pubmed.ncbi.nlm.nih.gov/21679938/'],
  pipes: ({ id }) => ['EPA on its pipes', `${EPA}/hh_gas_collection_system_detls/facility_id/${id}/JSON`],
  plume: () => ['EPA on this math', 'https://www.epa.gov/scram/air-quality-dispersion-modeling'],
  cars: () => ['EPA on cars', 'https://www.epa.gov/greenvehicles/greenhouse-gas-emissions-typical-passenger-vehicle'],
}

export const checkSecond = () => checkIt(null, 'second')
/** Small links that sit under a big number. */
export const checkIt = (landfill, ...names) => el('span', { class: 'check' }, names.map((name) => {
  const [label, href] = SOURCES[name](landfill)
  return el('a', { href, target: '_blank', rel: 'noreferrer' }, label)
}))
