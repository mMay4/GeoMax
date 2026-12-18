// Instala cambios puntuales sobre los archivos actuales, sin reemplazar el proyecto.
import fs from 'node:fs'
import path from 'node:path'

const root=process.cwd()
const solo=process.argv.includes('--solo-sincronizacion')
const edits=[]
function update(file,marker,transform){
  const full=path.join(root,file)
  const original=fs.readFileSync(full,'utf8')
  if(original.includes(marker)){console.log('Ya aplicado:',file);return}
  const normalized=original.replace(/\r\n/g,'\n')
  function replace(source,before,after){
    const first=source.indexOf(before)
    if(first<0||source.indexOf(before,first+before.length)!==-1)
      throw Error('No se encontró un punto de instalación único en '+file+': '+before.slice(0,90))
    return source.slice(0,first)+after+source.slice(first+before.length)
  }
  const result=transform(normalized,replace)
  edits.push({full,file,original,result:original.includes('\r\n')?result.replace(/\n/g,'\r\n'):result})
}

try{
  for(const file of ['server/fast-sync.mjs','src/hooks/useFastSync.js','src/services/sync-client.js'])fs.accessSync(path.join(root,file))
  update('server/index.mjs','// GEOMAX_FAST_SYNC_V1',(s,r)=>{
    s=r(s,"import http from 'node:http'", "// GEOMAX_FAST_SYNC_V1\nimport {SYNC_VERSION,revisionToken,mapSnapshot} from './fast-sync.mjs'\nimport http from 'node:http'")
    s=r(s,'async function boot() {',`// Lee solo el estado confirmado; espera las escrituras, sin duplicar la BD.
function enqueueRead(task) {
  const next=pending.then(task)
  pending=next.catch(()=>{})
  return next
}
function routeFastSync(req,res) {
  const url=new URL(req.url,'http://localhost')
  const user=requireUser(req,res)
  if(!user)return
  if(url.pathname==='/api/sync/revision')
    return send(res,200,{syncVersion:SYNC_VERSION,token:revisionToken(db.audit,syncActions)})
  return send(res,200,mapSnapshot(db,syncActions,url.searchParams.get('since')||''))
}
async function boot() {`)
    s=r(s,'    enqueue(()=>route(req,res)).catch(e=>{',`    const fast=req.method==='GET'&&['/api/sync/revision','/api/sync/map'].includes(String(req.url).split('?')[0])
    const execution=fast?enqueueRead(()=>routeFastSync(req,res)):enqueue(()=>route(req,res))
    execution.catch(e=>{`)
    return s
  })
  update('src/components/Reservations/ReservationNotifications.jsx','// GEOMAX_FAST_SYNC_V1',(s,r)=>{
    s=r(s,"import {api} from '../../services/api'","import {api} from '../../services/api'\n// GEOMAX_FAST_SYNC_V1\nimport useFastSync from '../../hooks/useFastSync.js'")
    const anchor=s.split('\n').find(line=>line.includes('const last=useRef(null),pollRef=useRef(null)'))
    if(!anchor)throw Error('Se necesita la actualización Notificaciones V2 para instalar la sincronización rápida.')
    s=r(s,anchor,anchor+'\n  const {available:fastAvailable,ready:fastReady}=useFastSync(user?.id,user?.rol,actualizarLotes,pollRef)')
    s=r(s,'if(!previous||retryRefresh||revision!==previous.revision)actualizarLotes()','if(!fastAvailable.current&&(!previous||retryRefresh||revision!==previous.revision))actualizarLotes()')
    s=r(s,"'Actualización cada 10 s'","(fastReady?'Sincronización rápida · 2,5 s':'Actualización cada 10 s')")
    return s
  })
  if(!solo)update('src/hooks/useLayers.js','// GEOMAX_FAST_SYNC_V1',(s,r)=>{
    s=r(s,"import { api } from '../services/api'","// GEOMAX_FAST_SYNC_V1\nimport {loadMapSnapshot} from '../services/sync-client.js'")
    s=r(s,'function installGeoLayers(map, data, visibility, selectedFeature) {','function installGeoLayers(map, data, visibility, selectedFeature, changed = null) {')
    s=r(s,'      existing.setData(data[name] || EMPTY_COLLECTION)','      if (!changed || changed.includes(name)) existing.setData(data[name] || EMPTY_COLLECTION)')
    s=r(s,'  const dataRef = useRef(null)','  const dataRef = useRef(null)\n  const mapTokenRef = useRef(\'\')\n  const pendingRenderRef = useRef(false)')
    s=r(s,'    dataRef.current = null\n    const restore','    dataRef.current = null\n    mapTokenRef.current = \'\'\n    pendingRenderRef.current = false\n    const restore')
    s=r(s,'        installGeoLayers(map, dataRef.current, visibilityRef.current, selectedRef.current)\n      } catch','        installGeoLayers(map, dataRef.current, visibilityRef.current, selectedRef.current)\n        pendingRenderRef.current = false\n      } catch')
    s=r(s,"if (dataRef.current && !map.getSource('lotes')) restore()","if (dataRef.current && (pendingRenderRef.current || !map.getSource('lotes'))) restore()")
    s=r(s,'      dataRef.current = null\n    }','      dataRef.current = null\n      mapTokenRef.current = \'\'\n      pendingRenderRef.current = false\n    }')
    s=r(s,'    let active = true\n    const refresh','    let active = true, timer, failures = 0\n    const refresh')
    s=r(s,`        const [urbanizaciones, lotes, puntos, areas] = await Promise.all([
          api('/urbanizaciones'), api('/lots'), api('/puntos'), api('/areas')
        ])
        if (!active) return
        dataRef.current = { urbanizaciones, lotes, puntos, areas }
        try {
          installGeoLayers(map, dataRef.current, visibilityRef.current, selectedRef.current)`,`        const result = await loadMapSnapshot(mapTokenRef.current, dataRef.current)
        if (!active) return
        mapTokenRef.current = result.token
        dataRef.current = result.data
        failures = 0
        try {
          installGeoLayers(map, dataRef.current, visibilityRef.current, selectedRef.current, pendingRenderRef.current ? null : result.changed)
          pendingRenderRef.current = false`)
    s=r(s,'          // Si setStyle está en curso, el listener style.load lo restaurará.','          pendingRenderRef.current = true\n          // Si setStyle está en curso, el listener style.load lo restaurará.')
    s=r(s,"        if (active) console.error('GeoMax: no se pudieron cargar las capas', error)",`        if (active) {
          if (import.meta.env.DEV) console.warn('GeoMax: reintentando actualización del mapa', error)
          timer=setTimeout(refresh,Math.min(30000,3000*2**Math.min(4,failures++)))
        }`)
    s=r(s,'    return () => { active = false }','    return () => { active = false; clearTimeout(timer) }')
    return s
  })
  // Todos los puntos de instalación verificados antes de tocar archivos.
  const written=[]
  try{
    for(const edit of edits){
      written.push(edit)
      fs.writeFileSync(edit.full,edit.result,'utf8')
      console.log('Actualizado:',edit.file)
    }
  }catch(e){for(const edit of written)fs.writeFileSync(edit.full,edit.original,'utf8');throw e}
  console.log(solo?'Sincronización rápida instalada; se conserva la carga cartográfica original.':'Sincronización rápida y capas diferenciales instaladas.')
  console.log('Ejecuta npm run build y despliega el backend y el frontend.')
}catch(e){
  console.error('No se pudo instalar: '+e.message)
  console.error('No se aplicaron cambios parciales. Revisa que estés en la raíz de GeoMax y que tengas Notificaciones V2. Si solo difiere useLayers.js, prueba --solo-sincronizacion.')
  process.exitCode=1
}
