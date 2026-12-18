import {CircleCheck,TriangleAlert,Info,CircleX,X} from 'lucide-react'
import {notificationAppearance} from '../../utils/notification-appearance.js'

const icons={success:CircleCheck,warning:TriangleAlert,info:Info,danger:CircleX}

export function NotificationToneIcon({tone,size=21}){
  const Graphic=icons[tone]||Info
  return <span className="gm-notification-tone-icon" aria-hidden="true"><Graphic size={size} strokeWidth={1.9}/></span>
}

export function NotificationToast({note,onOpen,onClose,onView,viewDisabled=false}){
  const {tone,title,subtitle}=notificationAppearance(note)
  return <div className={'gm-shared-change-toast gm-notification-toast-v3 gm-tone-'+tone}>
    <div className="gm-notification-toast-live" role="status">
      <button type="button" className="gm-notification-toast-main" onClick={onOpen} title="Ver notificaciones" aria-label={title+'. '+subtitle+'. Ver notificaciones'}>
        <NotificationToneIcon tone={tone} size={23}/>
        <span className="gm-notification-toast-copy"><strong>{title}</strong><span>{subtitle}</span></span>
      </button>
    </div>
    {onView&&<button type="button" className="gm-notification-toast-ver" onClick={onView} disabled={viewDisabled} aria-label="Ver registro de la notificación">Ver</button>}
    <button type="button" className="gm-notification-toast-dismiss" onClick={onClose} aria-label="Cerrar aviso"><X size={17} strokeWidth={2}/></button>
  </div>
}
