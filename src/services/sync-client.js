import {api,getToken} from './api.js'
export const ACTIVE_INTERVAL=2500
export const BACKGROUND_INTERVAL=15000
export const SYNC_DATASETS=['urbanizaciones','lotes','puntos','areas']
export function syncDelay(visible,failures=0){
  const base=visible?ACTIVE_INTERVAL:BACKGROUND_INTERVAL
  return failures?Math.min(30000,Math.max(base,ACTIVE_INTERVAL*2**Math.min(4,failures))):base
}
async function requestSync(path){
  const token=getToken()
  if(!token)throw Error('Inicia sesión nuevamente.')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),12000)
  try{
    const r=await fetch('/api/sync/'+path,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:controller.signal})
    if(!r.ok){const err=Error('No se pudo sincronizar GeoMax ('+r.status+').');err.status=r.status;throw err}
    let data
    try{data=await r.json()}catch{const err=Error('El servidor no admite la sincronización rápida.');err.code='unsupported';throw err}
    if(data.syncVersion!==1||typeof data.token!=='string'){const err=Error('El servidor aún no tiene la sincronización rápida.');err.code='unsupported';throw err}
    return data
  }finally{clearTimeout(timeout)}
}
export const fetchRevision=()=>requestSync('revision')
const validCollection=c=>c?.type==='FeatureCollection'&&Array.isArray(c.features)
async function legacyMap(){
  const [urbanizaciones,lotes,puntos,areas]=await Promise.all([api('/urbanizaciones'),api('/lots'),api('/puntos'),api('/areas')])
  return {token:'',data:{urbanizaciones,lotes,puntos,areas},changed:[...SYNC_DATASETS]}
}
export async function loadMapSnapshot(since='',previous=null){
  try{
    const result=await requestSync('map?since='+encodeURIComponent(previous?since:''))
    if(!result.datasets||typeof result.datasets!=='object')throw Error('Respuesta cartográfica incompleta.')
    const changed=Object.keys(result.datasets)
    if(changed.some(k=>!SYNC_DATASETS.includes(k)||!validCollection(result.datasets[k])))throw Error('Capa cartográfica inválida.')
    const data={...previous,...result.datasets}
    if(!SYNC_DATASETS.every(k=>validCollection(data[k])))throw Error('Faltan capas cartográficas. Reintenta la descarga.')
    return {token:result.token,data,changed}
  }catch(e){
    // Durante un despliegue gradual, el frontend nuevo sigue sirviendo con el backend anterior.
    if(e.status===404||e.status===405||e.code==='unsupported')return legacyMap()
    throw e
  }
}
