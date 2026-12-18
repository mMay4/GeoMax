// Añade únicamente los cambios de integración, sin reemplazar archivos existentes.
import fs from 'node:fs'
import path from 'node:path'
const root=process.cwd()
const headerPath=path.join(root,'src/components/Layout/Header.jsx')
const serverPath=path.join(root,'server/index.mjs')
const oldHeader=fs.readFileSync(headerPath,'utf8')
const oldServer=fs.readFileSync(serverPath,'utf8')
const insert=(text,needle,replacement)=>{
  const idx=text.indexOf(needle)
  if(idx<0||text.indexOf(needle,idx+needle.length)>=0)throw Error('No se encontró un único punto de integración: '+needle.slice(0,100)+'. No se escribieron cambios.')
  return text.slice(0,idx)+replacement+text.slice(idx+needle.length)
}
let header=oldHeader.replace(/\r\n/g,"\n"),server=oldServer.replace(/\r\n/g,"\n")
if(!header.includes('data-geomax-offline')){
  header=insert(header,'    <ReservationNotifications/>',`    <a data-geomax-offline="true" className="gm-header-account" href="/offline/index.html"
      title="Modo sin conexión" aria-label="Modo sin conexión" style={{textDecoration:'none',flexShrink:0}}>
      <span aria-hidden="true" style={{display:'inline'}}>↓</span><span>Sin conexión</span>
    </a>
    <ReservationNotifications/>`)
}
if(!server.includes('// GEOMAX_OFFLINE_V1')){
  server=insert(server,"import http from 'node:http'",`// GEOMAX_OFFLINE_V1
import {offlineSnapshot,offlineLotVersion,validOfflineDraftId} from './offline.mjs'
import http from 'node:http'`)
  server=insert(server,"  if(method==='GET'&&p==='/api/quotes') {",`  if(method==='GET'&&p==='/api/offline/snapshot') {
    const user=requireUser(req,res);if(!user)return
    return send(res,200,offlineSnapshot({user,urbanizaciones:collection('urbanizaciones'),lotes:collection('lotes'),areas:collection('areas')}))
  }
  const offlineReceipt=p.startsWith('/api/offline/receipt/')?p.split('/').pop():''
  if(method==='GET'&&validOfflineDraftId(offlineReceipt)) {
    const user=requireUser(req,res);if(!user)return
    const quote=db.quotes.find(q=>q.offlineDraftId===offlineReceipt&&q.usuarioId===user.id)
    return send(res,200,{saved:!!quote,quoteId:quote?.id||null})
  }
  if(method==='GET'&&p==='/api/quotes') {` )
  server=insert(server,"  if(method==='POST'&&(p==='/api/quotes'||p==='/api/quotes/negotiated')) {\n    const strictQuote=url.pathname==='/api/quotes/negotiated'",`  if(method==='POST'&&(p==='/api/quotes'||p==='/api/quotes/negotiated'||p==='/api/quotes/offline')) {
    const offlineQuote=url.pathname==='/api/quotes/offline'
    const strictQuote=url.pathname==='/api/quotes/negotiated'||offlineQuote`)
  server=insert(server,"    const lot=lookup('lotes',limited(b.lotId,70))\n    if(!lot)throw error(400,'Selecciona un lote registrado.')",`    if(offlineQuote){
      if(!validOfflineDraftId(b.offlineDraftId))throw error(400,'Identificador de borrador inválido.')
      const existing=db.quotes.find(q=>q.offlineDraftId===b.offlineDraftId&&q.usuarioId===u.id)
      if(existing)return send(res,200,{quote:existing,alreadySaved:true})
    }
    const lot=lookup('lotes',limited(b.lotId,70))
    if(!lot)throw error(400,'Selecciona un lote registrado.')
    if(offlineQuote){
      const urban=collection('urbanizaciones').find(f=>f.properties.nombre===lot.properties.urbanizacion)
      if(b.lotVersion!==offlineLotVersion(lot,urban))throw error(409,'El lote cambió desde la última descarga. Actualiza los datos y revisa el borrador antes de emitirlo.')
    }`)
  server=insert(server,"      fecha:issued,usuario:u.usuario,usuarioId:u.id\n    }",`      fecha:issued,usuario:u.usuario,usuarioId:u.id,
      ...(offlineQuote?{offlineDraftId:b.offlineDraftId}:{})
    }`)
}
// Validar ambos archivos antes de escribir. No tocar bases, configuración, variables ni importaciones.
for(const [file,value,previous] of [[headerPath,header,oldHeader],[serverPath,server,oldServer]]){
  const output=previous.includes('\r\n')?value.replace(/\n/g,'\r\n'):value
  if(output!==previous)fs.writeFileSync(file,output,'utf8')
}
console.log('Modo sin conexión integrado en GeoMax. Ejecuta npm run build y node --check server/index.mjs.')
