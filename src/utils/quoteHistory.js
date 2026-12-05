// Las fechas del historial se filtran por día calendario en Bolivia.
const calendar=new Intl.DateTimeFormat('en-CA',{timeZone:'America/La_Paz',year:'numeric',month:'2-digit',day:'2-digit'})
const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
function timestamp(value){
  if(value==null||value==='')return null
  const date=new Date(value)
  return Number.isFinite(date.getTime())?date.getTime():null
}
export function quoteCalendarDate(value){
  if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return timestamp(value)==null?'':value
  const time=timestamp(value)
  if(time===null)return ''
  const parts=Object.fromEntries(calendar.formatToParts(time).map(({type,value})=>[type,value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}
export function filterQuoteHistory(quotes,{search='',from='',to='',order='recent'}={}){
  if(from&&to&&from>to)return []
  const tokens=normalize(search).split(/\s+/).filter(Boolean)
  return quotes.filter(q=>{
    const haystack=normalize([q.cliente,q.promocion,q.id,q.codigo,q.urbanizacion,q.contacto].join(' '))
    if(!tokens.every(token=>haystack.includes(token)))return false
    if(from||to){
      const date=quoteCalendarDate(q.fecha)
      if(!date||(from&&date<from)||(to&&date>to))return false
    }
    return true
  }).sort((a,b)=>{
    const at=timestamp(a.fecha),bt=timestamp(b.fecha)
    if(at===null)return bt===null?0:1
    if(bt===null)return -1
    return order==='oldest'?at-bt:bt-at
  })
}
