/** What the world is made of: photos, hills, buildings, the landfill dots and the 3-mile ring. */
const RING_POINTS = 128
const KM_PER_DEGREE = 111.32
const DOTS_END = 11
const GAS = '#ff6a00'
const NOBODY = -1
/** Dark blue, like the sea. Only seen for a moment, before the first picture of the Earth is there. */
const EMPTY = '#0b1722'
/** Farther out than this, shading only makes the photo dirty. */
const SHADE_FROM = 11
/** Photos are taken around noon, with the sun in the south. Shading from the same side matches the shadows already in them. */
const SUN_FROM = 200
const SHADE = 0.6
/** The survey photos are a little pale. */
const RICHER = { 'raster-contrast': 0.12, 'raster-saturation': 0.12 }
export const NOTHING = { type: 'FeatureCollection', features: [] }

const groundFrom = (origin) => ({ type: 'raster-dem', tiles: [`${origin}/tiles/ground/{z}/{x}/{y}`], tileSize: 256, maxzoom: 16, encoding: 'terrarium' })
/** The closest zoom of the Earth that ships with the project. */
const SOFT_ZOOM = 6
const sources = (origin) => ({
  soft: { type: 'raster', tiles: [`${origin}/tiles/soft/{z}/{x}/{y}`], tileSize: 256, maxzoom: SOFT_ZOOM },
  photo: { type: 'raster', tiles: [`${origin}/tiles/photo/{z}/{x}/{y}`], tileSize: 256, maxzoom: 16, attribution: 'Photos: USGS, NASA Blue Marble, contains modified Copernicus Sentinel data 2024 and 2025' },
  sharp: { type: 'raster', tiles: [`${origin}/tiles/sharp/{z}/{x}/{y}`], tileSize: 256, minzoom: 12, maxzoom: 18, attribution: 'USDA' },
  ground: { ...groundFrom(origin), attribution: 'Ground: USGS 3DEP, AWS Terrain Tiles' },
  // The same ground again. The map needs its own copy to shade it, and can then use sharper pieces than the hills do.
  shade: { ...groundFrom(origin), minzoom: SHADE_FROM },
  buildings: { type: 'vector', tiles: [`${origin}/tiles/buildings/{z}/{x}/{y}`], minzoom: 14, maxzoom: 14, attribution: 'Buildings: OpenFreeMap © OpenMapTiles, OpenStreetMap' },
})

export const styleFor = (origin) => ({
  version: 8, transition: { duration: 0, delay: 0 },
  projection: { type: 'globe' },
  light: { anchor: 'map', position: [1.4, 210, 35], intensity: 0.35, color: '#ffffff' },
  sources: sources(origin),
  layers: [
    { id: 'ground-color', type: 'background', paint: { 'background-color': EMPTY } },
    // Blurry, but there from the first moment. Without it, ground that is still loading would be a black hole.
    { id: 'soft', type: 'raster', source: 'soft', paint: { 'raster-fade-duration': 0 } },
    { id: 'photo', type: 'raster', source: 'photo', paint: { ...RICHER, 'raster-fade-duration': 250 } },
    { id: 'sharp', type: 'raster', source: 'sharp', minzoom: 11.5, paint: { ...RICHER, 'raster-fade-duration': 350 } },
    {
      id: 'shade', type: 'hillshade', source: 'shade', minzoom: SHADE_FROM,
      paint: { 'hillshade-method': 'igor', 'hillshade-illumination-direction': SUN_FROM, 'hillshade-illumination-anchor': 'map', 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], SHADE_FROM, 0, SHADE_FROM + 2, SHADE], 'hillshade-shadow-color': '#080c18', 'hillshade-highlight-color': 'rgba(255, 250, 235, 0.12)', 'hillshade-accent-color': '#080c18' },
    },
    {
      id: 'buildings', type: 'fill-extrusion', source: 'buildings', 'source-layer': 'building', minzoom: 13.2,
      paint: {
        'fill-extrusion-color': '#d9dce2', 'fill-extrusion-opacity': 0.82, 'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-height': ['*', 1.5, ['coalesce', ['get', 'render_height'], 5]], 'fill-extrusion-base': ['*', 1.5, ['coalesce', ['get', 'render_min_height'], 0]],
      },
    },
  ],
  sky: { 'sky-color': '#5f83a8', 'horizon-color': '#b7c6d2', 'fog-color': '#aebbc5', 'fog-ground-blend': 0.8, 'horizon-fog-blend': 0.7, 'sky-horizon-blend': 0.75, 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.45, 5, 0.3, 8, 0] },
})

/** Photo brightness and color from day (0) to night (1). Night makes the wind and the people stand out. */
export function nightPaint(dark) {
  const photo = { 'raster-brightness-max': 1 - 0.56 * dark, 'raster-saturation': RICHER['raster-saturation'] - 0.67 * dark, 'raster-contrast': RICHER['raster-contrast'] + 0.04 * dark }
  const shade = Math.round(217 - 160 * dark)
  return { soft: photo, photo, sharp: photo, buildings: { 'fill-extrusion-color': `rgb(${shade}, ${shade + 3}, ${shade + 12})` } }
}

const guessPoint = (landfill) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [landfill.lon, landfill.lat] }, properties: { id: landfill.id, size: Math.sqrt(landfill.guess) } })
export const guessPoints = (landfills) => ({ type: 'FeatureCollection', features: landfills.map(guessPoint) })
const pointOf = (landfill) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [landfill.lon, landfill.lat] }, properties: { id: landfill.id, name: `${landfill.name}, ${landfill.state}`, size: Math.sqrt(landfill.seen.kg) } })

/** A circle on the ground, drawn as a line. */
export function ringAround({ lat, lon }, km) {
  const points = Array.from({ length: RING_POINTS + 1 }, (_, i) => {
    const angle = (i / RING_POINTS) * 2 * Math.PI
    return [lon + (km * Math.sin(angle)) / (KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180)), lat + (km * Math.cos(angle)) / KM_PER_DEGREE]
  })
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: points }, properties: {} }
}

/** Matches one landfill, or none. */
export const only = (id) => ['==', ['get', 'id'], id ?? NOBODY]

/** Adds everything that sits on the map, bottom to top. */
export function addLayers(map, landfills, { lights, paint, wind, cut, shapes, gas, puff }) {
  map.addSource('landfills', { type: 'geojson', data: { type: 'FeatureCollection', features: landfills.map(pointOf) } })
  map.addSource('ring', { type: 'geojson', data: NOTHING })
  const radius = (more) => ['interpolate', ['linear'], ['zoom'], 2, ['+', 2.2 + more, ['*', 0.085, ['get', 'size']]], 9, ['+', 5 + more, ['*', 0.2, ['get', 'size']]]]
  const fade = (most) => ['interpolate', ['linear'], ['zoom'], 8, most, DOTS_END, 0]
  // Past DOTS_END the dots are gone completely, so clicking the ground at a landfill never counts as clicking a dot.
  map.addLayer({ id: 'dots', type: 'circle', source: 'landfills', maxzoom: DOTS_END, paint: { 'circle-radius': radius(0), 'circle-color': GAS, 'circle-opacity': fade(1), 'circle-stroke-color': '#000000', 'circle-stroke-width': 1, 'circle-stroke-opacity': fade(1) } })
  map.addLayer({ id: 'picked', type: 'circle', source: 'landfills', maxzoom: DOTS_END, filter: only(null), paint: { 'circle-radius': radius(3), 'circle-color': GAS, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } })
  // Guesses are hollow and white, so they never look like something that was measured.
  map.addSource('guesses', { type: 'geojson', data: NOTHING })
  const guessSize = ['interpolate', ['linear'], ['zoom'], 2, ['+', 2, ['*', 0.1, ['get', 'size']]], 9, ['+', 5, ['*', 0.2, ['get', 'size']]]]
  map.addLayer({ id: 'guesses', type: 'circle', source: 'guesses', maxzoom: DOTS_END, paint: { 'circle-radius': guessSize, 'circle-color': '#000000', 'circle-opacity': 0.55, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.6 } })
  map.addLayer({ id: 'picked-guess', type: 'circle', source: 'guesses', maxzoom: DOTS_END, filter: only(null), paint: { 'circle-radius': guessSize, 'circle-color': '#ffffff', 'circle-stroke-color': '#000000', 'circle-stroke-width': 2 } })
  map.addLayer({ id: 'near-dots', type: 'circle', source: 'landfills', maxzoom: DOTS_END, paint: { 'circle-radius': radius(8), 'circle-opacity': 0 } })
  // Lines on the ground go under the buildings. Above them, the map would paint all the ground again for every single frame.
  map.addLayer({ id: 'ring', type: 'line', source: 'ring', paint: { 'line-color': '#ffffff', 'line-width': 1.5, 'line-opacity': 0.75, 'line-dasharray': [2, 2.5] } }, 'buildings')
  map.addSource('route', { type: 'geojson', data: NOTHING })
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-opacity': 0.9, 'line-dasharray': [0.2, 2.2] } }, 'buildings')
  ;[lights, paint, wind, cut, shapes, gas, puff].forEach((layer) => map.addLayer(layer))
}
