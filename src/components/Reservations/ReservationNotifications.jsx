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
  const initialized=useRef(false),last=useRef('')
  useEffect(()=>{
    if(!canManage)return undefined
    let active=true
    const poll=async()=>{
      try{
        const data=await api('/notifications')
        if(!active)return
        setItems(data.notifications)
        const signature=data.notifications.map(x=>x.id).join(',')
        if(initialized.current&&signature!==last.current)actualizarLotes()
        initialized.current=true
        last.current=signature
        setError('')
      }catch(e){if(active)setError(e.message)}
    }
    poll()
    const interval=setInterval(poll,10000)
    return()=>{active=false;clearInterval(interval)}
  },[canManage,actualizarLotes])
  // Las notificaciones de reservas requieren autorización comercial.
  if (!canManage) return null
  const unread=items.filter(n=>!n.leida).length
  const mark=async note=>{
    setLoading(true)
    try{
      await api(`/notifications/${note.id}/read`,{method:'POST'})
      setItems(prev=>prev.map(n=>n.id===note.id?{...n,leida:true}:n))
    }catch(e){setError(e.message)}finally{setLoading(false)}
  }
  return <div className="gm-notifications">
    <button className="gm-notification-button" type="button" aria-label={`Notificaciones, ${unread} sin leer`} aria-expanded={show} onClick={()=>setShow(s=>!s)} title="Reservas y cotizaciones">
      <Icon name="bell" size={19}/>{unread>0&&<span className="gm-notification-counter">{unread>99?'99+':unread}</span>}
    </button>
    {show&&<section className="gm-notification-panel" aria-label="Notificaciones">
      <div className="gm-notification-title"><strong>Notificaciones</strong><button type="button" onClick={()=>setShow(false)} aria-label="Cerrar notificaciones"><Icon name="close" size={16}/></button></div>
      {error&&<p className="gm-error" role="alert">{error}</p>}
      {!items.length&&<p className="gm-muted">No hay notificaciones registradas.</p>}
      <div className="gm-notification-items">{items.map(n=>{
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
          {!user.telefono&&<small>Registra tu número en Mi cuenta → Mi contacto para enviar mensajes.</small>}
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
