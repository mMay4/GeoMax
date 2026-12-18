import {createHash} from 'node:crypto'

const keyOf=f=>String(f?.properties?.id??'')
const nameOf=f=>String(f?.properties?.nombre??'')
const normalize=s=>String(s??'').trim().normalize('NFC').toLocaleLowerCase('es')
const error=(status,message)=>Object.assign(new Error(message),{status})
const safeStates=new Set(['disponible','pendiente'])
const requiredCollections=['urbanizaciones','lotes','areas']
const hasValue=x=>x!==null&&x!==undefined&&x!==''&&x!==false
const commercialFields=['ultimaOperacionId','reservaVenceEn','fecha_venta','titular','comprador','persona','contacto','cliente','nombre_comprador','ci_comprador','telefono_comprador']

// La planificación es solo lectura. Por defecto se rechaza cualquier dato incompleto.
// Solo urbanizaciones creadas por el sistema (URB- seguido de 8 dígitos hexadecimales).
export function planUrbanDeletion(db,id,seedIds=[]){
  if(!requiredCollections.every(k=>Array.isArray(db?.collections?.[k]?.features)) ||
     !Array.isArray(db?.quotes)||!Array.isArray(db?.operations))
    throw error(503,'No se pudo comprobar el inventario comercial completo. No se eliminó nada.')
  const {urbanizaciones,lotes,areas}=db.collections
  const urban=urbanizaciones.features.find(f=>keyOf(f)===String(id))
  if(!urban)throw error(404,'Urbanización no encontrada.')
  const name=nameOf(urban),normalized=normalize(name)
  if(!normalized)throw error(409,'La urbanización no tiene un nombre válido.')
  if(urbanizaciones.features.filter(f=>normalize(nameOf(f))===normalized).length!==1)
    throw error(409,'Hay urbanizaciones con el mismo nombre. No se puede identificar de forma segura.')
  const matches=f=>normalize(f?.properties?.urbanizacion)===normalized ||
    String(f?.properties?.urbanizacion??'')===String(id) ||
    String(f?.properties?.urbanizacionId??'')===String(id)
  const selectedLots=lotes.features.filter(matches),selectedAreas=areas.features.filter(matches)
  const ids=new Set(selectedLots.map(keyOf))
  if(ids.has('')||ids.size!==selectedLots.length||selectedAreas.some(f=>!keyOf(f))||
    new Set(selectedAreas.map(keyOf)).size!==selectedAreas.length)
    throw error(409,'Hay identificadores incompletos o duplicados. No se eliminó nada.')
  if(lotes.features.some(f=>!matches(f)&&ids.has(keyOf(f))))
    throw error(409,'Un identificador de lote está compartido con otra urbanización. No se eliminó nada.')
  const linked=record=>ids.has(String(record?.lotId??'')) ||
    normalize(record?.urbanizacion)===normalized ||
    String(record?.urbanizacionId??'')===String(id)
  const quoteCount=db.quotes.filter(linked).length,operationCount=db.operations.filter(linked).length
  const protectedLots=selectedLots.filter(f=>{
    const p=f.properties||{}
    return !safeStates.has(p.estado)||commercialFields.some(k=>hasValue(p[k]))
  }).length
  const seeded=!/^URB-[0-9A-F]{8}$/i.test(String(id))||seedIds.map(String).includes(String(id))
  const reasons=[]
  if(seeded)reasons.push('La eliminación completa se limita a urbanizaciones nuevas creadas desde GeoMax; las urbanizaciones iniciales están protegidas.')
  if(protectedLots)reasons.push(protectedLots+' lote(s) tienen un estado o datos comerciales que deben conservarse.')
  if(quoteCount)reasons.push(quoteCount+' cotización(es) asociada(s), incluidas las vencidas.')
  if(operationCount)reasons.push(operationCount+' reserva(s), venta(s) u operación(es) histórica(s) asociada(s).')
  const fingerprint=createHash('sha256').update(JSON.stringify({
    urban,selectedLots,selectedAreas,quoteCount,operationCount,protectedLots,seeded
  })).digest('hex')
  return {id:String(id),name,lotCount:selectedLots.length,areaCount:selectedAreas.length,
    quoteCount,operationCount,allowed:!reasons.length,reasons,fingerprint,
    // Interno para borrar SOLO las referencias planificadas.
    selectedLots,selectedAreas,urban}
}

export function publicUrbanDeletion(plan){
  const {selectedLots,selectedAreas,urban,...result}=plan
  return result
}

export function confirmUrbanDeletion(plan,confirmation){
  if(!plan.allowed)throw error(409,plan.reasons.join(' '))
  if(confirmation?.confirmName!==plan.name)throw error(400,'Escribe el nombre exacto de la urbanización.')
  if(confirmation?.fingerprint!==plan.fingerprint)throw error(409,'La urbanización cambió. Vuelve a abrir la confirmación.')
}

// El servidor llama a esta función después de validar y guardar un respaldo.
// No modifica cotizaciones, operaciones, usuarios, puntos ni avisos históricos.
export function applyUrbanDeletion(db,plan,confirmation){
  confirmUrbanDeletion(plan,confirmation)
  const lots=new Set(plan.selectedLots),areas=new Set(plan.selectedAreas)
  db.collections.lotes.features=db.collections.lotes.features.filter(f=>!lots.has(f))
  db.collections.areas.features=db.collections.areas.features.filter(f=>!areas.has(f))
  db.collections.urbanizaciones.features=db.collections.urbanizaciones.features.filter(f=>f!==plan.urban)
  return {ok:true,lotes:plan.lotCount,areas:plan.areaCount}
}
