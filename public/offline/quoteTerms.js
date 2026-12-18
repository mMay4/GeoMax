import {calcularFinanciamiento,calcularPrecioContado} from './financing.js'
import {termsForLot} from './commercial.js'

// Contrato común entre formulario, API y registro persistido.
export const QUOTE_TERMS_VERSION=2
export const snapshotKeys=['precio_usd','precio_negociado_usd','descuento_general_pct','cuota_inicial_usd','plazo_meses','tipo_cambio','modalidad_financiamiento','mensualidad_fija_bs','cuota_mensual_bs_exacta','cuota_mensual_bs_fraccion','ultima_cuota_bs_exacta','descuento_contado_pct','precio_contado_usd','promocion']
export function matchesQuoteTerms(saved,expected){
 return snapshotKeys.every(k=>String(saved?.[k]??'')===String(expected?.[k]??''))
}

// Las condiciones negociadas son una instantánea de la cotización, no del lote.
export const quoteFields=['precio_usd','cuota_inicial_usd','plazo_meses','tipo_cambio','modalidad_financiamiento','mensualidad_fija_bs','promocion','descuento_contado_pct']
export function quoteDefaults(p={}){
 return Object.fromEntries(quoteFields.map(k=>[k,p[k]??(k==='modalidad_financiamiento'?'plazo_fijo':'')]))
}
export function quoteTerms(p,overrides={}){
 const merged={...quoteDefaults(p)}
 for(const k of quoteFields)if(overrides[k]!==undefined)merged[k]=overrides[k]
 const modalidad_financiamiento=merged.modalidad_financiamiento
 if(!['plazo_fijo','mensualidad_fija'].includes(modalidad_financiamiento))throw Error('Modalidad de financiación no válida.')
 // Validar el importe negociado y calcular el descuento aplicable a toda modalidad.
 const discount=calcularPrecioContado(merged.precio_usd,overrides.descuento_general_pct??'0')
 const negotiated=calcularFinanciamiento({...merged,precio_usd:discount?.precio_contado_usd??merged.precio_usd})
 const cash=calcularPrecioContado(negotiated.precio_usd,merged.descuento_contado_pct)
 return {...negotiated,modalidad_financiamiento,mensualidad_fija_bs:modalidad_financiamiento==='mensualidad_fija'?String(merged.mensualidad_fija_bs):null,
  precio_negociado_usd:String(merged.precio_usd).trim().replace(',','.'),descuento_general_pct:discount?.descuento_contado_pct??null,
  descuento_contado_pct:cash?.descuento_contado_pct??null,precio_contado_usd:cash?.precio_contado_usd??negotiated.precio_usd,
  promocion:String(merged.promocion??'').trim().slice(0,70)}
}
export function generalReference(plan,surface){
 try{return plan?termsForLot(plan,surface):null}catch{return null}
}
