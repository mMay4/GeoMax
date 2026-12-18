// GeoMax modo de campo: nunca enviar datos de titulares, usuarios, operaciones o historial.
import {createHash} from 'node:crypto'
import {quoteDefaults, QUOTE_TERMS_VERSION} from '../src/utils/quoteTerms.js'
export const OFFLINE_VERSION = 1
export const OFFLINE_EXPIRY_MS = 72 * 60 * 60 * 1000
const string = (v, max=120) => typeof v === 'string' || typeof v === 'number' ? String(v).slice(0,max) : ''
const fields = ['precio_usd','cuota_inicial_usd','plazo_meses','tipo_cambio','modalidad_financiamiento','mensualidad_fija_bs','promocion','descuento_contado_pct','cuota_mensual_bs_exacta','ultima_cuota_bs_exacta','modo_precio']
const textFields=(p,keys)=>Object.fromEntries(keys.map(k=>[k,string(p[k])]))
const knownServices=new Set(['Tendido eléctrico','Tanque de agua','Papeles al día'])
const knownStates=new Set(['disponible','reservado','vendido','pendiente'])
function geometry(g) {
  if(!g || !['Polygon','MultiPolygon'].includes(g.type))return null
  const point=p=>Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90?[p[0],p[1]]:null
  const polygon=rings=>{
    if(!Array.isArray(rings)||!rings.length)return null
    const result=[]
    for(const ring of rings){
      if(!Array.isArray(ring)||ring.length<4)return null
      const points=ring.map(point)
      if(points.some(p=>!p))return null
      result.push(points)
    }
    return result
  }
  if(g.type==='Polygon'){const coords=polygon(g.coordinates);return coords?{type:g.type,coordinates:coords}:null}
  if(!Array.isArray(g.coordinates)||!g.coordinates.length)return null
  const coords=g.coordinates.map(polygon)
  return coords.some(p=>!p)?null:{type:g.type,coordinates:coords}
}
function protectedKind(p) {
  const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('_',' ')
  const text=[p.tipo,p.categoria,p.clasificacion,p.clase,p.uso_suelo,p.tipo_uso,p.uso,p.nombre].map(norm).join(' ')
  if(/area[s]? verde|zona[s]? verde/.test(text))return 'verde'
  if(/equipamiento/.test(text))return 'equipamiento'
  if(/\b(via[s]?|calle[s]?|avenida[s]?|camino[s]?)\b/.test(text))return 'via'
  if(p.solo_lectura===true || p.comercializable===false || /area[s]? protegida/.test(text))return 'protegida'
  return ''
}
const safeArea=(f)=>({id:string(f.properties?.id),urbanizacion:string(f.properties?.urbanizacion),kind:protectedKind(f.properties||{})||'protegida',geometry:geometry(f.geometry)})
const safeUrban=f=>({id:string(f.properties?.id),nombre:string(f.properties?.nombre),geometry:geometry(f.geometry)})
function sanitizedLot(f){
  const p=f.properties||{}
  const defaults=quoteDefaults(p)
  const kind=protectedKind(p)
  return {id:string(p.id),codigo:string(p.codigo),manzano:string(p.manzano),urbanizacion:string(p.urbanizacion),superficie_m2:string(p.superficie_m2),estado:knownStates.has(p.estado)?p.estado:'pendiente',kind,comercializable:!kind,geometry:geometry(f.geometry),...textFields({...defaults,...p},fields),servicios:Array.isArray(p.servicios)?p.servicios.filter(x=>knownServices.has(x)):[]}
}
export function offlineLotVersion(f,urban){
  const lot=sanitizedLot(f)
  const plan=urban?.properties?.condiciones_generales||{}
  // Incluye condiciones base, ubicación, estado, superficie y datos comerciales.
  const general=textFields(plan,[...fields,'precio_referencia_usd','superficie_referencia_m2'])
  return createHash('sha256').update(JSON.stringify({lot,general})).digest('hex')
}
export function offlineSnapshot({user,urbanizaciones,lotes,areas,now=new Date()}){
  const urb=urbanizaciones.map(safeUrban).filter(f=>f.id&&f.nombre)
  const byName=new Map(urbanizaciones.map(f=>[f.properties?.nombre,f]))
  const records=lotes.map(f=>({...sanitizedLot(f),version:offlineLotVersion(f,byName.get(f.properties?.urbanizacion))})).filter(f=>f.id&&f.urbanizacion)
  return {schema:OFFLINE_VERSION,quoteTermsVersion:QUOTE_TERMS_VERSION,downloadedAt:now.toISOString(),expiresAt:new Date(now.getTime()+OFFLINE_EXPIRY_MS).toISOString(),owner:{id:string(user.id),role:string(user.rol)},urbanizaciones:urb,lotes:records,areas:areas.map(safeArea).filter(f=>f.geometry&&f.urbanizacion)}
}
export const validOfflineDraftId=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v)
