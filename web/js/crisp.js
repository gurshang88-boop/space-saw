/** The map paints photos onto the ground at a fixed size, then stretches them as it zooms. This paints them bigger, so they stay sharp. */
const LIBRARY_SIZE = 2
/** Painting even bigger than this looked the same on a sharp laptop screen, and took twice the memory. */
const SHARPEST = 3
const MAPS_AT_ONCE = 32
/** Computers with this little memory, in gigabytes, keep the normal size. */
const ENOUGH_MEMORY = 4

/** How much bigger to paint. Small screens and small computers cannot show or hold more. */
export function paintSize({ devicePixelRatio = 1, innerWidth, memory = ENOUGH_MEMORY }) {
  const isSmall = innerWidth <= 900 || memory < ENOUGH_MEMORY
  return isSmall ? LIBRARY_SIZE : Math.min(SHARPEST, Math.max(LIBRARY_SIZE, Math.ceil(devicePixelRatio * LIBRARY_SIZE)))
}

/** Call right after the hills are turned on. The library has no public setting for this, so if its insides ever change, nothing happens. */
export function paintCrisp(map, size) {
  const { terrain, painter } = map
  const old = painter?.renderToTexture
  if (!old || !terrain?.tileManager?.freeRtt || terrain.qualityFactor === undefined || terrain.qualityFactor === size) return false
  // Pieces already painted point into the old store. Letting go of them first means nothing is read from a store that is gone.
  terrain.tileManager.freeRtt()
  terrain.qualityFactor = size
  painter.renderToTexture = new old.constructor(painter, terrain)
  old.destruct()
  return true
}

/** Browsers can fetch far more pieces at once than the library asks for. */
export const loadFaster = (library) => library.setMaxParallelImageRequests(MAPS_AT_ONCE)
