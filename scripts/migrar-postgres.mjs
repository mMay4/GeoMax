/** Ejecutar localmente con el backend detenido. No importa ni modifica la base local. */
import fs from 'node:fs'
import { connectPostgres } from '../server/postgres-store.mjs'
const args=process.argv.slice(2)
const apply=args.includes('--aplicar')
const fileArg=args.find(a=>!a.startsWith('--'))
const file=fileArg||new URL('../server/data/geomax-local.json',import.meta.url)
let store
try {
  const data=JSON.parse(fs.readFileSync(file,'utf8'))
  if(!Array.isArray(data.users)||!data.users.some(u=>u.rol==='admin'&&u.activo!==false&&typeof u.hash==='string'&&/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(u.hash)))
    throw new Error('La copia debe contener un administrador activo con hash original; un respaldo administrativo sin hashes no sirve.')
  for(const key of ['urbanizaciones','lotes','puntos','areas']) {
    if(!Array.isArray(data.collections?.[key]?.features)) throw new Error(`Colección faltante: ${key}`)
  }
  for(const key of ['audit','quotes','operations','notifications']) {
    if(!Array.isArray(data[key])) throw new Error(`Registro faltante: ${key}`)
  }
  console.log('Copia local validada (conteos, sin datos personales):',{
    usuarios:data.users.length, urbanizaciones:data.collections.urbanizaciones.features.length,
    lotes:data.collections.lotes.features.length, cotizaciones:data.quotes.length,
    operaciones:data.operations.length, bitacora:data.audit.length
  })
  if(!apply) console.log('Vista previa: no se realizó ninguna conexión ni escritura. Usa --aplicar para migrar.')
  else {
    if(!process.env.GEOMAX_DATABASE_URL || process.env.GEOMAX_DB_SSL!=='require')
      throw new Error('Configura .env.migracion con la URL externa y GEOMAX_DB_SSL=require.')
    const url=new URL(process.env.GEOMAX_DATABASE_URL)
    if(!['postgres:','postgresql:'].includes(url.protocol)||['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname)||!url.hostname.includes('.'))
      throw new Error('Se requiere una URL externa PostgreSQL válida.')
    store=await connectPostgres({initialize:true})
    await store.save(data,{onlyIfEmpty:true})
    const saved=await store.load()
    console.log('Migración confirmada. Usuarios:',saved.users.length,'Lotes:',saved.collections.lotes.features.length,'Cotizaciones:',saved.quotes.length)
  }
}catch(e){console.error('Migración no completada:',e.message);process.exitCode=1}
finally{await store?.close()}
