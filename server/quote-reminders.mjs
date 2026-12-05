import {randomUUID} from 'node:crypto'

export const QUOTE_REMINDER_TYPE='cotizacion_por_vencer'
const DAY=86400000

// Las cotizaciones antiguas sin vigencia conocida no reciben alertas inventadas.
export function quoteDeadline(quote){
  if(quote.validaHasta){
    const timestamp=Date.parse(quote.validaHasta)
    return Number.isFinite(timestamp)?timestamp:null
  }
  const issued=Date.parse(quote.fecha||'')
  const days=Number(quote.vigencia_cotizacion_dias)
  return Number.isFinite(issued)&&Number.isInteger(days)&&days>=1&&days<=365?issued+days*DAY:null
}

// Se conserva el identificador en la cotización aunque se depure la bitácora de avisos.
export function createQuoteReminders(db, current=Date.now()){
  const existing=new Set(db.notifications.filter(n=>n.tipo===QUOTE_REMINDER_TYPE).map(n=>n.quoteId))
  let count=0
  for(const quote of db.quotes){
    const deadline=quoteDeadline(quote)
    if(deadline===null||deadline<=current||deadline-current>DAY||quote.avisoVencimientoId||existing.has(quote.id))continue
    const id=randomUUID()
    db.notifications.push({id,fecha:new Date(current).toISOString(),tipo:QUOTE_REMINDER_TYPE,
      quoteId:quote.id,lotId:quote.lotId,codigo:quote.codigo,urbanizacion:quote.urbanizacion,
      venceEn:new Date(deadline).toISOString(),mensaje:`La cotización ${quote.id} vence en las próximas 24 horas.`,leidoPor:[]})
    quote.avisoVencimientoId=id
    existing.add(quote.id)
    count++
  }
  return count
}

export function quoteReminderDetails(note,quote,lot,current=Date.now()){
  const deadline=quoteDeadline(quote||{})
  const active=deadline!==null&&deadline>current
  const available=lot?.properties?.estado==='disponible'&&lot.properties.comercializable!==false
  return {...note,
    venceEn:deadline===null?note.venceEn:new Date(deadline).toISOString(),
    vigente:active,loteDisponible:available,
    mensaje:active?'La cotización vence en las próximas 24 horas.': 'La vigencia de esta cotización ha finalizado.',
    promocion:quote?.promocion||'',
    contacto:quote?{nombre:quote.cliente||'',numero:quote.contacto||''}:null}
}
