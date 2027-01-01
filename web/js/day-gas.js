import { spreadOf } from './aim.js'
import { loadGas } from './api.js'

const SMALLEST_SHARE = 0.02

/** The day whose gas is closest to the average, so the first picture is never the worst one. A few days have an amount but no picture, so those come last. */
export function typicalDay(landfill) {
  const seen = landfill.days.map((day, at) => ({ ...day, at })).filter((d) => d.by && d.kg > 0)
  const drawn = seen.filter((day) => !day.noPicture)
  return (drawn.length ? drawn : seen).reduce((a, b) => (Math.abs(b.kg - landfill.seen.kg) < Math.abs(a.kg - landfill.seen.kg) ? b : a))
}

/** How much of the cloud to show. The landfill's biggest day is the full cloud, and everything else is in proportion. */
export function shareOf(landfill, kg) {
  const most = Math.max(landfill.reported.kg, ...landfill.days.map((d) => d.kg))
  return kg > 0 ? Math.max(SMALLEST_SHARE, kg / most) : 0
}

/** Shows one day's gas at a time. If someone skips ahead, the newest pick wins over slower old ones. */
export function dayGas({ landfill, layer, onProblem, onSpread = () => {} }) {
  let newest = null
  return {
    setAmount: (kg) => layer.setShare(shareOf(landfill, kg)),
    async showDay({ date, by, noPicture = false }) {
      newest = date
      if (!by) return
      if (noPicture) return layer.clear()
      try {
        const plumes = await loadGas(landfill, date)
        if (newest !== date) return
        layer.show(plumes, landfill)
        onSpread(spreadOf(plumes))
      } catch (error) {
        if (newest !== date) return
        layer.clear()
        onProblem(error.message)
      }
    },
  }
}
