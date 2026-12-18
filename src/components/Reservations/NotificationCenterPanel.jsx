import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import Icon from '../Common/Icon'
import {NOTIFICATION_CATEGORIES,categoryOf,titleOf,summaryOf,stateTransition,stateLabel,categoryLabel} from '../../utils/notification-view.js'
import {requestedDestination,notificationWhatsApp} from '../../utils/notification-links.js'
import {formatDate,confirmSellerWhatsApp} from '../../utils/reservas.js'
import {nextExpandedNotification} from '../../utils/notification-accordion.js'
import '../../styles/notification-center-v4.css'

const moduleNames={cotizaciones:'Ver cotizaciones',lotes:'Ver lotes',urbanizaciones:'Ver urbanizaciones',puntos:'Ver puntos de interés',usuarios:'Ver usuarios'}

export default function NotificationCenterPanel({
  user,items,unread,category,counts,unreadOnly,total,loading,fetching,error,navigationError,opening,
  syncLabel,onFilter,onClose,onMarkAll,onOpen,onMark,onLoadMore
}){
  const [expandedId,setExpandedId]=useState(null)
  const listRef=useRef(null)
  const canManage=['admin','editor'].includes(user?.rol)
  useEffect(()=>{setExpandedId(null);if(listRef.current)listRef.current.scrollTop=0},[category,unreadOnly,user?.id,user?.rol])
  const toggle=id=>setExpandedId(current=>nextExpandedNotification(current,id))
  // Al cerrar la tarjeta anterior, la nueva cabecera permanece a la vista.
  // Solo desplazamos la lista interior, nunca la página ni el mapa.
  useLayoutEffect(()=>{
    if(expandedId===null||!listRef.current)return
    const list=listRef.current
    const row=Array.from(list.children).find(el=>el.dataset.notificationId===String(expandedId))
    const summary=row?.querySelector('.gmn4-summary')
    if(!summary)return
    const viewport=list.getBoundingClientRect(),rect=summary.getBoundingClientRect()
    if(rect.top<viewport.top)list.scrollTop+=rect.top-viewport.top-8
    else if(rect.bottom>viewport.bottom)list.scrollTop+=rect.bottom-viewport.bottom+8
  },[expandedId])
  return <section className="gmn4-panel" data-geomax-notifications="compact-v5" aria-label="Notificaciones">
    <div className="gmn4-header">
      <div className="gmn4-heading">
        <div><h2>Notificaciones</h2><p>{unread?unread+' sin leer':'Estás al día'}</p></div>
        <button className="gmn4-close" type="button" onClick={onClose} aria-label="Cerrar notificaciones"><Icon name="close" size={20}/></button>
      </div>
      <div className="gmn4-toolbar">
        <label className="gmn4-filter"><Icon name="filter" size={15}/><select aria-label="Filtrar por categoría" value={category} onChange={e=>onFilter(e.target.value,unreadOnly)}>
          {NOTIFICATION_CATEGORIES.map(([key,label])=><option key={key} value={key}>{label}{counts?' ('+(counts[key]||0)+')':''}</option>)}
        </select></label>
        <button type="button" className="gmn4-mark-all" disabled={loading||!unread} onClick={onMarkAll} title="Marcar todas las notificaciones de tu cuenta como leídas"><Icon name="check" size={16}/><span>Marcar todas como leídas</span></button>
      </div>
      <div className="gmn4-secondary">
        <label><input type="checkbox" checked={unreadOnly} onChange={e=>onFilter(category,e.target.checked)}/> Solo sin leer</label>
        <span className={error?'gmn4-sync gmn4-sync-error':'gmn4-sync'}>{syncLabel}</span>
      </div>
      {error&&<p className="gmn4-error" role="alert">{error}</p>}
      {navigationError&&<p className="gmn4-error" role="alert">{navigationError}</p>}
    </div>
    <div className="gmn4-list" ref={listRef} aria-busy={fetching}
      style={{display:'block',minHeight:0,overflowY:'auto',overflowX:'hidden'}}>
      {!items.length&&<p className="gmn4-empty">{fetching?'Cargando notificaciones…':unreadOnly?'No hay notificaciones sin leer en esta categoría.':category==='todas'?'No hay notificaciones registradas.':'No hay notificaciones de '+categoryLabel(category).toLowerCase()+'.'}</p>}
      {items.map(n=>{
        const target=requestedDestination(n)
        const isQuote=target.kind==='quote',isReminder=n.tipo==='cotizacion_por_vencer'
        const active=isReminder&&n.vigente&&Date.parse(n.venceEn)>Date.now()
        const url=notificationWhatsApp(n,user)
        const transition=stateTransition(n),isExpanded=expandedId===n.id
        const direct=target.kind!=='module',group=categoryOf(n)
        const viewLabel=target.kind==='lot'?'Ver lote':isQuote?(target.id?'Ver cotización':'Ver cotizaciones'):(moduleNames[target.module]||'Ver módulo')
        return <article key={n.id} data-notification-id={String(n.id)}
          className={'gmn4-card'+(!n.leida?' gmn4-unread':'')+(isExpanded?' gmn4-open':'')}
          style={{display:'block',height:'auto',maxHeight:'none',flexShrink:0,overflow:'visible'}}>
          <button type="button" className="gmn4-summary" aria-expanded={isExpanded} aria-controls={'gmn4-detail-'+n.id} aria-label={(isExpanded?'Contraer ':'Desplegar ')+titleOf(n)+' — '+summaryOf(n)} onClick={()=>toggle(n.id)}>
            <span className="gmn4-summary-main">
              <span className="gmn4-summary-top"><span className={'gmn4-chip gmn4-chip-'+group}>{titleOf(n)}</span>{!n.leida&&<span className="gmn4-new">Nueva</span>}</span>
              {isExpanded&&<strong className="gmn4-subject">{summaryOf(n)}</strong>}
              {isExpanded&&transition&&<span className="gmn4-transition"><span className={'gmn4-state gmn4-state-'+transition.previous}>{stateLabel(transition.previous)}</span><span aria-hidden="true">→</span><span className={'gmn4-state gmn4-state-'+transition.target}>{stateLabel(transition.target)}</span></span>}
              {isExpanded&&<small>{formatDate(n.fecha)} · {n.leida?'Leída':'Sin leer'}</small>}
            </span>
            <span className="gmn4-expand" aria-hidden="true"><Icon name="right" size={17}/></span>
          </button>
          {isExpanded&&direct&&<div className="gmn4-actions gmn4-quick-actions">
            <button type="button" disabled={Boolean(opening)} onClick={()=>onOpen(n)}><Icon name="eye" size={15}/>{opening===n.id?'Abriendo…':viewLabel}</button>
            {url&&<a className="gmn4-whatsapp" href={url} onClick={e=>confirmSellerWhatsApp(e,user)} target="_blank" rel="noopener noreferrer" aria-label={n.contactoActual?'WhatsApp del titular actual':'Contactar por WhatsApp'}><Icon name="message" size={16}/>{n.contactoActual?'WhatsApp titular actual':'WhatsApp'}</a>}
          </div>}
          <div className="gmn4-detail" id={'gmn4-detail-'+n.id} hidden={!isExpanded}>
            {isExpanded&&<div className="gmn4-detail-content">
              {n.actor&&<small>Por: {n.actor}</small>}
              {isQuote&&canManage&&[n.quoteId,n.promocion].some(Boolean)&&<small>{[n.quoteId,n.promocion].filter(Boolean).join(' · ')}</small>}
              {isReminder&&canManage&&<small>Vigente hasta: {formatDate(n.venceEn)}</small>}
              <p>{n.mensaje}</p>
              {canManage&&n.contacto&&<small>{n.contactoActual?'Titular actual':'Contacto'}: {n.contacto.nombre} {n.contacto.apellido||''}</small>}
              {canManage&&isReminder&&active&&!n.loteDisponible&&<small>El lote ya no está disponible. Revisa su estado antes de ofrecerlo.</small>}
              {canManage&&direct&&user.telefono&&!url&&<small>No hay un contacto de WhatsApp válido para este aviso.</small>}
              {canManage&&direct&&!user.telefono&&<small>Registra tu número en Mi cuenta para enviar mensajes.</small>}
              {isQuote&&!target.id&&<small>Aviso antiguo sin referencia exacta; puedes consultar el historial.</small>}
              {url&&<small>Asesor: {user.nombre} · {user.telefono}</small>}
              <div className="gmn4-actions">
                {!direct&&<button type="button" disabled={Boolean(opening)} onClick={()=>onOpen(n)}>{viewLabel}</button>}
                {!n.leida&&<button type="button" disabled={loading} onClick={()=>onMark(n)}><Icon name="check" size={13}/> Marcar leída</button>}
              </div>
            </div>}
          </div>
        </article>
      })}
      {total>items.length&&<button className="gmn4-more" type="button" disabled={fetching} onClick={onLoadMore}>Ver más notificaciones · {items.length} de {total}</button>}
    </div>
  </section>
}
