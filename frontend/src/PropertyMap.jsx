import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './PropertyMap.css'

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=900'

function hasValidCoordinates(stay) {
  const lat = stay?.location?.coordinates?.lat
  const lng = stay?.location?.coordinates?.lng
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

function PropertyMap({ stays }) {
  const mapContainerRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markersLayerRef = useRef(null)

  const [selectedId, setSelectedId] = useState('')

  const mappableStays = useMemo(
    () => (Array.isArray(stays) ? stays.filter(hasValidCoordinates) : []),
    [stays]
  )

  const selectedStay = useMemo(
    () => mappableStays.find((stay) => stay._id === selectedId) || null,
    [mappableStays, selectedId]
  )

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center: [20.5937, 78.9629],
      zoom: 5,
      scrollWheelZoom: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map)

    markersLayerRef.current = L.layerGroup().addTo(map)
    mapInstanceRef.current = map

    return () => {
      map.remove()
      mapInstanceRef.current = null
      markersLayerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapInstanceRef.current
    const layer = markersLayerRef.current
    if (!map || !layer) return

    layer.clearLayers()

    if (mappableStays.length === 0) {
      map.setView([20.5937, 78.9629], 5)
      return
    }

    const bounds = []

    mappableStays.forEach((stay) => {
      const { lat, lng } = stay.location.coordinates
      const formattedPrice = `₹${Number(stay.pricePerNight || 0).toLocaleString('en-IN')}`
      const isActive = stay._id === selectedId

      const icon = L.divIcon({
        className: 'sapphire-price-marker-wrapper',
        html: `<button type="button" class="sapphire-price-marker${
          isActive ? ' active' : ''
        }">${formattedPrice}</button>`,
        iconSize: null,
        iconAnchor: [32, 16],
      })

      const marker = L.marker([lat, lng], { icon })
      marker.on('click', () => {
        setSelectedId(stay._id)
      })
      marker.addTo(layer)
      bounds.push([lat, lng])
    })

    if (bounds.length === 1) {
      map.setView(bounds[0], 12)
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 13 })
    }
  }, [mappableStays, selectedId])

  const missingCoordsCount = (stays?.length || 0) - mappableStays.length

  return (
    <div className="property-map-wrapper">
      {missingCoordsCount > 0 && (
        <p className="map-coords-notice">
          {mappableStays.length === 0
            ? 'No properties in this view have verified latitude/longitude coordinates yet. Hosts can add coordinates in the Host Dashboard.'
            : `Showing ${mappableStays.length} of ${stays.length} properties with verified coordinates. Remaining properties do not have coordinates set.`}
        </p>
      )}

      <div className="property-map-stage">
        <div
          ref={mapContainerRef}
          className="property-map-canvas"
          aria-label="Interactive map of available properties"
        />

        {selectedStay && (
          <div className="map-preview-card" role="region" aria-label="Selected property preview">
            <button
              type="button"
              className="map-preview-close"
              aria-label="Close property preview"
              onClick={() => setSelectedId('')}
            >
              ✕
            </button>

            <div className="map-preview-image">
              <img
                src={
                  Array.isArray(selectedStay.images) &&
                  selectedStay.images.length > 0
                    ? selectedStay.images[0]
                    : FALLBACK_IMAGE
                }
                alt={selectedStay.title}
                onError={(e) => {
                  e.currentTarget.onerror = null
                  e.currentTarget.src = FALLBACK_IMAGE
                }}
              />
            </div>

            <div className="map-preview-body">
              <span className="map-preview-type">
                {selectedStay.propertyType || 'Property'}
              </span>
              <h3>{selectedStay.title}</h3>
              <p className="map-preview-location">
                {[selectedStay.location?.city, selectedStay.location?.country]
                  .filter(Boolean)
                  .join(', ') || 'Location not specified'}
              </p>

              <div className="map-preview-footer">
                <div className="map-preview-price">
                  <strong>
                    ₹{Number(selectedStay.pricePerNight || 0).toLocaleString('en-IN')}
                  </strong>{' '}
                  <span>night</span>
                </div>

                <Link
                  to={`/listings/${selectedStay._id}`}
                  className="map-preview-link"
                >
                  View details →
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default PropertyMap
