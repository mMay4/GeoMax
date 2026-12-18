import {useEffect,useRef,useState} from 'react'
import {useAuth} from '../../context/AuthContext'
import {useMapContext} from '../../context/MapContext'
import {useWorkspace} from '../../context/WorkspaceContext'
import {api} from '../../services/api'
// GEOMAX_FAST_SYNC_V1
import useFastSync from '../../hooks/useFastSync.js'
import Icon from '../Common/Icon'
import {expiredMessage,formatDate,whatsappUrl,quoteReminderMessage,sellerMessage,confirmSellerWhatsApp} from '../../utils/reservas'
import {NOTIFICATION_CATEGORIES,categoryOf,titleOf,summaryOf,stateTransition,stateLabel,categoryLabel,matchesCategory} from '../../utils/notification-view'
import '../../styles/notifications-v2.css'

const moduleNames={cotizaciones:'Ver cotizaciones',lotes:'Ver lotes',urbanizaciones:'Ver urbanizaciones',puntos:'Ver puntos de interés',usuarios:'Ver usuarios'}
const PAGE_SIZE=30

export default function ReservationNotifications(){
  const {user}=useAuth(),{actualizarLotes}=useMapContext(),{open}=useWorkspace()
  const canManage=user?.rol==='admin'||user?.rol==='editor'
  const [show,setShow]=useState(false),[items,setItems]=useState([])
  const [loading,setLoading]=useState(false),[fetching,setFetching]=useState(true),[error,setError]=useState('')
  const [unread,setUnread]=useState(0),[toast,setToast]=useState(null)
  const [category,setCategory]=useState('todas'),[unreadOnly,setUnreadOnly]=useState(false)
  const [limit,setLimit]=useState(PAGE_SIZE),[total,setTotal]=useState(0),[counts,setCounts]=useState(null)
  const [expanded,setExpanded]=useState(()=>new Set())
  const last=useRef(null),pollRef=useRef(null),marking=useRef(false),version=useRef(0),mutation=useRef(0)
  const {available:fastAvailable,ready:fastReady}=useFastSync(user?.id,user?.rol,actualizarLotes,pollRef)

  useEffect(()=>{
    last.current=null;setItems([]);setUnread(0);setToast(null);setExpanded(new Set());setCategory('todas');setUnreadOnly(false);setLimit(PAGE_SIZE)
  },[user?.id,user?.rol])

  useEffect(()=>{
    if(!user?.id)return undefined
    let active=true,busy=false,retryRefresh=false,queued=false
    setFetching(true)
    const poll=async()=>{
      if(marking.current)return
      if(busy){queued=true;return}
      busy=true
      const startedAt=mutation.current
      try{
        const params=new URLSearchParams({category,limit:String(limit)})
        if(unreadOnly)params.set('unread','1')
        const data=await api('/notifications?'+params.toString())
        if(!active||marking.current||startedAt!==mutation.current)return
        const notes=Array.isArray(data.notifications)?data.notifications:[]
        version.current=data.notificationsVersion||0
        const revision=data.revision??notes.map(x=>x.id).join(',')
        const latest=data.latestChange||'',latestState=data.latestStateChange||''
        const previous=last.current
        // El servidor filtra antes del límite. Si está actualizándose, filtrar la lista antigua localmente.
        const visible=notes.filter(n=>matchesCategory(n,category)&&(!unreadOnly||!n.leida))
        setItems(visible)
        setUnread(Number.isFinite(data.unread)?data.unread:notes.filter(n=>!n.leida).length)
        setTotal(Number.isFinite(data.total)?data.total:visible.length)
        setCounts(data.categoryCounts||null)
        if(!fastAvailable.current&&(!previous||retryRefresh||revision!==previous.revision))actualizarLotes()
        retryRefresh=false
        if(previous&&latestState&&latestState!==previous.latestState){
          const note=data.latestStateChangeNote||notes.find(n=>n.id===latestState)
          if(note)setToast(note)
        }else if(previous&&latest&&latest!==previous.latest){
          const note=data.latestChangeNote||notes.find(n=>n.id===latest)
          setToast(note||{id:latest,tipo:'cambio_compartido',mensaje:'Hay nuevos cambios en el sistema.'})
        }
        last.current={revision,latest,latestState}
        setError('')
      }catch(e){if(active){retryRefresh=true;setError(e.message)}}
      finally{busy=false;if(active){setFetching(false);if(queued){queued=false;poll()}}}
    }
    pollRef.current=poll
    poll()
    const interval=setInterval(poll,10000)
    const onVisible=()=>{if(document.visibilityState==='visible')poll()}
    window.addEventListener('focus',poll)
    document.addEventListener('visibilitychange',onVisible)
    return()=>{active=false;pollRef.current=null;clearInterval(interval);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',onVisible)}
  },[user?.id,user?.rol,actualizarLotes,category,limit,unreadOnly])

  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>setToast(null),8000)
    return()=>clearTimeout(timer)
  },[toast])

  const mark=async note=>{
    if(marking.current||note.leida)return
    marking.current=true;mutation.current++;setLoading(true)
    try{
      await api('/notifications/'+encodeURIComponent(note.id)+'/read',{method:'POST'})
      setItems(prev=>prev.map(n=>n.id===note.id?{...n,leida:true}:n))
      setUnread(n=>Math.max(0,n-1));setError('')
    }catch(e){setError(e.message)}finally{marking.current=false;setLoading(false);pollRef.current?.()}
  }
  const markAll=async()=>{
    if(marking.current||!unread)return
    marking.current=true;mutation.current++;setLoading(true)
    try{
      if(version.current<2)throw Error('Actualiza el backend en Render para marcar todas las notificaciones como leídas.')
      const result=await api('/notifications/read-all',{method:'POST'})
      setItems(prev=>prev.map(n=>({...n,leida:true})))
      setUnread(Number.isFinite(result.unread)?result.unread:0)
      if(unreadOnly){setTotal(0);setCounts(null)}
      setError('')
    }catch(e){setError(e.message)}finally{marking.current=false;setLoading(false);pollRef.current?.()}
  }
  const resetFilter=(nextCategory,nextUnread=unreadOnly)=>{
    setCategory(nextCategory);setUnreadOnly(nextUnread);setLimit(PAGE_SIZE);setExpanded(new Set())
  }
  const toggle=id=>setExpanded(prev=>{const next=new Set(prev);if(next.has(id))next.delete(id);else next.add(id);return next})
  const visibleItems=items.filter(n=>matchesCategory(n,category)&&(!unreadOnly||!n.leida))
  const openModule=n=>{
    const destination=n.destino||(n.tipo==='cotizacion_por_vencer'?'cotizaciones':'lotes')
    open(destination);setShow(false)
  }

  return <div className="gm-notifications">
    <button className="gm-notification-button" type="button" aria-label={'Notificaciones, '+unread+' sin leer'} aria-expanded={show} onClick={()=>{setShow(s=>!s);setToast(null);pollRef.current?.()}} title="Notificaciones y cambios del sistema">
      <Icon name="bell" size={19}/>{unread>0&&<span className="gm-notification-counter">{unread>99?'99+':unread}</span>}
    </button>
    {toast&&!show&&<div role="status" className="gm-shared-change-toast gm-notification-toast-v2">
      <div className="gm-notification-toast-text">
        <strong>{titleOf(toast)}</strong>
        <p>{summaryOf(toast)}{stateTransition(toast)?' · '+stateLabel(stateTransition(toast).previous)+' → '+stateLabel(stateTransition(toast).target):''}</p>
        <button type="button" className="gm-notification-toast-open" onClick={()=>{resetFilter('todas',false);setShow(true);setToast(null);pollRef.current?.()}}>Ver notificaciones</button>
      </div>
      <button type="button" aria-label="Cerrar aviso" onClick={()=>setToast(null)}><Icon name="close" size={16}/></button>
    </div>}

    {show&&<section className="gm-notification-panel gm-notification-panel-v2" aria-label="Notificaciones">
      <div className="gm-notification-head-v2">
        <div className="gm-notification-title">
          <div><strong>Notificaciones</strong><small className="gm-notification-unread-count">{unread?unread+' sin leer':'Estás al día'}</small></div>
          <button type="button" onClick={()=>setShow(false)} aria-label="Cerrar notificaciones"><Icon name="close" size={19}/></button>
        </div>
        <div className="gm-notification-toolbar">
          <label className="gm-notification-select"><Icon name="filter" size={14}/><select aria-label="Filtrar por categoría" value={category} onChange={e=>resetFilter(e.target.value)}>
            {NOTIFICATION_CATEGORIES.map(([key,label])=><option key={key} value={key}>{label}{counts?' ('+(counts[key]||0)+')':''}</option>)}
          </select></label>
          <button type="button" className="gm-notification-mark-all" disabled={loading||!unread} onClick={markAll} title="Marca todas las notificaciones de tu cuenta, incluso las de otras categorías"><Icon name="check" size={15}/><span>Marcar todas como leídas</span></button>
        </div>
        <div className="gm-notification-secondary">
          <label><input type="checkbox" checked={unreadOnly} onChange={e=>resetFilter(category,e.target.checked)}/> Solo sin leer</label>
          <small className={error?'gm-notification-sync-error':'gm-notification-sync'}>{error?'Sincronizando…':(fastReady?'Sincronización rápida · 2,5 s':'Actualización cada 10 s')}</small>
        </div>
        {error&&<p className="gm-error" role="alert">{error}</p>}
      </div>
      <div className="gm-notification-items gm-notification-list-v2" aria-busy={fetching}>
        {!visibleItems.length&&<p className="gm-notification-empty">{fetching?'Cargando notificaciones…':unreadOnly?'No hay notificaciones sin leer en esta categoría.':category==='todas'?'No hay notificaciones registradas.':'No hay notificaciones de '+categoryLabel(category).toLowerCase()+'.'}</p>}
        {visibleItems.map(n=>{
          const isQuote=n.tipo==='cotizacion_por_vencer',isReservation=n.tipo==='reserva_vencida'
          const active=isQuote&&n.vigente&&Date.parse(n.venceEn)>Date.now()
          const url=!canManage||!user.telefono?null:isQuote
            ? (active&&n.loteDisponible?whatsappUrl(n.contacto?.numero,sellerMessage(quoteReminderMessage(n),user)):null)
            : isReservation?whatsappUrl(n.contacto?.numero,sellerMessage(expiredMessage(n),user)):null
          const categoryKey=categoryOf(n),transition=stateTransition(n),isExpanded=expanded.has(n.id)
          const destination=n.destino||(isQuote?'cotizaciones':'lotes')
          return <article key={n.id} className={'gm-notification-card-v2 '+(n.leida?'gm-notification-read':'gm-notification-unread')}>
            <button type="button" className="gm-notification-summary" aria-expanded={isExpanded} aria-controls={'gm-notification-detail-'+n.id} onClick={()=>toggle(n.id)}>
              <span className="gm-notification-summary-main">
                <span className="gm-notification-summary-top"><span className={'gm-notification-chip gm-notification-chip-'+categoryKey}>{titleOf(n)}</span>{!n.leida&&<span className="gm-notification-new">Nueva</span>}</span>
                <strong className="gm-notification-subject">{summaryOf(n)}</strong>
                {transition&&<span className="gm-notification-transition"><span className={'gm-notification-state state-'+transition.previous}>{stateLabel(transition.previous)}</span><span aria-hidden="true">→</span><span className={'gm-notification-state state-'+transition.target}>{stateLabel(transition.target)}</span></span>}
                <small>{formatDate(n.fecha)} · {n.leida?'Leída':'Sin leer'}</small>
              </span>
              <span className="gm-notification-expand"><Icon name="right" size={16} className={isExpanded?'gm-notification-chevron-open':''}/><small>{isExpanded?'Menos':'Leer más'}</small></span>
            </button>
            {isExpanded&&<div className="gm-notification-detail" id={'gm-notification-detail-'+n.id}>
              {n.actor&&<small>Por: {n.actor}</small>}
              {isQuote&&canManage&&<small>{[n.quoteId,n.promocion].filter(Boolean).join(' · ')}</small>}
              {isQuote&&canManage&&<small>Vigente hasta: {formatDate(n.venceEn)}</small>}
              <p>{n.mensaje}</p>
              {canManage&&n.contacto&&<small>Contacto: {n.contacto.nombre} {n.contacto.apellido||''}</small>}
              {canManage&&isQuote&&active&&!n.loteDisponible&&<small>El lote ya no está disponible. Revisa su estado antes de contactar.</small>}
              {canManage&&isQuote&&active&&n.loteDisponible&&user.telefono&&!url&&<small>No hay un número de WhatsApp válido en la cotización.</small>}
              {canManage&&(isQuote||isReservation)&&!user.telefono&&<small>Registra tu número en Mi cuenta para enviar mensajes.</small>}
              {url&&<small>Asesor: {user.nombre} · {user.telefono}</small>}
              <div className="gm-notification-actions">
                {url&&<a href={url} onClick={e=>confirmSellerWhatsApp(e,user)} target="_blank" rel="noopener noreferrer"><Icon name="message" size={15}/> {isQuote?'Avisar por WhatsApp':'Preparar WhatsApp'}</a>}
                <button type="button" onClick={()=>openModule(n)}>{moduleNames[destination]||'Ver módulo'}</button>
                {!n.leida&&<button type="button" disabled={loading} onClick={()=>mark(n)}><Icon name="check" size={13}/> Marcar leída</button>}
              </div>
            </div>}
          </article>
        })}
        {total>visibleItems.length&&<button className="gm-notification-load-more" type="button" disabled={fetching} onClick={()=>setLimit(n=>Math.min(3000,n+PAGE_SIZE))}>Ver más notificaciones · {visibleItems.length} de {total}</button>}
      </div>
    </section>}
  </div>
}
