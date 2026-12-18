import {categoryOf, stateTransition, NOTIFICATION_CATEGORY_IDS} from '../src/utils/notification-view.js'
export function notificationMeta(note){
  const transition=stateTransition(note)
  return {categoria:categoryOf(note),...(transition?{estadoAnterior:transition.previous,estadoNuevo:transition.target}:{})}
}
export function publicSharedNote(note,userId){
  return {id:note.id,fecha:note.fecha,tipo:note.tipo,actor:note.actor,accion:note.accion,
    codigo:note.codigo,urbanizacion:note.urbanizacion,mensaje:note.mensaje,destino:note.destino,
    leida:(note.leidoPor||[]).includes(userId),...notificationMeta(note)}
}
export function notificationSelection(visible,userId,category='todas',limit=50,unreadOnly=false){
  if(category!=='todas'&&!NOTIFICATION_CATEGORY_IDS.has(category))category='todas'
  limit=Math.min(3000,Math.max(1,Math.floor(Number(limit)||50)))
  let unread=0
  const filtered=[]
  const categoryCounts={todas:0}
  for(const note of visible){
    const read=(note.leidoPor||[]).includes(userId),key=categoryOf(note)
    if(!read)unread++
    if(unreadOnly&&read)continue
    categoryCounts.todas++;categoryCounts[key]=(categoryCounts[key]||0)+1
    if(category==='todas'||key===category)filtered.push(note)
  }
  filtered.reverse().sort((a,b)=>Number((a.leidoPor||[]).includes(userId))-Number((b.leidoPor||[]).includes(userId)))
  const latestChange=visible.findLast(n=>n.tipo==='cambio_compartido'||n.tipo==='reserva_vencida')
  const latestStateChange=visible.findLast(n=>categoryOf(n)==='estados')
  return {notes:filtered.slice(0,limit),total:filtered.length,categoryCounts,unread,latestChange,latestStateChange}
}
export function markAllVisible(visible,userId){
  let marked=0
  for(const note of visible){
    if(!Array.isArray(note.leidoPor))note.leidoPor=[]
    if(!note.leidoPor.includes(userId)){note.leidoPor.push(userId);marked++}
  }
  return marked
}
