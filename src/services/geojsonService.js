export async function loadGeoJSON(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`No se pudo cargar el recurso GeoJSON: ${url}`)
  return response.json()
}

const PROXIMITY = '-65.2627,-19.0476'
const SEARCH_RADIUS = 40000
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const validCenter = center => Array.isArray(center) && center.length >= 2 && center.slice(0, 2).every(Number.isFinite) && Math.abs(center[0]) <= 180 && Math.abs(center[1]) <= 90
const categoryGroups = [
  { re: /^(hospital(?:es)?|centros? de salud|clinicas?)$/, categories: 'healthcare.hospital,healthcare.clinic_or_praxis', aliases: 'hospital clinic doctor healthcare clinica salud' },
  { re: /^aeropuertos?$/, categories: 'airport', aliases: 'airport aerodrome aeropuerto' },
  { re: /^(paradas?( de (bus|micro|transporte))?|transporte publico|terminal(?:es)?( de buses)?)$/, categories: 'public_transport', aliases: 'bus transit railway transport parada terminal' },
  { re: /^(tiendas?|comercios?|negocios?)$/, categories: 'commercial', aliases: 'shop store retail commercial tienda comercio' },
  { re: /^supermercados?$/, categories: 'commercial.supermarket', aliases: 'supermarket grocery supermercado' },
  { re: /^(colegios?|escuelas?|universidades?)$/, categories: 'education', aliases: 'school college university education colegio escuela universidad' },
  { re: /^farmacias?$/, categories: 'healthcare.pharmacy', aliases: 'pharmacy chemist farmacia' },
  { re: /^(restaurantes?|cafeterias?)$/, categories: 'catering', aliases: 'restaurant cafe food restaurante cafeteria' },
]
const findCategory = query => categoryGroups.find(group => group.re.test(normalize(query)))
function matches(query, ...values) {
  const haystack = normalize(values.filter(Boolean).join(' '))
  const term = normalize(query)
  const group = findCategory(term)
  return haystack.includes(term) || Boolean(group && group.aliases.split(' ').some(alias => haystack.includes(alias)))
}
function result(id, label, center, source) {
  return label && validCenter(center) ? { id, place_name: label, center: center.slice(0, 2), source } : null
}

// Solo se leen puntos de interés, nunca las colecciones de lotes o urbanizaciones.
export function registeredPoiResults(collection, query) {
  return (collection?.features || []).flatMap(feature => {
    const p = feature.properties || {}
    if (feature.geometry?.type !== 'Point' || !p.nombre || !matches(query, p.nombre, p.tipo, p.descripcion)) return []
    const item = result(`poi-${p.id || p.nombre}`, `${p.nombre}${p.tipo ? ` · ${p.tipo}` : ''}`, feature.geometry.coordinates, 'GeoMax · Punto de interés')
    return item ? [item] : []
  })
}

// Complemento sin otra clave: exclusivamente etiquetas públicas del mapa base cargado.
export function visibleMapPoiResults(map, query) {
  if (!map) return []
  try {
    const allowed = new Set(['poi_label', 'airport_label', 'transit_stop_label'])
    const sources = map.getStyle()?.sources || {}
    const pairs = new Map()
    for (const layer of map.getStyle()?.layers || []) {
      const sourceLayer = layer['source-layer']
      if (allowed.has(sourceLayer) && sources[layer.source]?.type === 'vector' && (sources[layer.source]?.url || '').startsWith('mapbox://')) {
        pairs.set(`${layer.source}:${sourceLayer}`, [layer.source, sourceLayer])
      }
    }
    const items = []
    for (const [source, sourceLayer] of pairs.values()) {
      for (const feature of map.querySourceFeatures(source, { sourceLayer })) {
        const p = feature.properties || {}
        const name = p.name_es || p.name || p.name_en
        if (!name || feature.geometry?.type !== 'Point' || !matches(query, name, p.maki, p.class, p.type, p.category, sourceLayer)) continue
        const item = result(`map-${sourceLayer}-${feature.id || name}`, name, feature.geometry.coordinates, 'Mapbox')
        if (item) items.push(item)
      }
    }
    return uniquePlaces(items).slice(0, 10)
  } catch { return [] }
}

export function uniquePlaces(items) {
  const seen = new Set()
  return items.filter(item => {
    if (!item || !validCenter(item.center)) return false
    const key = `${normalize(item.place_name.split(' · ')[0])}:${item.center.map(n => n.toFixed(4)).join(',')}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function coordinateResult(query) {
  const parts = query.trim().split(',').map(x => x.trim())
  if (parts.length !== 2 || !parts.every(x => x !== '' && Number.isFinite(Number(x)))) return null
  const [first, second] = parts.map(Number)
  const center = Math.abs(first) > 90 && Math.abs(second) <= 90 ? [first, second] : [second, first]
  const item = result('typed-coordinates', `Coordenadas: ${center[1].toFixed(6)}, ${center[0].toFixed(6)}`, center, 'Coordenadas')
  if (!item) throw new Error('Las coordenadas están fuera del rango válido.')
  return item
}

async function fetchJson(url, message, signal) {
  const timeout = AbortSignal.timeout(12000)
  const response = await fetch(url, {signal: signal ? AbortSignal.any([signal, timeout]) : timeout})
  if (!response.ok) throw new Error(message)
  return response.json()
}

// Mapbox Geocoding v6: solo calles y direcciones. No devuelve POI.
export async function geocodeSucre(query, token, {autocomplete = false, signal} = {}) {
  const text = query.trim()
  if (!text) return []
  const coords = coordinateResult(text)
  if (coords) return [coords]
  if (!token) return []
  const params = new URLSearchParams({ q: text, access_token: token, autocomplete: String(autocomplete), limit: '6', country: 'bo', proximity: PROXIMITY, language: 'es', types: 'street,address' })
  const data = await fetchJson(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, 'No fue posible consultar calles y direcciones en Mapbox.', signal)
  return (data.features || []).flatMap(feature => {
    const p = feature.properties || {}
    if (!['street','address'].includes(p.feature_type)) return []
    const item = result(p.mapbox_id || feature.id, p.full_address || [p.name,p.place_formatted].filter(Boolean).join(', '), feature.geometry?.coordinates, 'Mapbox')
    return item ? [item] : []
  })
}

// Proveedor opcional para buscar establecimientos más allá de los mosaicos cargados.
// No se usa Nominatim público ni se envían registros internos a terceros.
export async function searchPublicPoi(query, apiKey, {autocomplete = false, signal} = {}) {
  if (!apiKey) return []
  const group = findCategory(query)
  const params = new URLSearchParams({ apiKey, limit: '10', bias: `proximity:${PROXIMITY}` })
  let url
  if (group) {
    params.set('categories', group.categories)
    params.set('filter', `circle:${PROXIMITY},${SEARCH_RADIUS}`)
    url = `https://api.geoapify.com/v2/places?${params}`
  } else {
    params.set('text', query.trim())
    params.set('type', 'amenity')
    params.set('filter', 'countrycode:bo')
    params.set('lang', 'es')
    params.set('format', 'geojson')
    url = `https://api.geoapify.com/v1/geocode/${autocomplete ? 'autocomplete' : 'search'}?${params}`
  }
  const data = await fetchJson(url, 'No fue posible consultar los puntos de interés externos.', signal)
  return (data.features || []).flatMap(feature => {
    const p = feature.properties || {}
    if (!group && p.result_type !== 'amenity') return []
    const name = p.name || p.address_line1 || p.formatted
    if (!name) return []
    const label = [name, p.address_line2].filter(Boolean).join(' · ')
    const item = result(p.place_id || feature.id || label, label, feature.geometry?.coordinates, 'Geoapify · OpenStreetMap')
    return item ? [item] : []
  })
}
