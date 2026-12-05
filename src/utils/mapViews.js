// Vistas cartográficas de GeoMax. La elevación se obtiene del DEM de Mapbox;
// no se modifica la geometría ni el estado comercial de los lotes.
export const MAP_VIEWS = {
  streets: { label: 'Calles', style: 'mapbox://styles/mapbox/streets-v12', pitch: 0 },
  satellite: { label: 'Satélite', style: 'mapbox://styles/mapbox/satellite-streets-v12', pitch: 0 },
  relief: { label: 'Relieve', style: 'mapbox://styles/mapbox/outdoors-v12', pitch: 55, terrain: 1.25 },
  threeD: { label: '3D', style: 'mapbox://styles/mapbox/satellite-streets-v12', pitch: 68, terrain: 1.5 }
}

const TERRAIN_SOURCE = 'geomax-relief-dem'

export function viewPitch(view) {
  return MAP_VIEWS[view]?.pitch ?? 0
}

// Registrar el listener antes de setStyle y retirarlo al cambiar otra vez de vista.
// Un style.load significa que el estilo admite capas, aunque los tiles aún se estén cargando.
export function switchMapView(map, key) {
  const view = MAP_VIEWS[key]
  if (!map || !view) return () => {}
  const apply = () => {
    map.off('style.load', apply)
    if (view.terrain) {
      if (!map.getSource(TERRAIN_SOURCE)) {
        map.addSource(TERRAIN_SOURCE, {
          type: 'raster-dem',
          url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
          tileSize: 512,
          maxzoom: 14
        })
      }
      map.setTerrain({ source: TERRAIN_SOURCE, exaggeration: view.terrain })
    } else if (map.getTerrain()) {
      map.setTerrain(null)
    }
    const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 900px), (pointer: coarse)').matches
    if (mobile) {
      if (key === 'threeD') map.touchZoomRotate.enableRotation()
      else map.touchZoomRotate.disableRotation()
    }
    map.easeTo({
      pitch: view.pitch,
      bearing: key === 'threeD' ? (map.getBearing() || -25) : (view.terrain ? map.getBearing() : 0),
      duration: 650
    })
  }
  map.on('style.load', apply)
  // Incluso Satélite -> 3D usa una recarga explícita, para que style.load se emita.
  // useLayers vuelve a incorporar las capas originales sin modificar su información.
  try {
    map.setStyle(view.style, { diff: false })
  } catch (error) {
    map.off('style.load', apply)
    throw error
  }
  return () => map.off('style.load', apply)
}
