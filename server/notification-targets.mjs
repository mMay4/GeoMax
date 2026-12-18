import {categoryOf,stateTransition} from '../src/utils/notification-view.js'

// Resolver una vez por petición, sin consultar la BD ni modificar eventos antiguos.
// Nunca elegir por fecha aproximada o por código de lote sin urbanización.
const idKey=v=>String(v??'')
const textKey=v=>String(v??'').trim().toLocaleLowerCase('es-BO')
const pair=(codigo,urbanizacion)=>JSON.stringify([textKey(codigo),textKey(urbanizacion)])
const auditKey=(fecha,actor,accion)=>JSON.stringify([fecha,actor,accion])
function append(map,key,value){const items=map.get(key)||[];items.push(value);map.set(key,items)}
const unique=items=>items?.length===1?items[0]:null

export function createNotificationTargets(db){
  const lots=new Map(),byCode=new Map(),quotes=new Map(),operations=new Map(),audit=new Map()
  for(const f of db.collections?.lotes?.features||[]){
    lots.set(idKey(f.properties.id),f)
    append(byCode,pair(f.properties.codigo,f.properties.urbanizacion),f)
  }
  for(const q of db.quotes||[])quotes.set(idKey(q.id),q)
  for(const op of db.operations||[])operations.set(idKey(op.id),op)
  for(const a of db.audit||[]){
    if(!['creacion_cotizacion','cambio_estado_lote'].includes(a.accion))continue
    if(a.fecha&&a.usuarioId&&a.referencia)append(audit,auditKey(a.fecha,a.usuarioId,a.accion),idKey(a.referencia))
  }
  return function targets(note,canManage){
    const category=categoryOf(note)
    const auditRef=note.actorId&&note.fecha?unique([...new Set(audit.get(auditKey(note.fecha,note.actorId,note.accion))||[])]):null
    if(category==='cotizaciones'){
      const quoteId=idKey(note.quoteId||auditRef)
      const quote=quotes.get(quoteId)
      if(!quote)return quoteId?{quoteId}:{}
      return {quoteId:quote.id,lotId:quote.lotId,codigo:quote.codigo||note.codigo,urbanizacion:quote.urbanizacion||note.urbanizacion,
        ...(canManage?{contacto:{nombre:quote.cliente||'',numero:quote.contacto||''},promocion:quote.promocion||''}:{})}
    }
    if(category!=='estados'&&note.tipo!=='reserva_vencida')return {}
    const explicit=idKey(note.lotId||auditRef)
    // Si hay un identificador histórico, no sustituirlo por otro lote con el mismo código.
    const lot=explicit?lots.get(explicit):note.codigo&&note.urbanizacion?unique(byCode.get(pair(note.codigo,note.urbanizacion))):null
    if(!lot)return explicit?{lotId:explicit}:{}
    const p=lot.properties,result={lotId:p.id,codigo:p.codigo,urbanizacion:p.urbanizacion}
    // En avisos de estados se ofrece el contacto vigente, no se atribuye al cambio histórico.
    if(canManage&&category==='estados'&&['reservado','vendido'].includes(p.estado)){
      const op=operations.get(idKey(p.ultimaOperacionId))
      if(op&&idKey(op.lotId)===idKey(p.id)&&op.tipo===p.estado&&op.persona?.numero){
        result.contacto={nombre:op.persona.nombre||'',apellido:op.persona.apellido||'',numero:op.persona.numero}
        result.contactoActual=true
        result.estadoActual=p.estado
      }
    }
    return result
  }
}
