// Lecturas pequeñas y sincronización diferencial de capas. No escribe en la BD.
import {randomUUID} from 'node:crypto'
export const SYNC_VERSION=1
const INSTANCE=randomUUID()
export const MAP_DATASETS=['urbanizaciones','lotes','puntos','areas']
const lotActions=new Set(['creacion_lotes','modificacion_lotes','eliminacion_lotes','cambio_estado_lote','importacion_masiva_lotes','registro_titular_lote','edicion_titular_lote','vencimiento_reserva'])
const urbanActions=new Set(['creacion_urbanizaciones','modificacion_urbanizaciones','eliminacion_urbanizaciones','importacion_plano_geojson','precios_generales'])
const pointActions=new Set(['creacion_puntos','modificacion_puntos','eliminacion_puntos'])
const noMapActions=new Set(['creacion_cotizacion','creacion_usuario','modificacion_usuario','eliminacion_usuario','modificacion_contacto_usuario','recuperacion_contrasena'])
const DATASET_FOR_ACTION=action=>{
  if(lotActions.has(action))return ['lotes']
  if(action==='precios_generales')return ['urbanizaciones','lotes']
  if(urbanActions.has(action))return ['urbanizaciones','lotes','areas']
  if(pointActions.has(action))return ['puntos']
  if(noMapActions.has(action))return []
  // Una nueva acción desconocida nunca omite datos por error.
  return MAP_DATASETS
}
export function revisionToken(audit,actions,instance=INSTANCE){
  const latest=audit.findLast(entry=>actions.has(entry.accion))
  return instance+':'+(latest?.id||'initial')
}
export function changedDatasets(audit,actions,since,instance=INSTANCE){
  const token=revisionToken(audit,actions,instance)
  if(since===token)return {token,changed:[]}
  if(typeof since!=='string'||!since.startsWith(instance+':'))return {token,changed:[...MAP_DATASETS]}
  const lastId=since.slice(instance.length+1)
  const index=audit.findIndex(entry=>entry.id===lastId&&actions.has(entry.accion))
  // Una versión perdida por depuración, reinicio o cliente nuevo obliga a recargar.
  if(index<0)return {token,changed:[...MAP_DATASETS]}
  const changed=new Set()
  for(let i=index+1;i<audit.length;i++){
    const action=audit[i].accion
    if(actions.has(action))for(const key of DATASET_FOR_ACTION(action))changed.add(key)
  }
  return {token,changed:MAP_DATASETS.filter(key=>changed.has(key))}
}
export function mapSnapshot(db,actions,since){
  const {token,changed}=changedDatasets(db.audit,actions,since)
  return {syncVersion:SYNC_VERSION,token,datasets:Object.fromEntries(changed.map(key=>[key,db.collections[key]||{type:'FeatureCollection',features:[]}]))}
}
