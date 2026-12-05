import { useMapContext } from '../../context/MapContext'
import { SUCRE_CENTER, INITIAL_ZOOM } from '../../hooks/useMapbox'
import {viewPitch} from '../../utils/mapViews'

export default function MapControls() {
  const { map, baseMap, setSelectedFeature } = useMapContext()

  const goHome = () => {
    setSelectedFeature(null)
    map?.flyTo({
      center: SUCRE_CENTER,
      zoom: INITIAL_ZOOM,
      pitch: viewPitch(baseMap),
      bearing: baseMap === 'threeD' ? -25 : 0,
      essential: true
    })
  }

  return (
    <div className="home-control">
      <button
        className="map-tool-btn"
        title="Volver a Karapanza de Corazón III"
        aria-label="Volver a Karapanza de Corazón III"
        onClick={goHome}
      >
        ⌂
      </button>
    </div>
  )
}
