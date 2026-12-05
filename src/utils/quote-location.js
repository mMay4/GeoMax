// Mapbox/GeoJSON usa [longitud, latitud]; Google Maps espera latitud,longitud.
export function googleMapsUrl(feature){
  const ring=feature?.geometry?.type==='Polygon'?feature.geometry.coordinates?.[0]:null
  if(!Array.isArray(ring)||ring.length<4)return ''
  const valid=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90
  if(!ring.every(valid))return ''
  const first=ring[0],last=ring[ring.length-1]
  const vertices=first[0]===last[0]&&first[1]===last[1]?ring.slice(0,-1):ring
  if(vertices.length<3)return ''
  const [lon,lat]=vertices.reduce(([x,y],p)=>[x+p[0]/vertices.length,y+p[1]/vertices.length],[0,0])
  const url=new URL('https://www.google.com/maps/search/')
  url.searchParams.set('api','1')
  url.searchParams.set('query',`${lat.toFixed(7)},${lon.toFixed(7)}`)
  return url.href
}
