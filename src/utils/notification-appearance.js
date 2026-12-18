import {categoryOf,stateTransition,stateLabel,titleOf,summaryOf} from './notification-view.js'

// El color expresa el tipo de aviso, no reemplaza el estado comercial del lote.
export function notificationAppearance(note,now=Date.now()){
  const category=categoryOf(note),transition=stateTransition(note)
  let title=titleOf(note,now),tone='info'
  if(transition){
    title=({disponible:'Lote disponible',reservado:'Lote reservado',vendido:'Lote vendido',pendiente:'Lote por confirmar'})[transition.target]||title
    tone=['disponible','vendido'].includes(transition.target)?'success':'warning'
  }else if(note.tipo==='cotizacion_por_vencer'){
    tone=note.vigente&&Date.parse(note.venceEn)>now?'warning':'danger'
  }else if(note.tipo==='reserva_vencida'){
    tone='warning'
  }else if(String(note.accion||'').startsWith('eliminacion_')){
    tone='danger'
  }else if(category==='cotizaciones'){
    tone='success'
  }
  const subject=summaryOf(note)
  const subtitle=subject+(transition?' · '+stateLabel(transition.previous)+' → '+stateLabel(transition.target):'')
  return {tone,title,subject,subtitle}
}
