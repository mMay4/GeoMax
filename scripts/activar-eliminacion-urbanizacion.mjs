import fs from 'node:fs'
const server='server/index.mjs',front='src/components/Modules/CatalogManager.jsx'
const marker='// GEOMAX_URBAN_DELETE_V1'
const changes=[]
function replaceOnce(source,before,after,label){
  const start=source.indexOf(before)
  if(start<0||source.indexOf(before,start+before.length)>=0)throw Error('No se encontró el punto de integración: '+label)
  return source.slice(0,start)+after+source.slice(start+before.length)
}
function prepare(file,edit){
  const raw=fs.readFileSync(file,'utf8')
  const s=raw.replace(/\r\n/g,'\n')
  if(s.includes(marker)){console.log('Ya instalado: '+file);return}
  const next=edit(s)
  changes.push({file,raw,next:raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next})
}
try{
  fs.accessSync('server/urban-delete.mjs')
  prepare(server,s=>{
    if(!s.includes('async function audit(')||!s.includes('async function save()')||!s.includes('function enqueue(')||!s.includes('pgStore.backup(db)'))
      throw Error('La versión del servidor no contiene la cola de operaciones y los respaldos de importación. Envía server/index.mjs para adaptar el cambio.')
    s=replaceOnce(s,"import './config.mjs'","import './config.mjs'\n"+marker+"\nimport {planUrbanDeletion,publicUrbanDeletion,confirmUrbanDeletion,applyUrbanDeletion} from './urban-delete.mjs'",'importaciones del servidor')
    const anchor="  const generalMatch=p.match("
    return replaceOnce(s,anchor,`  // Eliminación completa, únicamente para nuevas urbanizaciones sin historial comercial.
  const urbanDeleteMatch=p.match(/^\\/api\\/urbanizaciones\\/([\\w-]+)\\/eliminacion-definitiva$/)
  if(urbanDeleteMatch && ['GET','POST'].includes(method)){
    const actor=requireUser(req,res,['admin']);if(!actor)return
    const urbanId=urbanDeleteMatch[1]
    const confirmation=method==='POST'?await body(req):null
    // Se calcula nuevamente en la cola de escritura antes de respaldar/eliminar.
    const seedIds=seedCollection('urbanizaciones').features.map(f=>String(f.properties.id))
    const deletion=planUrbanDeletion(db,urbanId,seedIds)
    if(method==='GET')return send(res,200,publicUrbanDeletion(deletion))
    confirmUrbanDeletion(deletion,confirmation)
    // Respaldo privado usando la misma infraestructura de importación masiva.
    if(pgStore)await pgStore.backup(db)
    else{
      const dir=path.join(ROOT,'server','backups','urbanizaciones')
      fs.mkdirSync(dir,{recursive:true,mode:0o700})
      fs.writeFileSync(path.join(dir,\`antes-eliminacion-\${Date.now()}-\${id()}.json\`),JSON.stringify(db,null,2),{flag:'wx',mode:0o600})
    }
    const result=applyUrbanDeletion(db,deletion,confirmation)
    await audit(actor,'eliminacion_urbanizaciones',deletion.name,urbanId,{description:'eliminó una urbanización sin historial comercial ('+result.lotes+' lotes y '+result.areas+' áreas)'})
    return send(res,200,result)
  }
`+anchor,'rutas de urbanizaciones')
  })
  prepare(front,s=>{
    const start=s.indexOf('  const remove=async f=>{')
    const end=s.indexOf('  const importGeo=',start)
    if(start<0||end<0||s.indexOf('  const remove=async f=>{',start+1)>=0)throw Error('No se encontró la acción Eliminar en CatalogManager.jsx.')
    return s.slice(0,start)+`  ${marker}
  const remove=async f=>{
    if(busy)return
    setError('');setNotice('')
    if(type==='urbanizaciones'){
      if(!admin){setError('Solo el administrador puede eliminar una urbanización.');return}
      setBusy(true)
      try{
        const route='/urbanizaciones/'+encodeURIComponent(f.properties.id)+'/eliminacion-definitiva'
        const preview=await api(route)
        if(!preview.allowed){setError(preview.reasons.join(' '));return}
        const typed=window.prompt('Se eliminará definitivamente «'+preview.name+'» junto con '+preview.lotCount+' lotes y '+preview.areaCount+' áreas. No se eliminarán otras urbanizaciones. Se guardará un respaldo.\\n\\nPara confirmar, escribe el nombre exacto de la urbanización:')
        if(typed===null)return
        if(typed!==preview.name){setError('El nombre no coincide. No se eliminó nada.');return}
        const result=await api(route,{method:'POST',body:{confirmName:typed,fingerprint:preview.fingerprint}})
        await load();actualizarDatos()
        setNotice('Urbanización eliminada: '+result.lotes+' lotes y '+result.areas+' áreas. Respaldo guardado.')
      }catch(e){setError(e.message)}finally{setBusy(false)}
      return
    }
    if(!window.confirm(\`¿Eliminar \${config.label} «\${f.properties.nombre||f.properties.codigo}»? Esta operación quedará en bitácora.\`))return
    try{await api(\`/\${type}/\${f.properties.id}\`,{method:'DELETE'});await load();actualizarDatos();setNotice('Registro eliminado.');setError('')}
    catch(e){setError(e.message)}
  }
`+s.slice(end)
  })
  // No escribir si un punto de adaptación no coincide.
  const written=[]
  try{
    for(const c of changes){fs.writeFileSync(c.file,c.next,'utf8');written.push(c);console.log('Actualizado: '+c.file)}
  }catch(e){for(const c of written)fs.writeFileSync(c.file,c.raw,'utf8');throw e}
  console.log('Instalación finalizada. Actualiza tanto Vercel como Render.')
}catch(e){console.error('No se pudo instalar:',e.message);process.exitCode=1}
