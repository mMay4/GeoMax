export const NOTIFICATION_CATEGORIES=[
  ['todas','Todas'],['cotizaciones','Cotizaciones'],['estados','Cambios de estado'],
  ['reservas','Reservas'],['precios','Precios'],['lotes','Datos de lotes'],
  ['urbanizaciones','Urbanizaciones'],['puntos','Puntos de interés'],['usuarios','Usuarios'],['otros','Otros']
]
export const NOTIFICATION_CATEGORY_IDS=new Set(NOTIFICATION_CATEGORIES.filter(([key])=>key!=='todas').map(([key])=>key))
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const stateLabels={disponible:'Disponible',reservado:'Reservado',vendido:'Vendido',pendiente:'Por confirmar'}
export function stateTransition(note){
  const prev=norm(note?.estadoAnterior),next=norm(note?.estadoNuevo)
  if(stateLabels[prev]&&stateLabels[next]&&prev!==next)return {previous:prev,target:next}
  const match=norm(note?.mensaje).match(/\b(disponible|reservado|vendido|pendiente)\s*(?:→|->)\s*(disponible|reservado|vendido|pendiente)\b/)
  return match&&match[1]!==match[2]?{previous:match[1],target:match[2]}:null
}
export function categoryOf(note){
  if(NOTIFICATION_CATEGORY_IDS.has(note?.categoria))return note.categoria
  const type=norm(note?.tipo),action=norm(note?.accion),message=norm(note?.mensaje),destination=norm(note?.destino)
  if(type.startsWith('cotizacion')||action.includes('cotizacion')||destination==='cotizaciones')return 'cotizaciones'
  if(type==='reserva_vencida'||action==='vencimiento_reserva')return 'reservas'
  if(action==='cambio_estado_lote'||stateTransition(note))return 'estados'
  if(action==='precios_generales'||(/actualizo el precio|condiciones comerciales del lote/.test(message)&&action!=='importacion_masiva_lotes'))return 'precios'
  if(action.includes('urbanizaciones')||action==='importacion_plano_geojson'||destination==='urbanizaciones')return 'urbanizaciones'
  if(action.endsWith('_puntos')||destination==='puntos')return 'puntos'
  if(action.endsWith('_usuario')||destination==='usuarios')return 'usuarios'
  if(action.includes('lote')||destination==='lotes'||action==='importacion_masiva_lotes')return 'lotes'
  return 'otros'
}
export const categoryLabel=key=>NOTIFICATION_CATEGORIES.find(([k])=>k===key)?.[1]||'Otros'
export const stateLabel=v=>stateLabels[v]||v
export function titleOf(note,now=Date.now()){
  if(note.tipo==='cotizacion_por_vencer')return note.vigente&&Date.parse(note.venceEn)>now?'Cotización por vencer':'Cotización vencida'
  if(note.tipo==='reserva_vencida')return 'Reserva vencida'
  const category=categoryOf(note)
  return ({estados:'Cambio de estado',cotizaciones:'Nueva cotización',precios:'Precio actualizado',lotes:'Actualización de lote',urbanizaciones:'Actualización de urbanización',puntos:'Punto de interés actualizado',usuarios:'Actualización de usuarios',otros:'Cambio en GeoMax'})[category]||'Cambio en GeoMax'
}
export function summaryOf(note){
  return [note.codigo,note.urbanizacion].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')||note.actor||'GeoMax'
}
export const matchesCategory=(note,category)=>category==='todas'||categoryOf(note)===category
