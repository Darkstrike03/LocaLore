import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { WORLD_CENTER } from '../lib/mapConfig'

type Marker = { id: string; lat: number; lng: number; title?: string; description?: string }

export type MapLibreHandle = { reset: () => void }

const MapLibreMap = forwardRef<
  MapLibreHandle,
  {
    center?: [number, number]
    zoom?: number
    markers?: Marker[]
  }
>(function MapLibreMap(
  {
    center = WORLD_CENTER,
    zoom = 3,
    markers = [],
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const didFit = useRef(false)

  const fitToMarkers = (map: maplibregl.Map, animate: boolean) => {
    if (markers.length === 0) return false
    const first = markers[0]
    const bounds = new maplibregl.LngLatBounds(
      [first.lng, first.lat],
      [first.lng, first.lat],
    )
    markers.forEach((m) => bounds.extend([m.lng, m.lat]))
    map.fitBounds(bounds, { padding: 48, maxZoom: 5, animate })
    return true
  }

  useEffect(() => {
    if (!containerRef.current) return
    if (mapRef.current) return

    // ensure the map container sits below overlays
    containerRef.current.style.position = 'relative'
    containerRef.current.style.zIndex = '0'

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://demotiles.maplibre.org/style.json',
      center: [center[1], center[0]],
      zoom,
      maxBounds: [[-180, -85], [180, 85]],
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      minZoom: 1.5,
      maxZoom: 16,
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
    mapRef.current = map

    // ensure canvas and layers have neutral z-index so UI overlays remain on top
    map.on('load', () => {
      try {
        const canvas = map.getCanvas && map.getCanvas()
        if (canvas) canvas.style.zIndex = '0'
      } catch (e) {
        // ignore
      }
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setCenter([center[1], center[0]])
    map.setZoom(zoom)
  }, [center, zoom])

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        const map = mapRef.current
        if (!map) return
        if (!fitToMarkers(map, true)) {
          map.flyTo({
            center: [WORLD_CENTER[1], WORLD_CENTER[0]],
            zoom: 2,
            duration: 800,
          })
        }
      },
    }),
    [markers],
  )

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    // remove existing markers
    const existing = document.querySelectorAll('.maplibre-marker')
    existing.forEach((n) => n.remove())

    markers.forEach((m) => {
      const el = document.createElement('div')
      el.className = 'maplibre-marker'
      el.style.width = '22px'
      el.style.height = '22px'
      el.style.borderRadius = '50%'
      el.style.background = '#0C0C12'
      el.style.border = '2px solid #C8A84B'
      el.style.boxShadow = '0 0 8px rgba(200,168,75,0.6)'

      const marker = new maplibregl.Marker(el)
        .setLngLat([m.lng, m.lat])

      if (m.title || m.description) {
        const popup = new maplibregl.Popup({ offset: 12 }).setHTML(`
          <div style="font-family: Inter, ui-sans-serif; font-size:13px;">
            <div style="font-weight:700;color:#C8A84B">${m.title || ''}</div>
            <div style="font-size:12px;color:#9aa0a6">${m.description || ''}</div>
          </div>
        `)
        marker.setPopup(popup)
      }

      marker.addTo(map)
    })

    if (!didFit.current && markers.length > 0) {
      didFit.current = true
      fitToMarkers(map, false)
    }
  }, [markers])

  return <div ref={containerRef} className="h-full w-full rounded-md" />
})

export default MapLibreMap
