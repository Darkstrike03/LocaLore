import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import { WORLD_BOUNDS, WORLD_MAX_FOCUS_ZOOM } from '../lib/mapConfig'

type LatLngTuple = [number, number]

export default function MapViewportController({
  focusPoints = [],
  maxFocusZoom = WORLD_MAX_FOCUS_ZOOM,
}: {
  focusPoints?: LatLngTuple[]
  maxFocusZoom?: number
}) {
  const map = useMap()
  const didFit = useRef(false)
  const pointsKey = focusPoints.map((p) => p.join(',')).join('|')

  useEffect(() => {
    map.setMaxBounds(WORLD_BOUNDS)

    const syncMinZoom = () => {
      const size = map.getSize()
      if (!size.x || !size.y) return
      const fitZoom = map.getBoundsZoom(WORLD_BOUNDS, true)
      map.setMinZoom(fitZoom)
      if (map.getZoom() < fitZoom) map.setZoom(fitZoom)
    }

    map.invalidateSize()
    syncMinZoom()
    map.on('resize', syncMinZoom)

    return () => {
      map.off('resize', syncMinZoom)
    }
  }, [map])

  useEffect(() => {
    if (didFit.current || focusPoints.length === 0) return
    const size = map.getSize()
    if (!size.x || !size.y) return
    didFit.current = true
    map.fitBounds(L.latLngBounds(focusPoints), {
      padding: [48, 48],
      maxZoom: maxFocusZoom,
      animate: false,
    })
  }, [map, focusPoints, pointsKey, maxFocusZoom])

  return null
}
