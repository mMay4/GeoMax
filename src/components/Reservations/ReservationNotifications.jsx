import {useEffect,useRef,useState} from 'react'
import {useAuth} from '../../context/AuthContext'
import {useMapContext} from '../../context/MapContext'
import {useWorkspace} from '../../context/WorkspaceContext'
import {api} from '../../services/api'
import Icon from '../Common/Icon'
import {expiredMessage,formatDate,whatsappUrl,quoteReminderMessage,sellerMessage,confirmSellerWhatsApp} from '../../utils/reservas'

export default function ReservationNotifications(){
  const {user}=useAuth(),{actualizarLotes}=useMapContext(),{open}=useWorkspace()
  const canManage=user?.rol==='admin'||user?.rol==='editor'
  const [show,setShow]=useState(false),[items,setItems]=useState([])
  const [loading,setLoading]=useState(false),[error,setError]=useState('')
  const [unread,setUnread]=useState(0),[toast,setToast]=useState(null)
  const last=useRef(null),pollRef=useRef(null),marking=useRef(false)
  useEffect(()=>{
    if(!user?.id)return undefined
    let active=true,busy=false,retryRefresh=false
    last.current=null
    const poll=async()=>{
      if(busy||marking.current)return
      busy=true
      try{
        const data=await api('/notifications')
        if(!active||marking.current)return
        const notes=Array.isArray(data.notifications)?data.notifications:[]
        // Compatible con el servidor anterior durante el despliegue gradual.
        const revision=data.revision??notes.map(x=>x.id).join(',')
        const latest=data.latestChange||''
        const previous=last.current
        setItems(notes)
        setUnread(Number.isFinite(data.unread)?data.unread:notes.filter(n=>!n.leida).length)
        if(!previous||retryRefresh||revision!==previous.revision)actualizarLotes()
        retryRefresh=false
        if(previous&&latest&&latest!==previous.latest){
          const note=notes.find(n=>n.id===latest)
          setToast({id:latest,actor:note?.actor||'GeoMax',mensaje:note?.mensaje||'Hay nuevos cambios en el sistema.',codigo:note?.codigo||''})
        }
        last.current={revision,latest}
        setError('')
      }catch(e){if(active){retryRefresh=true;setError(e.message)}}
      finally{busy=false}
    }
    pollRef.current=poll
    poll()
    const interval=setInterval(poll,10000)
    const onVisible=()=>{if(document.visibilityState==='visible')poll()}
    window.addEventListener('focus',poll)
    document.addEventListener('visibilitychange',onVisible)
    return()=>{active=false;pollRef.current=null;clearInterval(interval);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',onVisible)}
  },[user?.id,user?.rol,actualizarLotes])
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>setToast(null),8000)
    return()=>clearTimeout(timer)
  },[toast])
  const mark=async note=>{
    if(marking.current)return
    marking.current=true;setLoading(true)
    try{
      await api(`/notifications/${note.id}/read`,{method:'POST'})
      setItems(prev=>prev.map(n=>n.id===note.id?{...n,leida:true}:n))
      if(!note.leida)setUnread(n=>Math.max(0,n-1))
    }catch(e){setError(e.message)}finally{marking.current=false;setLoading(false);pollRef.current?.()}
  }
  return <div className="gm-notifications">
    <button className="gm-notification-button" type="button" aria-label={`Notificaciones, ${unread} sin leer`} aria-expanded={show} onClick={()=>setShow(s=>!s)} title="Notificaciones y cambios del sistema">
      <Icon name="bell" size={19}/>{unread>0&&<span className="gm-notification-counter">{unread>99?'99+':unread}</span>}
    </button>
    {toast&&<div role="status" className="gm-shared-change-toast">
      <div><strong>GeoMax · Cambio registrado</strong><p>{toast.actor}: {toast.mensaje}{toast.codigo?` · ${toast.codigo}`:''}</p><small>Actualización automática solicitada. Si tienes un formulario abierto, revisa los datos antes de guardar.</small></div>
      <button type="button" aria-label="Cerrar aviso" onClick={()=>setToast(null)}><Icon name="close" size={16}/></button>
    </div>}
    {show&&<section className="gm-notification-panel" aria-label="Notificaciones">
      <div className="gm-notification-title"><strong>Notificaciones</strong><button type="button" onClick={()=>setShow(false)} aria-label="Cerrar notificaciones"><Icon name="close" size={16}/></button></div>
      <small style={{display:'block',color:error?'#aa592c':'#30795A'}}>{error?'Sincronización no disponible · reintentando':'Sincronización automática cada 10 s'}</small>
      {error&&<p className="gm-error" role="alert">{error}</p>}
      {!items.length&&<p className="gm-muted">No hay notificaciones registradas.</p>}
      <div className="gm-notification-items">{items.map(n=>{
        if(n.tipo==='cambio_compartido'||!canManage)return <article key={n.id} className={n.leida?'gm-notification-read':'gm-notification-unread'}>
          <strong>{n.tipo==='cambio_compartido'?'Cambio en GeoMax':'Reserva vencida'}</strong>
          {n.actor&&<small>Por: {n.actor}</small>}
          {(n.codigo||n.urbanizacion)&&<small>{[n.codigo,n.urbanizacion].filter(Boolean).join(' · ')}</small>}
          <p>{n.mensaje}</p><small>{formatDate(n.fecha)} · {n.leida?'Leída':'Nueva'}</small>
          <div className="gm-notification-actions">
            <button type="button" onClick={()=>{open(n.destino||'lotes');setShow(false)}}>Ver módulo</button>
            {!n.leida&&<button type="button" disabled={loading} onClick={()=>mark(n)}>Marcar leída</button>}
          </div>
        </article>
        const isQuote=n.tipo==='cotizacion_por_vencer' 
        const active=isQuote&&n.vigente&&Date.parse(n.venceEn)>Date.now()
        const url=!user.telefono?null:isQuote
          ? (active&&n.loteDisponible?whatsappUrl(n.contacto?.numero,sellerMessage(quoteReminderMessage(n),user)):null)
          : whatsappUrl(n.contacto?.numero,sellerMessage(expiredMessage(n),user))
        return <article key={n.id} className={n.leida?'gm-notification-read':'gm-notification-unread'}>
          {isQuote&&<span className="gm-quote-reminder-label">{active?'Cotización por vencer':'Cotización vencida'}</span>}
          <strong>{n.codigo} · {n.urbanizacion}</strong>
          {isQuote&&<small>{n.quoteId}{n.promocion?` · ${n.promocion}`:''}</small>}
          {isQuote&&<small>Vigente hasta: {formatDate(n.venceEn)}</small>}
          <small>{formatDate(n.fecha)} · {n.leida?'Leída':'Nueva'}</small>
          <p>{n.mensaje}</p>
          {n.contacto&&<small>Contacto: {n.contacto.nombre} {n.contacto.apellido||''}</small>}
          {isQuote&&active&&!n.loteDisponible&&<small>El lote ya no está disponible. Revisa su estado antes de contactar.</small>}
          {isQuote&&active&&n.loteDisponible&&user.telefono&&!url&&<small>No hay un número de WhatsApp válido en la cotización.</small>}
          {!user.telefono&&<small>Registra tu número en Mi cuenta → icono de edición para enviar mensajes.</small>}
          {url&&<small>Asesor: {user.nombre} · {user.telefono}</small>}
          <div className="gm-notification-actions">
            {url&&<a href={url} onClick={e=>confirmSellerWhatsApp(e,user)} target="_blank" rel="noopener noreferrer"><Icon name="message" size={15}/> {isQuote?'Avisar por WhatsApp':'Preparar WhatsApp'}</a>}
            <button type="button" onClick={()=>{open(isQuote?'cotizaciones':'lotes');setShow(false)}}>{isQuote?'Ver cotizaciones':'Ver lotes'}</button>
            {!n.leida&&<button type="button" disabled={loading} onClick={()=>mark(n)}>Marcar leída</button>}
          </div>
        </article>
      })}</div>
    </section>}
  </div>
}
