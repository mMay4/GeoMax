import {quoteDefaults,quoteTerms,QUOTE_TERMS_VERSION,matchesQuoteTerms} from './quoteTerms.js'
export {quoteDefaults,quoteTerms,QUOTE_TERMS_VERSION,matchesQuoteTerms}
export const snapshotValid=s=>s?.schema===1&&s.quoteTermsVersion===QUOTE_TERMS_VERSION&&typeof s.owner?.id==='string'&&['admin','editor','lector'].includes(s.owner.role)&&Number.isFinite(Date.parse(s.downloadedAt))&&Number.isFinite(Date.parse(s.expiresAt))&&Array.isArray(s.urbanizaciones)&&Array.isArray(s.lotes)&&Array.isArray(s.areas)
export const snapshotFresh=(s,now=Date.now())=>snapshotValid(s)&&now>=Date.parse(s.downloadedAt)-300000&&now<Date.parse(s.expiresAt)
export const canQuote=(s,lot)=>snapshotFresh(s)&&['admin','editor'].includes(s.owner.role)&&lot?.estado==='disponible'&&lot.comercializable===true&&!!lot.manzano&&Number(lot.superficie_m2)>0&&!!lot.version
export function draftStatus(d,s){
  const lot=s.lotes.find(l=>l.id===d.lotId)
  if(!lot||lot.estado!=='disponible'||!lot.comercializable)return {code:'blocked',label:'Lote no disponible'}
  if(lot.version!==d.lotVersion)return {code:'changed',label:'Datos modificados; revisar'}
  return {code:'ready',label:'Pendiente de enviar'}
}
export const draftTerms=(lot,form)=>quoteTerms(lot,form)
export const money=(value,prefix='US$')=>value===undefined||value===null||value===''?'Sin dato':prefix+' '+String(value).replace('.',',')
export const dateLabel=v=>new Date(v).toLocaleString('es-BO',{timeZone:'America/La_Paz',dateStyle:'short',timeStyle:'short'})
