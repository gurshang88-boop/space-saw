/** The gas pipes each landfill told the EPA about: how many wells, and what share of its gas they catch. */
const YES = 'Y'
const isCount = (value) => Number.isInteger(value) && value > 0
const isShare = (value) => typeof value === 'number' && value > 0 && value <= 1

/** Null when the EPA's file does not say, so the app never guesses. A landfill that said it has no pipes gets zero wells. */
export function pipesOf(id, { landfills, systems }) {
  const system = systems.find((row) => row.facility_id === id)
  if (system) {
    const { number_of_wells: wells, est_gas_collection_efficiency: share } = system
    return isCount(wells) && isShare(share) ? { wells, share: Number(share.toFixed(2)) } : null
  }
  const told = landfills.find((row) => row.facility_id === id)
  return told && told.does_lndfil_have_gas_clct !== YES ? { wells: 0, share: 0 } : null
}
