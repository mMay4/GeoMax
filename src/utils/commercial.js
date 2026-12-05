import {calcularFinanciamiento,calcularPrecioContado} from './financing.js'
export const SERVICES=['Tendido eléctrico','Tanque de agua','Papeles al día']
export const commercialKeys=['precio_usd','cuota_inicial_usd','plazo_meses','tipo_cambio','promocion','servicios','descuento_contado_pct','modalidad_financiamiento','mensualidad_fija_bs','cuota_mensual_bs_exacta','cuota_mensual_bs_fraccion','saldo_usd_exacto','ultima_cuota_bs_exacta','motivo_precio','modo_precio']
export const editableState=p=>['disponible','pendiente'].includes(p.estado)
const text=v=>String(v??'').trim()
export const hasPrice=p=>[p.precio_usd,p.precio,p.cuota_inicial_usd,p.plazo_meses,p.promocion].some(v=>v!==undefined&&v!==null&&v!=='')
export const priceMode=p=>p.modo_precio|| (hasPrice(p)||!editableState(p)&&['reservado','vendido'].includes(p.estado)?'individual':'general')
export function commercialTerms(p){
 const modalidad_financiamiento=p.modalidad_financiamiento==='mensualidad_fija'?'mensualidad_fija':'plazo_fijo'
 const financing=calcularFinanciamiento({...p,modalidad_financiamiento})
 const cash=calcularPrecioContado(financing.precio_usd,p.descuento_contado_pct)
 if(!Array.isArray(p.servicios??[])||(p.servicios??[]).some(s=>!SERVICES.includes(s)))throw Error('Servicios no válidos.')
 return {...financing,modalidad_financiamiento,mensualidad_fija_bs:modalidad_financiamiento==='mensualidad_fija'?text(p.mensualidad_fija_bs):null,promocion:text(p.promocion).slice(0,70),servicios:[...new Set(p.servicios||[])],descuento_contado_pct:cash?.descuento_contado_pct??null}
}
export function normalizeGeneral(p){
 const surface=Number(p.superficie_referencia_m2)
 if(!Number.isFinite(surface)||surface<=0||surface>1e9)throw Error('La superficie de referencia debe ser positiva.')
 const terms=commercialTerms({...p,precio_usd:p.precio_referencia_usd})
 return {...terms,superficie_referencia_m2:surface,precio_referencia_usd:terms.precio_usd,precio_m2_usd:Number(terms.precio_usd)/surface}
}
function decimalFraction(value){
 const [digits,exponent='0']=String(value).trim().replace(',','.').toLowerCase().split('e')
 const [whole,part='']=digits.split('.')
 if(!/^\d+$/.test(whole)||!/^\d*$/.test(part)||!/^[-+]?\d+$/.test(exponent))throw Error('Importe o superficie inválida.')
 const scale=part.length-Number(exponent),v=BigInt(whole+part)
 return scale>=0?[v,10n**BigInt(scale)]:[v*10n**BigInt(-scale),1n]
}
export function termsForLot(plan,surface){
 if(!plan)throw Error('Configura primero los precios generales de esta urbanización.')
 const n=Number(surface)
 if(!Number.isFinite(n)||n<=0)throw Error('El lote necesita una superficie positiva.')
 // Redondeo del precio comercial a centavos; la mensualidad conserva el cálculo exacto.
 const [p,pd]=decimalFraction(plan.precio_referencia_usd),[a,ad]=decimalFraction(n),[r,rd]=decimalFraction(plan.superficie_referencia_m2)
 const num=p*a*rd*100n,den=pd*ad*r
 const cents=(2n*num+den)/(2n*den),price=`${cents/100n}.${String(cents%100n).padStart(2,'0')}`
 return {...commercialTerms({...plan,precio_usd:price}),modo_precio:'general',motivo_precio:''}
}
export const snapshotTerms=p=>Object.fromEntries(commercialKeys.filter(k=>p[k]!==undefined).map(k=>[k,structuredClone(p[k])]))
