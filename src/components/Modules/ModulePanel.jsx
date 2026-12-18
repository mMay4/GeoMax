import {useWorkspace} from '../../context/WorkspaceContext'
import Icon from '../Common/Icon'
import DashboardPanel from './DashboardPanel'
import CatalogManager from './CatalogManager'
import UrbanizationManager from './UrbanizationManager'
import ReportsPanel from './ReportsPanel'
import QuotesPanel from './QuotesPanel'
import AuditPanel from './AuditPanel'
import UsersPanel from './UsersPanel'
// GEOMAX_AVISOS_MANUAL_V1
import UserManualPanel from './UserManualPanel'
import {useAuth} from '../../context/AuthContext'
const modules={
  resumen:['dashboard','Resumen general'],
  urbanizaciones:['urbanizations','Gestión de urbanizaciones y lotes'],
  lotes:['urbanizations','Gestión de urbanizaciones y lotes'],
  puntos:['location','Puntos de interés'],
  cotizaciones:['quotes','Cotizaciones'],
  reportes:['reports','Reportes'],
  bitacora:['audit','Bitácora'],
  usuarios:['users','Usuarios y permisos'],
  manual:['report','Manual de usuario']
}
export default function ModulePanel(){
  // GEOMAX_NOTIFICATION_LINKS_V1
  const {module,close,requestedLotId,clearRequestedLotId,requestedQuoteId,clearRequestedQuoteId}=useWorkspace()
  const {user}=useAuth()
  if(!module)return null
  if(!modules[module])return null
  if(['usuarios','manual'].includes(module) && user?.rol!=='admin')return null
  const [icon,title]=modules[module]
  return <aside className="gm-module-panel" role="dialog" aria-modal="false" aria-label={title}>
    <div className="gm-module-head">
      <span className="gm-module-icon"><Icon name={icon} size={20}/></span>
      <div><small>MAX INVERSIONES · GEOMAX</small><h2>{title}</h2></div>
      <button className="gm-icon-btn" type="button" title="Cerrar módulo" aria-label="Cerrar módulo" onClick={close}><Icon name="close" size={20}/></button>
    </div>
    <div className="gm-module-content" key={module}>
      {module==='resumen' && <DashboardPanel/>}
      {(module==='urbanizaciones'||module==='lotes') && <UrbanizationManager requestedLotId={requestedLotId} clearRequestedLotId={clearRequestedLotId} initialLots={module==='lotes'}/>}
      {module==='puntos' && <CatalogManager type="puntos"/>}
      {module==='cotizaciones' && <QuotesPanel requestedLotId={requestedLotId} clearRequestedLotId={clearRequestedLotId} requestedQuoteId={requestedQuoteId} clearRequestedQuoteId={clearRequestedQuoteId}/>}
      {module==='reportes' && <ReportsPanel/>}
      {module==='bitacora' && <AuditPanel/>}
      {module==='usuarios' && <UsersPanel/>}
      {module==='manual' && <UserManualPanel/>}
    </div>
  </aside>
}
