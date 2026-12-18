import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {flushSync} from 'react-dom'
import {filterQuoteHistory} from '../../utils/quoteHistory'
import './quote-history.css'
import {api,logAction} from '../../services/api'
import {dateBO,money} from '../../utils/export'
import {useAuth} from '../../context/AuthContext'
import {useMapContext} from '../../context/MapContext'
import Icon from '../Common/Icon'
import PrintLetterhead from './PrintLetterhead'
import {printQuote} from '../../utils/quote-print'
import {googleMapsUrl} from '../../utils/quote-location'
import {QUOTE_CONTACT_COUNTRIES,formatQuoteContact,splitQuoteContact} from '../../utils/quote-contact'
import {formatExactoBoliviano} from '../../utils/financing'
import {quoteDefaults,quoteTerms,generalReference,QUOTE_TERMS_VERSION,matchesQuoteTerms} from '../../utils/quoteTerms'

const shortDate=(value)=>new Date(value).toLocaleDateString('es-BO',{timeZone:'America/La_Paz'})
function usd(v){return v===null||v===undefined||v===''?'Sin precio':`US$ ${formatExactoBoliviano(v)}`}
function cuotaExacta(v){return v===null||v===undefined?'Sin calcular':`Bs ${formatExactoBoliviano(v)}`}
function bboxOf(features){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const feature of features){
    const ring=feature?.geometry?.type==='Polygon'?feature.geometry.coordinates?.[0]:null
    if(!ring)continue
    for(const [x,y] of ring){
      if(x<minX)minX=x
      if(y<minY)minY=y
      if(x>maxX)maxX=x
      if(y>maxY)maxY=y
    }
  }
  if(!Number.isFinite(minX))return null
  return {minX,minY,maxX,maxY}
}
function projectPoint(point,bbox,width,height,pad){
  const [x,y]=point
  const w=Math.max(1,bbox.maxX-bbox.minX)
  const h=Math.max(1,bbox.maxY-bbox.minY)
  const px=pad+((x-bbox.minX)/w)*(width-pad*2)
  const py=height-pad-((y-bbox.minY)/h)*(height-pad*2)
  return [px,py]
}
function pathFromRing(ring,bbox,width,height,pad){
  if(!ring?.length)return ''
  return ring.map((point,index)=>{
    const [x,y]=projectPoint(point,bbox,width,height,pad)
    return `${index===0?'M':'L'}${x.toFixed(2)} ${y.toFixed(2)}`
  }).join(' ')+' Z'
}
function centroidOf(feature){
  const ring=feature?.geometry?.type==='Polygon'?feature.geometry.coordinates?.[0]:null
  if(!ring?.length)return null
  let x=0,y=0,count=0
  for(const point of ring.slice(0,-1)){
    x+=point[0];y+=point[1];count++
  }
  return count?[x/count,y/count]:ring[0]
}
function stateLabel(state=''){
  const normalized=String(state).toLowerCase()
  if(normalized==='disponible')return 'DISPONIBLE'
  if(normalized==='reservado')return 'RESERVADO'
  if(normalized==='vendido')return 'VENDIDO'
  return normalized.toUpperCase()||'—'
}
function QuoteMapPreview({selectedLot}) {
  const [imageFailed, setImageFailed] = useState(false)
  const token = import.meta.env.VITE_MAPBOX_TOKEN?.trim()
  const ring = selectedLot?.geometry?.type === 'Polygon'
    ? selectedLot.geometry.coordinates?.[0] : null
  const imageUrl = useMemo(() => {
    if (!ring?.length || !token || token === 'pega_aqui_tu_token_publico_de_mapbox') return ''
    const center = centroidOf(selectedLot)
    if (!center) return ''
    const overlay = {
      type: 'Feature',
      properties: {
        stroke: '#FC8801', 'stroke-width': 5,
        fill: '#FAD006', 'fill-opacity': 0.26
      },
      geometry: {type: 'Polygon', coordinates: [ring]}
    }
    // Imagen satelital de Mapbox, centrada en el lote; independiente de la vista del geovisor.
    return `https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/geojson(${encodeURIComponent(JSON.stringify(overlay))})/${center[0]},${center[1]},20,0/800x340@2x?access_token=${encodeURIComponent(token)}`
  }, [selectedLot, token])

  useEffect(() => setImageFailed(false), [imageUrl])

  if (!ring?.length) {
    return <div className="gm-quote-sheet__map-empty">Ubicación del lote no disponible.</div>
  }

  const lotBox = bboxOf([selectedLot])
  const width = 800, height = 340, pad = 35
  const lotPath = pathFromRing(ring, lotBox, width, height, pad)
  return (
    <div className="gm-quote-sheet__map">
      {imageUrl && !imageFailed ? (
        <img
          className="gm-quote-sheet__satellite"
          src={imageUrl}
          onError={() => setImageFailed(true)}
          alt="Vista satelital del lote seleccionado"
        />
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Lote seleccionado">
          <rect width={width} height={height} fill="#eef3ea"/>
          <path d={lotPath} fill="#FAD006" fillOpacity="0.38" stroke="#FC8801" strokeWidth="5" />
        </svg>
      )}
    </div>
  )
}

const naturalSorter=new Intl.Collator('es',{numeric:true,sensitivity:'base'})
const isQuotable=f=>f?.properties?.estado==='disponible'&&!f.properties.solo_lectura&&f.properties.comercializable!==false&&!['area_verde','area_equipamiento','equipamiento','via','vía','vias'].includes(f.properties.tipo)
const emptyQuote=()=>({lotId:'',cliente:'',contacto:'',observaciones:'',vigencia_dias:'',descuento_general_pct:'',...quoteDefaults()})
const withSelectedLot=(previous,f)=>({...previous,...quoteDefaults(f?.properties),lotId:f?.properties?.id||'',descuento_general_pct:''})

// GEOMAX_NOTIFICATION_LINKS_V1
export default function QuotesPanel({requestedLotId=null,clearRequestedLotId,requestedQuoteId=null,clearRequestedQuoteId}={}){
  const {user}=useAuth()
  const {lotesRevision}=useMapContext()
  const [lots,setLots]=useState([]),[quotes,setQuotes]=useState([])
  const [urbanizations,setUrbanizations]=useState([]),[urbanFilter,setUrbanFilter]=useState('')
  const [loaded,setLoaded]=useState(false)
  const loadSequence=useRef(0)
  const [form,setForm]=useState(emptyQuote)
  const [contactCountry,setContactCountry]=useState('BO')
  const [selected,setSelected]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const [historySearch,setHistorySearch]=useState(''),[historyFrom,setHistoryFrom]=useState(''),[historyTo,setHistoryTo]=useState(''),[historyOrder,setHistoryOrder]=useState('recent')
  const [printing,setPrinting]=useState(false),[printSnapshot,setPrintSnapshot]=useState(null)
  const printLock=useRef(false),saveLock=useRef(false),panelRef=useRef(null)
  const notificationScroll=useRef(null)
  const invalidRange=Boolean(historyFrom&&historyTo&&historyFrom>historyTo)
  const visibleQuotes=useMemo(()=>filterQuoteHistory(quotes,{search:historySearch,from:historyFrom,to:historyTo,order:historyOrder}),[quotes,historySearch,historyFrom,historyTo,historyOrder])
  const resetHistory=()=>{setHistorySearch('');setHistoryFrom('');setHistoryTo('');setHistoryOrder('recent')}
  const canEdit=['admin','editor'].includes(user.rol)
  const load=useCallback(async()=>{
    const sequence=++loadSequence.current
    try{
      const [l,q,u]=await Promise.all([api('/lots'),api('/quotes'),api('/urbanizations')])
      if(sequence!==loadSequence.current)return
      setLots(l.features||[]);setQuotes(q.quotes||[]);setUrbanizations(u.features||[]);setLoaded(true)
    }catch(e){if(sequence===loadSequence.current)setError(e.message)}
  },[])
  useEffect(()=>{
    load()
    const timer=setInterval(load,20000)
    window.addEventListener('focus',load)
    return()=>{clearInterval(timer);window.removeEventListener('focus',load);loadSequence.current++}
  },[load,lotesRevision])
  // Una notificación abre exactamente una cotización guardada; no crea otra.
  useEffect(()=>{
    if(!requestedQuoteId)return
    let active=true
    api('/quotes').then(data=>{
      if(!active)return
      const records=data.quotes||[]
      const quote=records.find(q=>String(q.id)===String(requestedQuoteId))
      if(!quote){setError('No se encontró la cotización de esta notificación.');clearRequestedQuoteId?.();return}
      setQuotes(records)
      resetHistory()
      notificationScroll.current=String(quote.id)
      setSelected(quote);setError('');setNotice('')
      clearRequestedQuoteId?.()
    }).catch(e=>{if(active){setError(e.message);clearRequestedQuoteId?.()}})
    return()=>{active=false}
  },[requestedQuoteId,clearRequestedQuoteId])
  useEffect(()=>{
    if(!notificationScroll.current||String(selected?.id)!==notificationScroll.current)return
    const id=notificationScroll.current
    const article=Array.from(panelRef.current?.querySelectorAll('[data-gm-quote-id]')||[]).find(el=>el.dataset.gmQuoteId===id)
    if(article){notificationScroll.current=null;article.scrollIntoView({block:'start',behavior:'auto'})}
  },[selected,visibleQuotes])
  const availableLots=useMemo(()=>lots.filter(isQuotable),[lots])
  const urbanNames=useMemo(()=>[...new Set([...urbanizations.map(f=>f.properties.nombre),...lots.map(f=>f.properties.urbanizacion)].filter(Boolean))].sort(naturalSorter.compare),[urbanizations,lots])
  const filteredLots=useMemo(()=>availableLots.filter(f=>!urbanFilter||f.properties.urbanizacion===urbanFilter).sort((a,b)=>naturalSorter.compare(a.properties.urbanizacion||'',b.properties.urbanizacion||'')||naturalSorter.compare(a.properties.manzano||'',b.properties.manzano||'')||naturalSorter.compare(a.properties.codigo||'',b.properties.codigo||'')),[availableLots,urbanFilter])
  const lot=useMemo(()=>filteredLots.find(f=>f.properties.id===form.lotId),[filteredLots,form.lotId])
  // Consume la solicitud del mapa únicamente cuando ya se consultó el inventario.
  useEffect(()=>{
    if(!loaded||!requestedLotId)return
    const requested=lots.find(f=>f.properties.id===requestedLotId)
    if(requested?.properties?.urbanizacion)setUrbanFilter(requested.properties.urbanizacion)
    if(canEdit&&isQuotable(requested)){
      setForm(previous=>withSelectedLot(previous,requested));setError('');setNotice('')
    }else{
      setForm(previous=>withSelectedLot(previous,null));setError('El lote seleccionado ya no está disponible para cotizar.')
    }
    clearRequestedLotId?.()
  },[loaded,requestedLotId,lots,canEdit,clearRequestedLotId])
  // Si otro usuario reserva o vende un lote, deja de ser una opción válida.
  useEffect(()=>{
    if(!loaded||requestedLotId||!form.lotId||lot)return
    setForm(previous=>withSelectedLot(previous,null))
    setError('El lote seleccionado ya no está disponible para cotizar.')
  },[loaded,requestedLotId,form.lotId,lot])
  const generalBase=useMemo(()=>generalReference(urbanizations.find(u=>u.properties.nombre===lot?.properties.urbanizacion)?.properties.condiciones_generales,lot?.properties.superficie_m2),[urbanizations,lot])
  const isExactQuote=Boolean(selected?.cuota_mensual_bs_fraccion)
  const preview=useMemo(()=>{
    if(!lot)return null
    try{return {data:quoteTerms(lot.properties,form)}}catch(e){return {error:e.message}}
  },[lot,form])
  const field=(key,value)=>setForm(previous=>({...previous,[key]:value}))
  const printable=printSnapshot||selected
  const printFeature=useMemo(()=>printable?.geometry?{geometry:printable.geometry,properties:{id:printable.lotId}}:lots.find(f=>f.properties.id===printable?.lotId)||null,[printable,lots])
  const printMapsUrl=useMemo(()=>googleMapsUrl(printFeature),[printFeature])
  const printExact=Boolean(printable?.cuota_mensual_bs_fraccion)
  const cashValue=printable?.precio_contado_usd??(printable?.precio_usd!=null&&printable?.descuento_contado_pct==null?printable.precio_usd:null)
  const dateQuote=printable?shortDate(printable.fecha):'—'
  const validity=printable?.vigencia_cotizacion_dias
  const validText=validity ? `${validity} día(s)${validity%7===0?` (${validity/7} semana(s))`:''}` : 'Sin registro' 

  const selectUrban=e=>{
    setUrbanFilter(e.target.value);setForm(previous=>withSelectedLot(previous,null));setError('');setNotice('')
  }
  const selectLot=e=>{
    const f=filteredLots.find(x=>x.properties.id===e.target.value)
    setForm(previous=>withSelectedLot(previous,f));setError('');setNotice('')
  }
  const create=async e=>{
    e.preventDefault();if(!canEdit||saveLock.current||printLock.current)return
    setError('');setNotice('')
    if(!lot){setError('Selecciona un lote disponible.');return}
    if(form.cliente.trim().length<3){setError('Introduce el nombre del destinatario (mínimo 3 caracteres).');return}
    let contact
    try{contact=formatQuoteContact(contactCountry,form.contacto)}catch(err){setError(err.message);return}
    const days=Number(form.vigencia_dias)
    if(!Number.isInteger(days)||days<1||days>365){setError('Introduce una vigencia de 1 a 365 días enteros.');return}
    saveLock.current=true;setBusy(true)
    try{
      const expected=preview?.data
      if(!expected)throw Error(preview?.error||'Revisa las condiciones de la cotización.')
      const printAfter=e.nativeEvent?.submitter?.value==='print'
      // Ruta exclusiva: una API anterior no puede guardar accidentalmente el precio base.
      const health=await api('/health',{auth:false})
      if(health.service!=='GeoMax'||health.quoteTermsVersion!==QUOTE_TERMS_VERSION||health.negotiatedQuotes!==true)throw Error('El navegador está conectado a otra versión de la API. Abre GeoMax desde la terminal de npm run dev y verifica /api/health. No se ha guardado ningún dato.')
      let d
      try{d=await api('/quotes/negotiated',{method:'POST',body:{...form,contacto:contact,quoteTermsVersion:QUOTE_TERMS_VERSION,expectedTerms:expected}})}
      catch(err){if(/ruta no encontrada|error 404/i.test(err.message))throw Error('La ruta de cotización no está disponible. Comprueba que el frontend y backend pertenecen a la misma carpeta y que no hay otro servidor activo. No se ha guardado ningún dato.');throw err}
      if(d.quote?.quoteTermsVersion!==QUOTE_TERMS_VERSION||!matchesQuoteTerms(d.quote,expected))throw Error('El servidor no devolvió las condiciones negociadas. No se imprimirá este registro; revisa el historial antes de volver a guardar.')
      await load();setSelected(d.quote);resetHistory()
      setForm(emptyQuote());setContactCountry('BO')
      setNotice('Cotización registrada correctamente con los valores negociados.')
      if(printAfter)await print(d.quote,true)
    }catch(err){setError(err.message);await load()}finally{saveLock.current=false;setBusy(false)}
  }
  const print=async(q,afterSave=false)=>{
    if(!q||printLock.current||(busy&&!afterSave))return
    printLock.current=true
    try{
      // Actualiza el documento imprimible antes de copiarlo al documento aislado.
      flushSync(()=>{setSelected(q);setPrintSnapshot(structuredClone(q));setPrinting(true)})
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const document=panelRef.current?.querySelector('.gm-print-document')
      if(!document||document.querySelector('[data-quote-id]')?.dataset.quoteId!==q.id)throw Error('No se pudo preparar la cotización seleccionada.')
      // Espera el membrete y la miniatura; evita bloquear por fallos de red.
      const images=[...document.querySelectorAll('img')]
      await Promise.all(images.map(img=>new Promise(resolve=>{
        if(img.complete){resolve();return}
        const finish=()=>{clearTimeout(timer);img.removeEventListener('load',finish);img.removeEventListener('error',finish);resolve()}
        const timer=setTimeout(finish,2500)
        img.addEventListener('load',finish,{once:true});img.addEventListener('error',finish,{once:true})
        if(img.complete)finish()
      })))
      if(!panelRef.current)return
      await new Promise(resolve=>requestAnimationFrame(resolve))
      if(!panelRef.current)return
      logAction('consulta_cotizacion','Impresión de '+q.id,q.id)
      const content=document.querySelector('.gm-letterhead__body')
      if(!content)throw Error('No se encontró el contenido de la cotización.')
      await printQuote(content,{baseUrl:new URL(import.meta.env.BASE_URL,window.location.origin).href})
    }catch(err){setError(err.message)}finally{printLock.current=false;setPrinting(false);setPrintSnapshot(null)}
  }
  return <div className="gm-stack" ref={panelRef}>
    {canEdit&&<form noValidate onSubmit={create} className="gm-form gm-form-card">
      <h3>Nueva cotización</h3>
      <label>Urbanización<select value={urbanFilter} onChange={selectUrban} disabled={busy||!loaded}><option value="">Todas las urbanizaciones</option>{urbanNames.map(name=><option value={name} key={name}>{name}</option>)}</select></label>
      <label>Lote disponible<select required value={form.lotId} onChange={selectLot} disabled={busy||!loaded||!filteredLots.length}><option value="">Selecciona un lote disponible</option>{filteredLots.map(f=><option value={f.properties.id} key={f.properties.id}>{f.properties.codigo}{!urbanFilter?` · ${f.properties.urbanizacion}`:''}</option>)}</select></label>
      <small className="gm-muted">{loaded?`${filteredLots.length} lote(s) disponible(s) para cotizar`:'Consultando disponibilidad…'}</small>
      {loaded&&!filteredLots.length&&<p className="gm-note">No hay lotes disponibles en {urbanFilter||'las urbanizaciones registradas'}.</p>}
      {lot&&<small className="gm-muted">Superficie: {lot.properties.superficie_m2??'—'} m² · Estado: {lot.properties.estado}</small>}
      <label>Nombre del destinatario<input required minLength={3} value={form.cliente} onChange={e=>setForm({...form,cliente:e.target.value})} placeholder="Nombre o razón social"/></label>
      <div role="group" aria-label="Número de contacto (opcional)" style={{display:'grid',gap:'6px'}}>
        <label htmlFor="gm-quote-contact">Número de contacto (opcional)</label>
        <div style={{display:'grid',gridTemplateColumns:'minmax(0, 1fr) minmax(0, 1.25fr)',gap:'8px',alignItems:'center'}}>
          <select aria-label="País y prefijo telefónico" value={contactCountry} disabled={busy} onChange={e=>setContactCountry(e.target.value)} style={{minWidth:0,width:'100%'}}>
            {Object.entries(QUOTE_CONTACT_COUNTRIES).map(([key,country])=><option key={key} value={key}>{country.label}</option>)}
          </select>
          <input id="gm-quote-contact" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={30} disabled={busy} value={form.contacto} onChange={e=>{const contact=splitQuoteContact(e.target.value,contactCountry);setContactCountry(contact.country);field('contacto',contact.number)}} placeholder={QUOTE_CONTACT_COUNTRIES[contactCountry].example} style={{minWidth:0,width:'100%'}}/>
        </div>
        {contactCountry==='AR'&&<small className="gm-muted">Código de área y número, 10 dígitos sin 0 ni 15. Se añade el 9 internacional de WhatsApp.</small>}
      </div>
      {lot&&<>
        <div className="gm-quote-values-note">
          <strong>Referencia comercial vigente (solo lectura)</strong>
          <span>Precio actual del lote: {usd(lot.properties.precio_usd)} · Inicial: {usd(lot.properties.cuota_inicial_usd)}</span>
          <span>Tarifa general para {lot.properties.superficie_m2} m²: {generalBase?usd(generalBase.precio_usd):'No configurada'}</span>
          <span>Plan vigente: {lot.properties.promocion||'Sin promoción'} · {lot.properties.plazo_meses??'—'} meses · {lot.properties.tipo_cambio??'—'} Bs/US$</span>
          <span>Servicios: {(lot.properties.servicios||[]).join(', ')||'Ninguno confirmado'}</span>
          <button type="button" className="gm-secondary" onClick={()=>setForm(previous=>withSelectedLot(previous,lot))}>Restablecer condiciones del lote</button>
        </div>
        <fieldset className="gm-quote-terms" disabled={busy}>
          <legend>Condiciones negociadas para esta cotización</legend>
          <div className="gm-two-col">
            <label>Precio antes del descuento (US$)<input required inputMode="decimal" value={form.precio_usd} onChange={e=>field('precio_usd',e.target.value)} placeholder={String(lot.properties.precio_usd??'')}/></label>
            <label>Cuota inicial (US$)<input required inputMode="decimal" value={form.cuota_inicial_usd} onChange={e=>field('cuota_inicial_usd',e.target.value)}/></label>
            <label>Descuento general (crédito y contado) (%)<input inputMode="decimal" value={form.descuento_general_pct} onChange={e=>field('descuento_general_pct',e.target.value)} placeholder="Ej.: 5"/></label>
            <label>Tipo de cambio (Bs/US$)<input required inputMode="decimal" value={form.tipo_cambio} onChange={e=>field('tipo_cambio',e.target.value)}/></label>
            <label>Modalidad de financiación<select value={form.modalidad_financiamiento} onChange={e=>field('modalidad_financiamiento',e.target.value)}><option value="plazo_fijo">Plazo fijo</option><option value="mensualidad_fija">Mensualidad fija</option></select></label>
            {form.modalidad_financiamiento==='mensualidad_fija'?<label>Mensualidad fija (Bs)<input required inputMode="decimal" value={form.mensualidad_fija_bs} onChange={e=>field('mensualidad_fija_bs',e.target.value)}/></label>:<label>Plazo (meses)<input required type="number" min="1" max="600" step="1" value={form.plazo_meses} onChange={e=>field('plazo_meses',e.target.value)}/></label>}
            <label>Descuento adicional (solo contado) (%)<input inputMode="decimal" value={form.descuento_contado_pct} onChange={e=>field('descuento_contado_pct',e.target.value)} placeholder="Opcional"/></label>
            <label>Nombre de la promoción<input maxLength={70} value={form.promocion} onChange={e=>field('promocion',e.target.value)} placeholder="Ej.: Promoción especial"/></label>
          </div>
          <small>El descuento general afecta al crédito y al contado. El descuento adicional al contado se aplica después. Estos cambios no modifican los precios del lote.</small>
        </fieldset>
        {preview?.error&&<p className="gm-error" role="alert">{preview.error}</p>}
        {preview?.data&&<div className="gm-quote-values-note"><strong>Precio final al crédito: {usd(preview.data.precio_usd)}</strong><span>Inicial: {usd(preview.data.cuota_inicial_usd)} · Plazo: {preview.data.plazo_meses} meses</span><strong>Mensualidad exacta: {cuotaExacta(preview.data.cuota_mensual_bs_exacta)}</strong>{preview.data.ultima_cuota_bs_exacta!=null&&<span>Última cuota: {cuotaExacta(preview.data.ultima_cuota_bs_exacta)}</span>}<span>Precio al contado: {usd(preview.data.precio_contado_usd??preview.data.precio_usd)}</span></div>}
      </>}
      <label>Vigencia de esta cotización (días)<input required type="number" min="1" max="365" step="1" value={form.vigencia_dias} onChange={e=>setForm({...form,vigencia_dias:e.target.value})} placeholder="Indica la vigencia de este documento"/></label>
      <label>Condiciones y observaciones<textarea rows={3} value={form.observaciones} onChange={e=>setForm({...form,observaciones:e.target.value})} placeholder="Observaciones, vigencia o forma de pago (opcional)"/></label>
      {error&&<p className="gm-error" role="alert" aria-live="assertive">{error}</p>}
      {notice&&<p className="gm-success" role="status">{notice}</p>}
      <button className="gm-primary" type="submit" disabled={busy||printing}><Icon name="save" size={16}/>{busy?'Guardando…':'Guardar cotización'}</button>
      <button className="gm-secondary" type="submit" value="print" disabled={busy||printing}><Icon name="print" size={16}/>Guardar e imprimir / PDF</button>
    </form>}
    <div className="gm-quote-history-head"><h3>Historial de cotizaciones ({quotes.length})</h3></div>
    <div className="gm-form gm-form-card gm-quote-history-filters">
      <label>Buscar cotización<input type="search" value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder="Nombre del destinatario o promoción…"/></label>
      <div className="gm-quote-history-dates">
        <label>Desde<input type="date" value={historyFrom} onChange={e=>setHistoryFrom(e.target.value)}/></label>
        <label>Hasta<input type="date" value={historyTo} onChange={e=>setHistoryTo(e.target.value)}/></label>
      </div>
      {invalidRange&&<p className="gm-error" role="alert">La fecha inicial no puede ser posterior a la final.</p>}
      <label>Ordenar por<select value={historyOrder} onChange={e=>setHistoryOrder(e.target.value)}><option value="recent">Más recientes primero</option><option value="oldest">Más antiguas primero</option></select></label>
      <div className="gm-row-wrap"><small className="gm-muted" role="status">{visibleQuotes.length} de {quotes.length} cotizaciones</small><button type="button" className="gm-secondary" onClick={resetHistory}>Limpiar filtros</button></div>
    </div>
    <div className="gm-list gm-quote-history-list">{visibleQuotes.map(q=>{
      const expanded=selected?.id===q.id
      return <article key={q.id} data-gm-quote-id={q.id} className={'gm-quote-history-card'+(expanded?' active':'')}>
        <button type="button" className="gm-quote-item gm-quote-history-summary" aria-expanded={expanded} disabled={printing} onClick={()=>setSelected(expanded?null:q)}>
          <span><strong>{q.id}</strong><small>{q.codigo} · {q.cliente||'Sin destinatario'} · {dateBO(q.fecha)}</small>{q.promocion&&<small className="gm-quote-promotion">Promoción: {q.promocion}</small>}</span>
          <b>{q.precio_usd!==undefined?usd(q.precio_usd):money(q.amount)}</b>
        </button>
        <div className="gm-quote-history-actions">
          <button type="button" className="gm-secondary" disabled={printing} onClick={()=>setSelected(expanded?null:q)} aria-expanded={expanded}>{expanded?'Ocultar detalle':'Ver detalle'}</button>
          <button type="button" className="gm-secondary" disabled={printing||busy} onClick={()=>print(q)} aria-label={`Imprimir cotización ${q.id}`}><Icon name="print" size={15}/>{printing&&expanded?'Preparando…':'Imprimir / PDF'}</button>
        </div>
        {expanded&&<section className="gm-quote-preview gm-quote-history-detail"><h3>Detalle de cotización</h3>
      <dl>
        <dt>Número</dt><dd>{selected.id}</dd>
        <dt>Fecha</dt><dd>{dateBO(selected.fecha)}</dd>
        <dt>Destinatario</dt><dd>{selected.cliente}</dd>
        {selected.contacto&&<><dt>Contacto</dt><dd>{selected.contacto}</dd></>}
        <dt>Urbanización</dt><dd>{selected.urbanizacion}</dd>
        <dt>Lote</dt><dd>{selected.codigo}</dd>
        <dt>Manzano</dt><dd>{selected.manzano||'—'}</dd>
        <dt>Superficie</dt><dd>{selected.superficie_m2??'—'} m²</dd>
        <dt>Estado al emitir</dt><dd>{stateLabel(selected.estado)}</dd>
        {isExactQuote?<>
          <dt>Plan o promoción</dt><dd>{selected.promocion||'Plan personalizado'}</dd>
          {selected.precio_base_lote_usd!=null&&<><dt>Precio del lote al emitir</dt><dd>{usd(selected.precio_base_lote_usd)}</dd></>}
          {selected.precio_base_urbanizacion_usd!=null&&<><dt>Tarifa general al emitir</dt><dd>{usd(selected.precio_base_urbanizacion_usd)}</dd></>}
          {selected.precio_negociado_usd!=null&&<><dt>Precio antes del descuento</dt><dd>{usd(selected.precio_negociado_usd)}</dd><dt>Descuento general</dt><dd>{formatExactoBoliviano(selected.descuento_general_pct??0)} %</dd></>}
          <dt>Precio final</dt><dd>{usd(selected.precio_usd)}</dd>
          <dt>Descuento al contado</dt><dd>{selected.descuento_contado_pct==null?'No registrado':`${formatExactoBoliviano(selected.descuento_contado_pct)} %`}</dd>
          <dt>Precio al contado (US$)</dt><dd>{selected.precio_contado_usd==null?(selected.precio_usd!=null&&selected.descuento_contado_pct==null?usd(selected.precio_usd):'No registrado'):usd(selected.precio_contado_usd)}</dd>
          <dt>Cuota inicial</dt><dd>{usd(selected.cuota_inicial_usd)}</dd>
          <dt>Plazo</dt><dd>{selected.plazo_meses} meses</dd>
          <dt>Tipo de cambio</dt><dd>{formatExactoBoliviano(selected.tipo_cambio)} Bs/US$</dd>
          <dt>Cuota mensual (sin redondear)</dt><dd>{cuotaExacta(selected.cuota_mensual_bs_exacta)}</dd>
          <dt>Fracción exacta</dt><dd>{selected.cuota_mensual_bs_fraccion} Bs</dd>
          {selected.ultima_cuota_bs_exacta!=null&&<><dt>Última cuota</dt><dd>{cuotaExacta(selected.ultima_cuota_bs_exacta)}</dd></>}
        </>:<>
          <dt>Precio al contado (versión anterior)</dt><dd>{money(selected.precio_contado??selected.amount)}</dd>
          <dt>Precio al crédito (versión anterior)</dt><dd>{money(selected.precio_credito)}</dd>
          <dt>Cuota inicial (versión anterior)</dt><dd>{money(selected.cuota_inicial)}</dd>
          <dt>Mensualidad (versión anterior)</dt><dd>{money(selected.cuota_mensual)}</dd>
          <dt>Plazo</dt><dd>{selected.plazo_credito||'—'}</dd>
        </>}
        <dt>Servicios confirmados</dt><dd>{Array.isArray(selected.servicios)&&selected.servicios.length?selected.servicios.join(', '):'Ninguno registrado'}</dd>
        <dt>Vigencia</dt><dd>{selected.validaHasta?`${selected.vigencia_cotizacion_dias} días · hasta ${dateBO(selected.validaHasta)}`:'Sin registro'}</dd>
      </dl>
      <p><strong>Observaciones:</strong> {selected.observaciones||'Sin observaciones.'}</p>
      {printMapsUrl&&<p><a className="gm-secondary" href={printMapsUrl} target="_blank" rel="noopener noreferrer"><Icon name="location" size={16}/> Abrir ubicación en Google Maps</a></p>}
    </section>}
      </article>
    })}{!visibleQuotes.length&&<p className="gm-muted">{quotes.length?'No se encontraron cotizaciones con estos filtros.':'Todavía no hay cotizaciones registradas.'}</p>}</div>
    {!canEdit&&notice&&<p className="gm-success" role="status">{notice}</p>}
    {!canEdit&&error&&<p className="gm-error" role="alert">{error}</p>}
    {printable&&<PrintLetterhead title="COTIZACIÓN DE LOTE" headerContent={false}>
      <div data-quote-id={printable.id}><QuoteMapPreview selectedLot={printFeature}/></div>

      <h2 className="gm-template-quote__section">INFORMACIÓN DEL LOTE:</h2>
      <table className="gm-template-quote__table"><tbody>
        <tr><th>Lote N.º:</th><td>{printable.codigo||'—'}</td><th>Manzano:</th><td>{printable.manzano||'—'}</td></tr>
        <tr><th>Superficie:</th><td>{printable.superficie_m2??'—'} m²</td><th>Urbanización:</th><td>{printable.urbanizacion||'—'}</td></tr>
      </tbody></table>

      <h2 className="gm-template-quote__section">PRECIO AL CRÉDITO:</h2>
      <table className="gm-template-quote__table"><tbody>
        <tr><th>Precio final:</th><td>{printExact?usd(printable.precio_usd):money(printable.precio_credito)}</td><th>Cuota mensual:</th><td>{printExact?cuotaExacta(printable.cuota_mensual_bs_exacta):money(printable.cuota_mensual)}</td></tr>
        <tr><th>Cuota inicial:</th><td>{printExact?usd(printable.cuota_inicial_usd):money(printable.cuota_inicial)}</td><th>Plazo:</th><td>{printExact?`${printable.plazo_meses} meses`:(printable.plazo_credito||'—')}</td></tr>
        {printable.precio_negociado_usd!=null&&<tr><th>Precio antes de descuento:</th><td>{usd(printable.precio_negociado_usd)}</td><th>Descuento general:</th><td>{formatExactoBoliviano(printable.descuento_general_pct??0)} %</td></tr>}
        {printable.ultima_cuota_bs_exacta!=null&&<tr><th>Última cuota:</th><td colSpan={3}>{cuotaExacta(printable.ultima_cuota_bs_exacta)}</td></tr>}
      </tbody></table>

      <h2 className="gm-template-quote__section">PRECIO AL CONTADO:</h2>
      <table className="gm-template-quote__table"><tbody>
        <tr><th>Descuento adicional:</th><td>{printable.descuento_contado_pct===null||printable.descuento_contado_pct===undefined?'No registrado':`${formatExactoBoliviano(printable.descuento_contado_pct)} %`}</td><th>Precio:</th><td>{cashValue!==null&&cashValue!==undefined?usd(cashValue):!printExact?money(printable.precio_contado??printable.amount):'No registrado'}</td></tr>
      </tbody></table>

      <h2 className="gm-template-quote__section">BENEFICIOS</h2>
      <table className="gm-template-quote__table"><tbody>
        <tr><th>Tasa de cambio:</th><td>{printable.tipo_cambio?`${formatExactoBoliviano(printable.tipo_cambio)} Bs/US$`:'—'}</td><th>Promo:</th><td>{printable.promocion||'Sin promoción registrada'}</td></tr>
        <tr><th>Servicios:</th><td colSpan={3}>{Array.isArray(printable.servicios)&&printable.servicios.length?printable.servicios.join('  ·  '):'Sin servicios confirmados'}</td></tr>
      </tbody></table>
      <table className="gm-template-quote__table gm-template-quote__validity"><tbody>
        <tr><th>Fecha de cotización:</th><td>{dateQuote}</td><th>Plazo de cotización:</th><td>{validText}</td></tr>
      </tbody></table>
      <p className="gm-template-quote__client"><strong>Destinatario:</strong> {printable.cliente} {printable.contacto&&<span>· Contacto: {printable.contacto} </span>}<span>· N.º {printable.id}</span></p>
      {printable.observaciones&&<p className="gm-template-quote__observations"><strong>Observaciones:</strong> {printable.observaciones}</p>}
      <p className="gm-template-quote__location"><strong>VER UBICACIÓN:</strong> {printMapsUrl?<a href={printMapsUrl} target="_blank" rel="noopener noreferrer">{printMapsUrl}</a>:'Ubicación no disponible'}</p>
    </PrintLetterhead>}
  </div>
}
