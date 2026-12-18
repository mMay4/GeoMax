import {categoryOf} from './notification-view.js'
import {whatsappUrl,expiredMessage,quoteReminderMessage,sellerMessage} from './reservas.js'

export function requestedDestination(note){
  const category=categoryOf(note)
  if(category==='cotizaciones')return {kind:'quote',id:note.quoteId||null,module:'cotizaciones'}
  if(category==='estados'||note.tipo==='reserva_vencida')return {kind:'lot',id:note.lotId||null,module:'lotes'}
  return {kind:'module',id:null,module:note.destino||'lotes'}
}
const normalized=v=>String(v||'').trim().toLocaleLowerCase('es-BO')
export function findNotificationLot(features,note){
  if(note.lotId)return features.find(f=>String(f.properties.id)===String(note.lotId))||null
  if(!note.codigo||!note.urbanizacion)return null
  const matches=features.filter(f=>normalized(f.properties.codigo)===normalized(note.codigo)&&normalized(f.properties.urbanizacion)===normalized(note.urbanizacion))
  return matches.length===1?matches[0]:null
}
export function notificationWhatsApp(note,user,now=Date.now()){
  if(!['admin','editor'].includes(user?.rol)||!user.telefono||!note.contacto?.numero)return null
  const {kind}=requestedDestination(note)
  const name=String(note.contacto.nombre||'').trim(),greeting=name?'Estimado/a '+name+':':'Estimado/a cliente:'
  const location=[note.codigo?'lote '+note.codigo:'lote',note.urbanizacion?'de la urbanización '+note.urbanizacion:''].filter(Boolean).join(' ')
  let message
  if(note.tipo==='reserva_vencida')message=expiredMessage(note)
  else if(note.tipo==='cotizacion_por_vencer'&&note.vigente&&Date.parse(note.venceEn)>now&&note.loteDisponible)message=quoteReminderMessage(note)
  else if(kind==='quote'){
    const quote=note.quoteId?' '+note.quoteId:''
    message=greeting+'\n\nLe saludamos de MAX Inversiones. Nos ponemos en contacto para dar seguimiento a su cotización'+quote+' para el '+location+'. Quedamos a su disposición para revisar la disponibilidad y las condiciones vigentes, o atender cualquier consulta.\n\nAtentamente,\nMAX Inversiones'
  }else if(kind==='lot'&&note.contactoActual){
    message=greeting+'\n\nLe saludamos de MAX Inversiones respecto a su '+(note.estadoActual==='vendido'?'compra':'reserva')+' del '+location+'. Estamos a su disposición para cualquier consulta y para coordinar el seguimiento correspondiente.\n\nAtentamente,\nMAX Inversiones'
  }else return null
  return whatsappUrl(note.contacto.numero,sellerMessage(message,user))
}
