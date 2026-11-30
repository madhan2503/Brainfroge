import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, GeoJSON, MapContainer, Popup, TileLayer, Tooltip, ZoomControl, useMap } from 'react-leaflet'
import type { Feature, Geometry } from 'geojson'
import L from 'leaflet'
import { LocateFixed, Search } from 'lucide-react'

import { t } from '../i18n'
import type {
  BoundaryCollection,
  BoundaryFeature,
  Language,
  RiskCategory,
  RiskResponse,
  Taluk,
  TalukRisk,
} from '../types'

const riskColours: Record<RiskCategory, string> = {
  low: '#18a16f',
  moderate: '#e5b338',
  high: '#ed873c',
  extreme: '#dc4d55',
}

function FitDistrict({ boundary }: { boundary: Feature<Geometry> | null }) {
  const map = useMap()
  useEffect(() => {
    if (!boundary) return
    const bounds = L.geoJSON(boundary).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [18, 18] })
  }, [boundary, map])
  return null
}

function MapReference({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap()
  useEffect(() => onReady(map), [map, onReady])
  return null
}

interface TalukMapProps {
  language: Language
  taluks: Taluk[]
  selectedSlug: string
  risks: RiskResponse | null
  selectedRisk: TalukRisk | null
  onSelect: (slug: string) => void
}

function isFeatureCollection(value: unknown): value is BoundaryCollection {
  return Boolean(
    value &&
    typeof value === 'object' &&
    (value as BoundaryCollection).type === 'FeatureCollection' &&
    Array.isArray((value as BoundaryCollection).features),
  )
}

export function TalukMap({
  language,
  taluks,
  selectedSlug,
  risks,
  selectedRisk,
  onSelect,
}: TalukMapProps) {
  const [district, setDistrict] = useState<Feature<Geometry> | null>(null)
  const [features, setFeatures] = useState<BoundaryFeature[]>([])
  const [mapError, setMapError] = useState('')
  const [searchValue, setSearchValue] = useState('')
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null)
  const riskBySlug = useMemo(
    () => new Map(risks?.taluks.map((entry) => [entry.taluk.slug, entry]) ?? []),
    [risks],
  )

  useEffect(() => {
    let active = true
    async function loadBoundaries() {
      try {
        const [districtResponse, talukResponse] = await Promise.all([
          fetch('/geojson/erode-district.geojson'),
          fetch('/geojson/erode-taluks.geojson'),
        ])
        if (!districtResponse.ok || !talukResponse.ok) {
          throw new Error('Verified boundary files could not be loaded.')
        }
        const [districtData, talukData] = await Promise.all([
          districtResponse.json() as Promise<{ features?: Feature<Geometry>[] }>,
          talukResponse.json() as Promise<unknown>,
        ])
        if (!districtData.features?.[0] || !isFeatureCollection(talukData)) {
          throw new Error('Boundary GeoJSON is invalid or incomplete.')
        }
        const mappedFeatures = talukData.features.filter((feature) => feature.properties.slug)
        if (mappedFeatures.length !== 10 || taluks.length > 0 && mappedFeatures.length !== taluks.length) {
          throw new Error('The verified taluk boundary set does not match the district taluk list.')
        }
        if (active) {
          setDistrict(districtData.features[0])
          setFeatures(mappedFeatures)
          setMapError('')
        }
      } catch (reason) {
        if (active) setMapError(reason instanceof Error ? reason.message : 'Boundary data is unavailable.')
      }
    }
    void loadBoundaries()
    return () => { active = false }
  }, [taluks.length])

  const selected = taluks.find((taluk) => taluk.slug === selectedSlug)
  const selectedEntry = selectedRisk ?? (selected ? riskBySlug.get(selected.slug) ?? null : null)
  const mapUnavailable = language === 'ta' ? 'வானிலை கிடைக்கவில்லை' : 'Weather unavailable'

  function chooseSearch(value: string) {
    setSearchValue(value)
    const found = taluks.find((taluk) =>
      taluk.name.toLowerCase() === value.trim().toLowerCase()
      || taluk.name_ta === value.trim()
      || taluk.slug === value.trim().toLowerCase(),
    )
    if (found) onSelect(found.slug)
  }

  return (
    <section className="surface overflow-hidden" aria-labelledby="map-heading">
      <div className="section-heading map-heading">
        <div>
          <div className="section-kicker">{t(language, 'map')}</div>
          <h2 id="map-heading">{t(language, 'mapTitle')}</h2>
          <p>{t(language, 'mapCopy')}</p>
        </div>
        <div className="map-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            list="erode-taluk-options"
            value={searchValue}
            onChange={(event) => chooseSearch(event.target.value)}
            placeholder={t(language, 'search')}
            aria-label={t(language, 'search')}
          />
          <datalist id="erode-taluk-options">
            {taluks.map((taluk) => <option key={taluk.slug} value={language === 'ta' ? taluk.name_ta : taluk.name} />)}
          </datalist>
        </div>
      </div>
      <div className="map-toolbar">
        <span className="map-data-source"><i />{t(language, 'boundary')} · OSM</span>
        <button
          type="button"
          className="map-reset-button"
          onClick={() => {
            if (district && mapInstance) mapInstance.fitBounds(L.geoJSON(district).getBounds(), { padding: [18, 18] })
          }}
        >
          <LocateFixed size={14} />{t(language, 'reset')}
        </button>
      </div>
      {mapError && <p className="map-error" role="alert">{mapError}</p>}
      <div className="map-layout">
        <div className="map-container">
          <MapContainer center={[11.46, 77.37]} zoom={9} scrollWheelZoom={false} zoomControl={false}>
            <ZoomControl position="topright" />
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={18}
            />
            <MapReference onReady={setMapInstance} />
            <FitDistrict boundary={district} />
            {district && (
              <GeoJSON
                data={district}
                style={{ color: '#334960', weight: 2, opacity: .8, fillOpacity: 0 }}
                interactive={false}
              />
            )}
            {features.map((feature) => {
              const risk = riskBySlug.get(feature.properties.slug)?.risk.category
              const isSelected = selectedSlug === feature.properties.slug
              return (
                <GeoJSON
                  key={feature.properties.slug}
                  data={feature as Feature<Geometry>}
                  style={{
                    color: isSelected ? '#10263d' : '#fff',
                    weight: isSelected ? 2.5 : 1.2,
                    fillColor: risk ? riskColours[risk] : '#9aa5b1',
                    fillOpacity: isSelected ? .48 : .33,
                  }}
                  eventHandlers={{ click: () => onSelect(feature.properties.slug) }}
                />
              )
            })}
            {taluks.map((taluk) => {
              const risk = riskBySlug.get(taluk.slug)
              const label = language === 'ta' ? taluk.name_ta : taluk.name
              return (
                <CircleMarker
                  key={taluk.slug}
                  center={[taluk.latitude, taluk.longitude]}
                  radius={selectedSlug === taluk.slug ? 6 : 4}
                  pathOptions={{
                    color: '#fff',
                    weight: 1.5,
                    fillColor: risk ? riskColours[risk.risk.category] : '#778397',
                    fillOpacity: 1,
                  }}
                  eventHandlers={{ click: () => onSelect(taluk.slug) }}
                >
                  <Tooltip permanent direction="top" offset={[0, -5]} className="taluk-name-label">
                    {language === 'ta' ? taluk.name_ta : taluk.name}
                  </Tooltip>
                  <Popup>
                    <b>{label}</b><br />
                    {risk ? `${risk.risk.category.toUpperCase()} · ${risk.current.temperature_2m.toFixed(1)}°C` : mapUnavailable}<br />
                    {taluk.latitude.toFixed(4)}°N, {taluk.longitude.toFixed(4)}°E
                  </Popup>
                </CircleMarker>
              )
            })}
          </MapContainer>
        </div>
        <aside className="map-detail-panel">
          {selected && selectedEntry ? (
            <>
              <div className="map-detail-kicker">{t(language, 'selectTaluk')}</div>
              <h3>{language === 'ta' ? selected.name_ta : selected.name}</h3>
              <span className={`risk-badge risk-${selectedEntry.risk.category}`}>{selectedEntry.risk.category.toUpperCase()}</span>
              <div className="map-detail-temperature">{selectedEntry.current.temperature_2m.toFixed(1)}<small>°C</small></div>
              <p>{selectedEntry.risk.explanation}</p>
              <div className="map-coordinate-row">
                <span>{t(language, 'coordinates')}</span>
                <b>{selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)}</b>
              </div>
              <div className="map-coordinate-row">
                <span>{language === 'ta' ? 'வெப்பமாக உணரப்படும்' : 'Feels like'}</span>
                <b>{selectedEntry.current.apparent_temperature.toFixed(1)}°C</b>
              </div>
              <div className="map-coordinate-row">
                <span>{t(language, 'humidity')}</span>
                <b>{selectedEntry.current.relative_humidity_2m}%</b>
              </div>
              <p className="map-model-note">{t(language, 'modelSignal')}</p>
            </>
          ) : (
            <div className="map-detail-empty">
              <span className="map-empty-icon"><LocateFixed size={21} /></span>
              <h3>{selected ? (language === 'ta' ? selected.name_ta : selected.name) : t(language, 'choose')}</h3>
              <p>{t(language, 'mapCopy')}</p>
            </div>
          )}
        </aside>
      </div>
      <div className="map-legend" aria-label="Heat risk map legend">
        {(['low', 'moderate', 'high', 'extreme'] as const).map((level) => (
          <span key={level}><i style={{ backgroundColor: riskColours[level] }} />{t(language, level === 'low' ? 'lowRisk' : level === 'moderate' ? 'moderate' : level === 'high' ? 'highRisk' : 'extreme')}</span>
        ))}
        <span><i className="legend-unavailable" />{t(language, 'missingRisk')}</span>
      </div>
    </section>
  )
}
