// Cambios incrementales sobre Notificaciones V2/V3 y cotizaciones actuales.
import fs from 'node:fs'
import path from 'node:path'
const root=process.cwd(),marker='// GEOMAX_NOTIFICATION_LINKS_V1',edits=[]
function update(file,transform){
  const full=path.join(root,file),original=fs.readFileSync(full,'utf8')
  if(original.includes(marker)){console.log('Ya aplicado:',file);return}
  const source=original.replace(/\r\n/g,'\n')
  function r(s,before,after){
    const i=s.indexOf(before)
    if(i<0||s.indexOf(before,i+before.length)>=0)throw Error('Punto de instalación no encontrado o repetido en '+file+': '+before.slice(0,100))
    return s.slice(0,i)+after+s.slice(i+before.length)
  }
  const result=transform(source,r)
  edits.push({full,file,original,result:original.includes('\r\n')?result.replace(/\n/g,'\r\n'):result})
}
try{
  for(const f of ['server/notification-targets.mjs','src/utils/notification-links.js','src/styles/notification-links.css','src/components/Reservations/NotificationAppearance.jsx'])fs.accessSync(path.join(root,f))
  update('server/index.mjs',(s,r)=>{
    s=r(s,"import {notificationMeta,publicSharedNote,notificationSelection,markAllVisible} from './notifications.mjs'","import {notificationMeta,publicSharedNote,notificationSelection,markAllVisible} from './notifications.mjs'\n"+marker+"\nimport {createNotificationTargets} from './notification-targets.mjs'")
    s=r(s,"    codigo,urbanizacion,mensaje,leidoPor:[],\n    destino:","    codigo,urbanizacion,mensaje,leidoPor:[],\n    ...(lot?{lotId:lot.properties.id}:{}),...(quote?{quoteId:quote.id,lotId:quote.lotId}:{}),\n    destino:")
    s=r(s,"    const items=selection.notes.map(note=>{","    const notificationTargets=createNotificationTargets(db)\n    const sharedView=note=>({...publicSharedNote(note,u.id),...notificationTargets(note,canManage)})\n    const items=selection.notes.map(note=>{")
    s=r(s,"if(note.tipo==='cambio_compartido')return publicSharedNote(note,u.id)","if(note.tipo==='cambio_compartido')return sharedView(note)")
    s=r(s,"const base={id:note.id,fecha:note.fecha,tipo:note.tipo,codigo:note.codigo,urbanizacion:note.urbanizacion,mensaje:note.mensaje,leida,...meta}","const base={id:note.id,fecha:note.fecha,tipo:note.tipo,codigo:note.codigo,urbanizacion:note.urbanizacion,mensaje:note.mensaje,leida,...meta,...notificationTargets(note,canManage)}")
    s=r(s,"const latestChangeNote=newest?publicSharedNote(newest,u.id):null","const latestChangeNote=newest?sharedView(newest):null")
    s=r(s,"latestStateChangeNote:selection.latestStateChange?publicSharedNote(selection.latestStateChange,u.id):null","latestStateChangeNote:selection.latestStateChange?sharedView(selection.latestStateChange):null")
    return s
  })
  update('src/context/WorkspaceContext.jsx',(s,r)=>{
    s=r(s,"const [requestedLotId,setRequestedLotId]=useState(null)","const [requestedLotId,setRequestedLotId]=useState(null)\n  "+marker+"\n  const [requestedQuoteId,setRequestedQuoteId]=useState(null)\n  const [requestedMapLot,setRequestedMapLot]=useState(null)")
    // Existing open/close and map-to-quote behavior must clear previous link requests.
    s=r(s,"setModule(name);setRequestedLotId(null);setDrawing(null)","setModule(name);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null)")
    s=r(s,"setModule('lotes');setRequestedLotId(String(lotId));setDrawing(null)","setModule('lotes');setRequestedLotId(String(lotId));setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null)")
    if(s.includes("setModule('cotizaciones');setRequestedLotId(String(lotId));setDrawing(null)"))
      s=r(s,"setModule('cotizaciones');setRequestedLotId(String(lotId));setDrawing(null)","setModule('cotizaciones');setRequestedLotId(String(lotId));setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null)")
    s=r(s,"const clearRequestedLotId=useCallback(()=>setRequestedLotId(null),[])","const clearRequestedLotId=useCallback(()=>setRequestedLotId(null),[])\n  const openQuoteDetail=useCallback(id=>{setModule('cotizaciones');setRequestedLotId(null);setRequestedMapLot(null);setRequestedQuoteId(String(id));setDrawing(null);setDrawPoints([])},[])\n  const clearRequestedQuoteId=useCallback(()=>setRequestedQuoteId(null),[])\n  const openLotDetail=useCallback(feature=>{setModule(null);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(feature);setDrawing(null);setDrawPoints([]);setMeasureMode(null);setMeasureResult(null)},[setMeasureMode,setMeasureResult])\n  const clearRequestedMapLot=useCallback(()=>setRequestedMapLot(null),[])")
    s=r(s,"setModule(null);setRequestedLotId(null);setDrawing(null)","setModule(null);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null)")
    // Matches both the returned context and its useMemo dependency list.
    const old='requestedLotId,clearRequestedLotId,close,drawing'
    if(s.split(old).length!==3)throw Error('No se reconoció el contexto de módulos.')
    return s.split(old).join('requestedLotId,clearRequestedLotId,requestedQuoteId,clearRequestedQuoteId,openQuoteDetail,requestedMapLot,clearRequestedMapLot,openLotDetail,close,drawing')
  })
  update('src/components/Modules/ModulePanel.jsx',(s,r)=>{
    s=r(s,"const {module,close,requestedLotId,clearRequestedLotId}=useWorkspace()",marker+"\n  const {module,close,requestedLotId,clearRequestedLotId,requestedQuoteId,clearRequestedQuoteId}=useWorkspace()")
    const old='{module===\'cotizaciones\' && <QuotesPanel requestedLotId={requestedLotId} clearRequestedLotId={clearRequestedLotId}/>}'
    const next="{module==='cotizaciones' && <QuotesPanel requestedLotId={requestedLotId} clearRequestedLotId={clearRequestedLotId} requestedQuoteId={requestedQuoteId} clearRequestedQuoteId={clearRequestedQuoteId}/>}"
    return s.includes(old)?r(s,old,next):r(s,"{module==='cotizaciones' && <QuotesPanel/>}",next)
  })
  update('src/components/Modules/QuotesPanel.jsx',(s,r)=>{
    s=r(s,'export default function QuotesPanel({requestedLotId=null,clearRequestedLotId}={}){',marker+'\nexport default function QuotesPanel({requestedLotId=null,clearRequestedLotId,requestedQuoteId=null,clearRequestedQuoteId}={}){')
    s=r(s,'const printLock=useRef(false),saveLock=useRef(false),panelRef=useRef(null)','const printLock=useRef(false),saveLock=useRef(false),panelRef=useRef(null)\n  const notificationScroll=useRef(null)')
    s=r(s,"  const availableLots=useMemo(()=>lots.filter(isQuotable),[lots])",`  // Una notificación abre exactamente una cotización guardada; no crea otra.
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
  const availableLots=useMemo(()=>lots.filter(isQuotable),[lots])`)
    s=r(s,"<article key={q.id} className={'gm-quote-history-card'+(expanded?' active':'')}>","<article key={q.id} data-gm-quote-id={q.id} className={'gm-quote-history-card'+(expanded?' active':'')}>")
    return s
  })
  update('src/components/Map/MapContainer.jsx',(s,r)=>{
    s=r(s,'const {drawing,open,openLotEditor,openLotQuote}=useWorkspace()',marker+'\n  const {drawing,open,openLotEditor,openLotQuote,requestedMapLot,clearRequestedMapLot}=useWorkspace()')
    s=r(s,'  const activeLotId=activeLot?.properties?.id',`  useEffect(()=>{
    if(!requestedMapLot)return
    const feature=requestedMapLot
    setPriceEditor(null);setHolderEditor(null)
    setSelectedFeature(feature)
    setActiveLot({properties:feature.properties,version:Date.now()})
    if(map){
      try{
        const [west,south,east,north]=bbox(feature)
        if([west,south,east,north].every(Number.isFinite)){
          const width=map.getCanvas().clientWidth
          map.fitBounds([[west,south],[east,north]],{padding:width>900?{top:65,bottom:65,left:Math.min(620,width*.52),right:65}:55,maxZoom:20,duration:650,pitch:map.getPitch(),bearing:map.getBearing(),essential:true})
        }
      }catch(error){if(import.meta.env.DEV)console.warn('GeoMax: no se pudo acercar al lote',error)}
    }
    clearRequestedMapLot()
  },[requestedMapLot,map,setSelectedFeature,clearRequestedMapLot])
  const activeLotId=activeLot?.properties?.id`)
    return s
  })
  update('src/components/Reservations/ReservationNotifications.jsx',(s,r)=>{
    const hasAppearance=s.includes("import {NotificationToast,NotificationToneIcon} from './NotificationAppearance.jsx'")
    s=r(s,"import '../../styles/notifications-v2.css'",`import '../../styles/notifications-v2.css'
${marker}
import {requestedDestination,findNotificationLot,notificationWhatsApp} from '../../utils/notification-links.js'
import '../../styles/notification-links.css'`)
    if(!hasAppearance){
      s=r(s,"import '../../styles/notifications-v2.css'",`import '../../styles/notifications-v2.css'
import {NotificationToast,NotificationToneIcon} from './NotificationAppearance.jsx'
import {notificationAppearance} from '../../utils/notification-appearance.js'
import '../../styles/notification-appearance.css'`)
      const start=s.indexOf('    {toast&&!show&&<div role="status" className="gm-shared-change-toast gm-notification-toast-v2">')
      const end=s.indexOf('    {show&&<section',start)
      if(start<0||end<0)throw Error('No se reconoció el aviso emergente V2.')
      s=s.slice(0,start)+`    {toast&&!show&&<NotificationToast note={toast} onOpen={()=>{resetFilter('todas',false);setShow(true);setToast(null);pollRef.current?.()}} onClose={()=>setToast(null)}/>}

`+s.slice(end)
      s=r(s,'const categoryKey=categoryOf(n),transition=stateTransition(n),isExpanded=expanded.has(n.id)','const appearance=notificationAppearance(n),transition=stateTransition(n),isExpanded=expanded.has(n.id)')
      s=r(s,"className={'gm-notification-card-v2 '+(n.leida?'gm-notification-read':'gm-notification-unread')}","className={'gm-notification-card-v2 gm-notification-card-v3 gm-tone-'+appearance.tone+' '+(n.leida?'gm-notification-read':'gm-notification-unread')}")
      s=r(s,'              <span className="gm-notification-summary-main">','              <NotificationToneIcon tone={appearance.tone}/>\n              <span className="gm-notification-summary-main">')
      s=r(s,'<span className={\'gm-notification-chip gm-notification-chip-\'+categoryKey}>{titleOf(n)}</span>','<span className="gm-notification-title-text">{appearance.title}</span>')
      s=r(s,'<strong className="gm-notification-subject">{summaryOf(n)}</strong>','<span className="gm-notification-subject">{appearance.subject}</span>')
    }
    s=r(s,'{open}=useWorkspace()','{open,openQuoteDetail,openLotDetail}=useWorkspace()')
    s=r(s,"  const [expanded,setExpanded]=useState(()=>new Set())","  const [expanded,setExpanded]=useState(()=>new Set())\n  const [opening,setOpening]=useState(''),[navigationError,setNavigationError]=useState('')")
    s=r(s,`  const openModule=n=>{
    const destination=n.destino||(n.tipo==='cotizacion_por_vencer'?'cotizaciones':'lotes')
    open(destination);setShow(false)
  }`,`  const openModule=async n=>{
    if(opening)return
    setOpening(n.id);setNavigationError('')
    try{
      const target=requestedDestination(n)
      if(target.kind==='quote'&&target.id)openQuoteDetail(target.id)
      else if(target.kind==='lot'){
        const data=await api('/lots')
        const lot=findNotificationLot(data.features||[],n)
        if(!lot)throw Error('No se encontró un lote único para esta notificación. Revisa el historial de lotes.')
        openLotDetail(lot)
      }else open(target.module)
      setShow(false);setToast(null)
    }catch(e){setNavigationError(e.message);setShow(true);setToast(null)}
    finally{setOpening('')}
  }`)
    s=r(s,'onClose={()=>setToast(null)}/>}','onClose={()=>setToast(null)} onView={requestedDestination(toast).kind!==\'module\'?()=>openModule(toast):undefined} viewDisabled={Boolean(opening)}/>}')
    s=r(s,'      </div>\n      <div className="gm-notification-items gm-notification-list-v2"','        {navigationError&&<p className="gm-error" role="alert">{navigationError}</p>}\n      </div>\n      <div className="gm-notification-items gm-notification-list-v2"')
    // Replace ONLY the per-card navigation/WhatsApp calculation; retain rest of each summary.
    const start=s.indexOf("          const isQuote=n.tipo==='cotizacion_por_vencer'")
    const end=s.indexOf('          const appearance=',start)
    if(start<0||end<0)throw Error('No se reconocieron las acciones originales de notificación.')
    s=s.slice(0,start)+`          const target=requestedDestination(n)
          const isQuote=target.kind==='quote',isReminder=n.tipo==='cotizacion_por_vencer',isReservation=n.tipo==='reserva_vencida'
          const active=isReminder&&n.vigente&&Date.parse(n.venceEn)>Date.now()
          const url=notificationWhatsApp(n,user)
`+s.slice(end)
    s=r(s,"          const destination=n.destino||(isQuote?'cotizaciones':'lotes')","          const direct=target.kind!=='module'\n          const destination=target.module\n          const viewLabel=target.kind==='lot'?'Ver lote':target.kind==='quote'?(target.id?'Ver cotización':'Ver cotizaciones'):(moduleNames[destination]||'Ver módulo')")
    s=r(s,'            {isExpanded&&<div className="gm-notification-detail"',`            {direct&&<div className="gm-notification-quick-actions">
              <button type="button" disabled={Boolean(opening)} onClick={()=>openModule(n)}><Icon name="eye" size={15}/>{opening===n.id?'Abriendo…':viewLabel}</button>
              {url&&<a className="gm-notification-whatsapp" href={url} onClick={e=>confirmSellerWhatsApp(e,user)} target="_blank" rel="noopener noreferrer" title={n.contactoActual?'Contactar titular actual':'Contactar al cliente'} aria-label={n.contactoActual?'WhatsApp del titular actual':'Contactar por WhatsApp'}><Icon name="message" size={16}/> {n.contactoActual?'WhatsApp titular actual':'WhatsApp'}</a>}
            </div>}
            {isExpanded&&<div className="gm-notification-detail"`)
    s=r(s,'{isQuote&&canManage&&<small>Vigente hasta: {formatDate(n.venceEn)}</small>}',"{isReminder&&canManage&&<small>Vigente hasta: {formatDate(n.venceEn)}</small>}")
    s=r(s,'{canManage&&n.contacto&&<small>Contacto: {n.contacto.nombre} {n.contacto.apellido||\'\'}</small>}',"{canManage&&n.contacto&&<small>{n.contactoActual?'Titular actual':'Contacto'}: {n.contacto.nombre} {n.contacto.apellido||''}</small>}")
    s=r(s,'{canManage&&isQuote&&active&&!n.loteDisponible&&<small>El lote ya no está disponible. Revisa su estado antes de contactar.</small>}','{canManage&&isReminder&&active&&!n.loteDisponible&&<small>El lote ya no está disponible. Revisa su estado antes de ofrecerlo.</small>}')
    s=r(s,'{canManage&&isQuote&&active&&n.loteDisponible&&user.telefono&&!url&&<small>No hay un número de WhatsApp válido en la cotización.</small>}','{canManage&&direct&&user.telefono&&!url&&<small>No hay un contacto de WhatsApp válido para este aviso.</small>}')
    s=r(s,'{canManage&&(isQuote||isReservation)&&!user.telefono&&<small>Registra tu número en Mi cuenta para enviar mensajes.</small>}','{canManage&&direct&&!user.telefono&&<small>Registra tu número en Mi cuenta para enviar mensajes.</small>}\n              {isQuote&&!target.id&&<small>Aviso antiguo sin referencia exacta; puedes consultar el historial.</small>}')
    // Quick actions now remain visible even when collapsed.
    const begin=s.indexOf('                {url&&<a href={url}')
    const finish=s.indexOf('                {!n.leida&&<button',begin)
    if(begin<0||finish<0)throw Error('No se reconocieron los botones de detalle anteriores.')
    s=s.slice(0,begin)+`                {!direct&&<button type="button" disabled={Boolean(opening)} onClick={()=>openModule(n)}>{viewLabel}</button>}
`+s.slice(finish)
    return s
  })
  // All integration points are validated before writing.
  const written=[]
  try{for(const e of edits){written.push(e);fs.writeFileSync(e.full,e.result,'utf8');console.log('Actualizado:',e.file)}}
  catch(error){for(const e of written)fs.writeFileSync(e.full,e.original,'utf8');throw error}
  console.log('Notificaciones con acceso directo instaladas. Prueba npm run build y despliega Render y Vercel.')
}catch(error){console.error('No se pudo instalar:',error.message);console.error('No se aplicaron cambios parciales. Envía el mensaje para adaptar esta versión.');process.exitCode=1}
