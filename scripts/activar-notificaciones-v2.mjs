// Integra solo el backend de notificaciones sin reemplazar server/index.mjs.
import fs from 'node:fs'
import path from 'node:path'
const file=path.resolve('server/index.mjs')
const original=fs.readFileSync(file,'utf8'),nl=original.includes('\r\n')?'\r\n':'\n'
let source=original.replace(/\r\n/g,'\n')
function replace(from,to){
 const index=source.indexOf(from)
 if(index<0||source.indexOf(from,index+from.length)>=0)throw Error('No se encontró un punto único de integración: '+from.slice(0,115)+'. No se modificó server/index.mjs.')
 source=source.slice(0,index)+to+source.slice(index+from.length)
}
if(source.includes('// GEOMAX_NOTIFICATIONS_V2')){
 console.log('Notificaciones V2 ya integradas.');process.exit(0)
}
replace("import http from 'node:http'",`// GEOMAX_NOTIFICATIONS_V2
import {notificationMeta,publicSharedNote,notificationSelection,markAllVisible} from './notifications.mjs'
import http from 'node:http'`)
replace("  db.notifications.push({id:id(),fecha:entry.fecha,tipo:'cambio_compartido',actorId:user.id,", "  const note={id:id(),fecha:entry.fecha,tipo:'cambio_compartido',actorId:user.id,")
replace("    destino:personnel?'usuarios':action==='creacion_cotizacion'?'cotizaciones':action.endsWith('_puntos')?'puntos':isUrban?'urbanizaciones':'lotes'})",`    destino:personnel?'usuarios':action==='creacion_cotizacion'?'cotizaciones':action.endsWith('_puntos')?'puntos':isUrban?'urbanizaciones':'lotes'}
  db.notifications.push({...note,...notificationMeta(note)})`)
// Las cotizaciones compartidas muestran únicamente el lote, no el cliente.
replace("  const codigo=String(lot?.properties?.codigo||urban?.properties?.nombre", "  const quote=action==='creacion_cotizacion'?db.quotes.find(q=>q.id===entry.referencia):null\n  const codigo=String(lot?.properties?.codigo||quote?.codigo||urban?.properties?.nombre")
replace("  const urbanizacion=String(lot?.properties?.urbanizacion||'').slice(0,120)", "  const urbanizacion=String(lot?.properties?.urbanizacion||quote?.urbanizacion||'').slice(0,120)")
// La edición completa silenciaba el aviso real de estado. Emitirlo una vez.
const stateLine=source.split('\n').find(line=>line.includes("await audit(u,'cambio_estado_lote'")&&line.includes('{notify:false}'))
if(!stateLine)throw Error('No se encontró el aviso de cambio de estado en edición completa. No se modificó server/index.mjs.')
replace(stateLine,stateLine.replace(',{notify:false}','').replace('old.properties.codigo','fresh.properties.codigo'))
const editLine=source.split('\n').find(line=>line.includes("await audit(u,'modificacion_'+key,oldName,fid,")&&line.includes('description:transaction?'))
if(!editLine)throw Error('No se encontró el aviso original de edición. No se modificó server/index.mjs.')
replace(editLine,"      await audit(u,'modificacion_'+key,oldName,fid,{notify:!transaction||priceChanged,description:priceChanged?'actualizó el precio o las condiciones comerciales del lote':undefined})")
// Cada transición masiva genera un aviso, sin copiar la BD por fila.
replace("        if(c.target==='vendido')lp.modo_precio='individual'\n      }",`        if(c.target==='vendido')lp.modo_precio='individual'
        addSharedChange({fecha:now(),accion:'cambio_estado_lote',detalle:lp.codigo+': '+c.previous+' → '+c.target,referencia:String(c.id)},actor)
      }`)
const start=source.indexOf("  if(method==='GET'&&p==='/api/notifications') {")
const end=source.indexOf("  const readNotification=",start)
if(start<0||end<0||source.indexOf("  if(method==='GET'&&p==='/api/notifications') {",start+1)>=0)throw Error('No se encontró el bloque original de notificaciones; no se modificó server/index.mjs.')
source=source.slice(0,start)+`  if(method==='GET'&&p==='/api/notifications') {
    const u=requireUser(req,res);if(!u)return
    const canManage=['admin','editor'].includes(u.rol)
    if(canManage)await remindExpiringQuotes()
    const latest=db.audit.findLast(a=>syncActions.has(a.accion))
    const visible=db.notifications.filter(note=>sharedChangeVisible(note,u))
    const category=url.searchParams.get('category')||'todas'
    const selection=notificationSelection(visible,u.id,category,url.searchParams.get('limit'),url.searchParams.get('unread')==='1')
    const items=selection.notes.map(note=>{
      const leida=(note.leidoPor||[]).includes(u.id)
      if(note.tipo==='cambio_compartido')return publicSharedNote(note,u.id)
      const meta=notificationMeta(note)
      const base={id:note.id,fecha:note.fecha,tipo:note.tipo,codigo:note.codigo,urbanizacion:note.urbanizacion,mensaje:note.mensaje,leida,...meta}
      if(!canManage)return base
      if(note.tipo===QUOTE_REMINDER_TYPE){
        const quote=db.quotes.find(q=>q.id===note.quoteId)
        const details=quoteReminderDetails(note,quote,lookup('lotes',note.lotId))
        return {...base,quoteId:note.quoteId,venceEn:details.venceEn,vigente:details.vigente,loteDisponible:details.loteDisponible,mensaje:details.mensaje,promocion:details.promocion,contacto:details.contacto}
      }
      if(note.tipo==='reserva_vencida'){
        const op=db.operations.find(item=>item.id===note.operationId)
        return {...base,contacto:op?{nombre:op.persona?.nombre,apellido:op.persona?.apellido,numero:op.persona?.numero}:null}
      }
      return base
    })
    const newest=selection.latestChange
    const latestChangeNote=newest?publicSharedNote(newest,u.id):null
    return send(res,200,{notifications:items,unread:selection.unread,total:selection.total,categoryCounts:selection.categoryCounts,notificationsVersion:2,revision:latest?.id||'',latestChange:newest?.id||'',latestChangeNote,latestStateChange:selection.latestStateChange?.id||'',latestStateChangeNote:selection.latestStateChange?publicSharedNote(selection.latestStateChange,u.id):null})
  }
  if(method==='POST'&&p==='/api/notifications/read-all'){
    const u=requireUser(req,res);if(!u)return
    const visible=db.notifications.filter(note=>sharedChangeVisible(note,u))
    const marked=markAllVisible(visible,u.id)
    if(marked)await save()
    return send(res,200,{ok:true,marked,unread:0})
  }
`+source.slice(end)
fs.writeFileSync(file,nl==='\r\n'?source.replace(/\n/g,'\r\n'):source,'utf8')
console.log('Notificaciones V2 integradas. Ejecuta node --check server/index.mjs y npm run build.')
