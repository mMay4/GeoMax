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
// GEOMAX_NOTIFICATION_ACCORDION_V4
import NotificationCenterPanel from './NotificationCenterPanel.jsx'
// GEOMAX_NOTIFICATION_LINKS_V1
import {requestedDestination,findNotificationLot,notificationWhatsApp} from '../../utils/notification-links.js'
import '../../styles/notification-links.css'
// GEOMAX_AVISOS_MANUAL_V1
import {NotificationToast,NotificationToneIcon} from './NotificationAppearance.jsx'
import {notificationAppearance} from '../../utils/notification-appearance.js'
import '../../styles/notification-appearance.css'

const moduleNames={cotizaciones:'Ver cotizaciones',lotes:'Ver lotes',urbanizaciones:'Ver urbanizaciones',puntos:'Ver puntos de interés',usuarios:'Ver usuarios'}
const PAGE_SIZE=30

export default function ReservationNotifications(){
  const {user}=useAuth(),{actualizarLotes}=useMapContext(),{open,openQuoteDetail,openLotDetail}=useWorkspace()
  const canManage=user?.rol==='admin'||user?.rol==='editor'
  const [show,setShow]=useState(false),[items,setItems]=useState([])
  const [loading,setLoading]=useState(false),[fetching,setFetching]=useState(true),[error,setError]=useState('')
  const [unread,setUnread]=useState(0),[toast,setToast]=useState(null)
  const [category,setCategory]=useState('todas'),[unreadOnly,setUnreadOnly]=useState(false)
  const [limit,setLimit]=useState(PAGE_SIZE),[total,setTotal]=useState(0),[counts,setCounts]=useState(null)
  const [opening,setOpening]=useState(''),[navigationError,setNavigationError]=useState('')
  const last=useRef(null),pollRef=useRef(null),marking=useRef(false),version=useRef(0),mutation=useRef(0)
  const {available:fastAvailable,ready:fastReady}=useFastSync(user?.id,user?.rol,actualizarLotes,pollRef)

  useEffect(()=>{
    last.current=null;setItems([]);setUnread(0);setToast(null);setCategory('todas');setUnreadOnly(false);setLimit(PAGE_SIZE)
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
    setCategory(nextCategory);setUnreadOnly(nextUnread);setLimit(PAGE_SIZE)
  }
  const visibleItems=items.filter(n=>matchesCategory(n,category)&&(!unreadOnly||!n.leida))
  const openModule=async n=>{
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
  }

  return <div className="gm-notifications">
    <button className="gm-notification-button" type="button" aria-label={'Notificaciones, '+unread+' sin leer'} aria-expanded={show} onClick={()=>{setShow(s=>!s);setToast(null);pollRef.current?.()}} title="Notificaciones y cambios del sistema">
      <Icon name="bell" size={19}/>{unread>0&&<span className="gm-notification-counter">{unread>99?'99+':unread}</span>}
    </button>
    {toast&&!show&&<NotificationToast note={toast} onOpen={()=>{resetFilter('todas',false);setShow(true);setToast(null);pollRef.current?.()}} onClose={()=>setToast(null)} onView={requestedDestination(toast).kind!=='module'?()=>openModule(toast):undefined} viewDisabled={Boolean(opening)}/>}

    {show&&<NotificationCenterPanel
      user={user} items={visibleItems} unread={unread} category={category} counts={counts}
      unreadOnly={unreadOnly} total={total} loading={loading} fetching={fetching}
      error={error} navigationError={navigationError} opening={opening}
      syncLabel={error?'Sincronizando…':(fastReady?'Sincronización rápida · 2,5 s':'Actualización cada 10 s')}
      onClose={()=>setShow(false)} onFilter={resetFilter} onMarkAll={markAll}
      onOpen={openModule} onMark={mark} onLoadMore={()=>setLimit(n=>Math.min(3000,n+PAGE_SIZE))}
    />}
  </div>
}
