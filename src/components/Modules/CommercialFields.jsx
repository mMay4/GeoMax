import {useMemo} from 'react'
import {commercialTerms,normalizeGeneral,priceMode,SERVICES,termsForLot,hasPrice} from '../../utils/commercial'
import {formatExactoBoliviano} from '../../utils/financing'
import {generalReference} from '../../utils/quoteTerms'
export const defaultGeneral={superficie_referencia_m2:'200',precio_referencia_usd:'',cuota_inicial_usd:'',plazo_meses:'',tipo_cambio:'7',modalidad_financiamiento:'plazo_fijo',mensualidad_fija_bs:'',descuento_contado_pct:'',promocion:'',servicios:[]}
export default function CommercialFields({value,onChange,general=false,urbanPlan=null,locked=false,original=null}){
 const change=(key,v)=>onChange({...value,[key]:v})
 const mode=value.modo_precio||priceMode(value)
 const inherit=!general&&mode==='general'&&!locked
 const base=useMemo(()=>generalReference(urbanPlan,value.superficie_m2),[urbanPlan,value.superficie_m2])
 const savedPrice=original?.precio_usd||original?.precio||null
 const referencePrice=base?.precio_usd??original?.precio_antes_promocion_usd??savedPrice
 const preview=useMemo(()=>{
  try{if(general){if(!value.precio_referencia_usd)return null;return {data:normalizeGeneral(value)}}
   if(inherit&&urbanPlan)return {data:termsForLot(urbanPlan,value.superficie_m2)}
   if(!value.precio_usd||value.cuota_inicial_usd===''||value.cuota_inicial_usd==null)return null
   return {data:commercialTerms(value)}
  }catch(e){return {error:e.message}}
 },[value,general,inherit,urbanPlan])
 return <div className="gm-stack">
  {!general&&<label>Cotización del lote<select value={mode} disabled={locked&&mode==='general'&&hasPrice(value)} onChange={e=>change('modo_precio',e.target.value)}><option value="general" disabled={!urbanPlan||locked}>General de la urbanización</option><option value="individual">Personalizada de este lote</option></select></label>}
  {!general&&mode==='individual'&&<div className="gm-quote-values-note">
   <strong>Precio de referencia para la promoción (solo lectura)</strong>
   <span>{base?'Tarifa general vigente para '+value.superficie_m2+' m²':original?.precio_antes_promocion_usd?'Precio registrado antes de la modificación individual':'Último precio registrado del lote'}: {referencePrice==null?'No registrado':'US$ '+formatExactoBoliviano(referencePrice)}</span>
   {savedPrice!=null&&<span>Precio vigente del lote al abrir: US$ {formatExactoBoliviano(savedPrice)}</span>}
   {!base&&<small>No hay tarifa general configurada; el precio registrado puede incluir una promoción anterior.</small>}
   {base&&<span>Inicial general: US$ {formatExactoBoliviano(base.cuota_inicial_usd)} · {base.plazo_meses} meses · {formatExactoBoliviano(base.tipo_cambio)} Bs/US$</span>}
  </div>}
  {inherit?<p className="gm-note">{urbanPlan?'El precio se calcula por superficie; el lote hereda los demás términos.':'Aún no se configuraron los precios generales. Puedes guardar el lote y configurar la tarifa después.'}</p>:<>
  {locked&&mode==='general'&&<p className="gm-note">Condiciones congeladas de la reserva o venta; no se actualizarán con el precio general.</p>}
  <fieldset className="gm-quote-terms" disabled={locked&&mode==='general'}>
   <legend>{general?'Tarifa general y financiación':'Condiciones de este lote'}</legend>
   <div className="gm-two-col">
    {general&&<label>Superficie de referencia (m²)<input type="number" min="0.01" step="any" required value={value.superficie_referencia_m2??''} onChange={e=>change('superficie_referencia_m2',e.target.value)}/></label>}
    <label>{general?'Precio de referencia (US$)':'Precio total (US$)'}<input inputMode="decimal" required={general} value={value[general?'precio_referencia_usd':'precio_usd']??''} onChange={e=>change(general?'precio_referencia_usd':'precio_usd',e.target.value)} placeholder={general?"13900":String(referencePrice??'')}/></label>
    <label>Cuota inicial (US$)<input inputMode="decimal" required={general} value={value.cuota_inicial_usd??''} onChange={e=>change('cuota_inicial_usd',e.target.value)}/></label>
    <label>Tipo de cambio (Bs/US$)<input inputMode="decimal" required={general} value={value.tipo_cambio??'7'} onChange={e=>change('tipo_cambio',e.target.value)}/></label>
    <label>Modalidad de financiación<select value={value.modalidad_financiamiento||'plazo_fijo'} onChange={e=>change('modalidad_financiamiento',e.target.value)}><option value="plazo_fijo">Plazo fijo</option><option value="mensualidad_fija">Mensualidad fija</option></select></label>
    {value.modalidad_financiamiento==='mensualidad_fija'?<label>Mensualidad fija (Bs)<input inputMode="decimal" required={general} value={value.mensualidad_fija_bs??''} onChange={e=>change('mensualidad_fija_bs',e.target.value)}/></label>:<label>Plazo (meses)<input type="number" min="1" max="600" required={general} value={value.plazo_meses??''} onChange={e=>change('plazo_meses',e.target.value)}/></label>}
    <label>Descuento al contado (%)<input inputMode="decimal" value={value.descuento_contado_pct??''} onChange={e=>change('descuento_contado_pct',e.target.value)}/></label>
    <label>Plan o promoción<input maxLength={70} value={value.promocion??''} onChange={e=>change('promocion',e.target.value)}/></label>
   </div>
   {!general&&mode==='individual'&&<label>Motivo del precio individual<input maxLength={200} value={value.motivo_precio??''} onChange={e=>change('motivo_precio',e.target.value)}/></label>}
   <div className="gm-quote-services"><strong>Servicios confirmados</strong>{SERVICES.map(service=><label className="gm-quote-check" key={service}><input type="checkbox" checked={(value.servicios||[]).includes(service)} onChange={e=>change('servicios',e.target.checked?[...new Set([...(value.servicios||[]),service])]:(value.servicios||[]).filter(x=>x!==service))}/>{service}</label>)}</div>
  </fieldset></>}
  {preview?.error&&<p className="gm-error">{preview.error}</p>}
  {preview?.data&&<div className="gm-financing-result">
   {general&&<strong>Precio por m²: US$ {Number(preview.data.precio_m2_usd).toLocaleString('es-BO',{maximumFractionDigits:6})}</strong>}
   <span>Precio total: US$ {formatExactoBoliviano(preview.data.precio_usd)} · Inicial: US$ {formatExactoBoliviano(preview.data.cuota_inicial_usd)}</span>
   <strong>Mensualidad: Bs {formatExactoBoliviano(preview.data.cuota_mensual_bs_exacta)} · {preview.data.plazo_meses} meses</strong>
   {preview.data.ultima_cuota_bs_exacta!=null&&<span>Última cuota: Bs {formatExactoBoliviano(preview.data.ultima_cuota_bs_exacta)}</span>}
   <small>El precio por superficie se expresa en centavos de US$. La financiación conserva su valor exacto, sin interés.</small>
  </div>}
 </div>
}
