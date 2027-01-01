/** Everything the page loads. Each call throws a message people can read. */
async function getJson(address, problem) {
  const response = await fetch(address).catch(() => null)
  if (!response?.ok) throw new Error(problem)
  return response.json()
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isLandfill = (l) => Boolean(l?.id && l.name && isNumber(l.lat) && isNumber(l.lon) && isNumber(l.reported?.kg) && isNumber(l.seen?.kg) && Array.isArray(l.days))

export async function loadWorld() {
  const world = await getJson('data/world.json', 'The list of landfills is missing. Run "npm run data", then reload.')
  const landfills = (world.dumps ?? []).filter(isLandfill)
  if (!landfills.length) throw new Error('The list of landfills is empty. Run "npm run data", then reload.')
  return { summary: world.summary, landfills }
}

export const findPlaces = (typed) => getJson(`api/places?q=${encodeURIComponent(typed)}`, 'City search is not working right now.')
export const loadGas = (landfill, date) => getJson(`api/gas/${landfill.id}/${date}`, 'The gas for that day could not be loaded.')
export const loadNear = (landfill) => getJson(`data/near/${landfill.id}.json`, 'People and schools nearby could not be loaded.')
export const loadWind = (landfill) => getJson(`api/wind/${landfill.id}`, 'The wind forecast could not be loaded. It needs the internet the first time.')
/** Loads a small list once and shares it with every landfill. */
function loadOnce(address, problem) {
  let work = null
  return () => {
    work ??= getJson(address, problem).catch((error) => {
      work = null
      throw error
    })
    return work
  }
}
/** Kids, and adults with asthma, near each landfill. */
export const loadHealth = loadOnce('data/health.json', 'The health numbers could not be loaded.')
/** Which state office takes complaints. */
export const loadOffices = loadOnce('data/offices.json', 'The list of state offices could not be loaded.')
/** Landfills nobody has measured, with what the computer predicts for each. */
export const loadNext = loadOnce('data/next.json', 'The list of landfills to measure next could not be loaded.')
/** Every landfill with no public measurement, not just the ones to measure first. */
export const loadOthers = loadOnce('data/others.json', 'The list of other landfills could not be loaded.')
export const loadPast = () => getJson('data/past.json', 'The past test could not be loaded.')
/** Where the gas starts at each landfill, worked out from every measured day, and how well that held up on days it had not seen. */
export const loadLeaks = loadOnce('data/leaks.json', 'The leak spots could not be loaded.')
/** How sure the AI is, square by square, that trash is lying uncovered. */
export const loadTrash = (landfill) => getJson(`data/trash/${landfill.id}.json`, 'What the AI saw here could not be loaded.')
export const loadTrashTest = loadOnce('data/trash-test.json', 'The AI test could not be loaded.')
/** Every hour of wind in 2025. */
export const loadYear = (landfill) => getJson(`data/year/${landfill.id}.json`, 'The year of wind could not be loaded.')
