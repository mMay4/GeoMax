// Actualización puntual de la interfaz. Mantiene la sincronización y la API existentes.
import fs from 'node:fs'
import path from 'node:path'

const root=process.cwd(),marker='// GEOMAX_AVISOS_MANUAL_V1'
const edits=[]
function update(file,transform){
  const full=path.join(root,file),original=fs.readFileSync(full,'utf8')
  if(original.includes(marker)){console.log('Ya aplicado:',file);return}
  const source=original.replace(/\r\n/g,'\n')
  function replace(s,before,after){
    const first=s.indexOf(before)
    if(first===-1||s.indexOf(before,first+before.length)!==-1)
      throw Error('No se encontró un punto de instalación único en '+file+': '+before.slice(0,110))
    return s.slice(0,first)+after+s.slice(first+before.length)
  }
  const result=transform(source,replace)
  edits.push({file,full,original,result:original.includes('\r\n')?result.replace(/\n/g,'\r\n'):result})
}

try{
  for(const file of [
    'src/config/manual.js','src/components/Modules/UserManualPanel.jsx',
    'src/components/Reservations/NotificationAppearance.jsx',
    'src/utils/notification-appearance.js','src/styles/notification-appearance.css','src/styles/user-manual.css'
  ])fs.accessSync(path.join(root,file))
  update('src/components/Reservations/ReservationNotifications.jsx',(s,r)=>{
    s=r(s,"import '../../styles/notifications-v2.css'",`import '../../styles/notifications-v2.css'
${marker}
import {NotificationToast,NotificationToneIcon} from './NotificationAppearance.jsx'
import {notificationAppearance} from '../../utils/notification-appearance.js'
import '../../styles/notification-appearance.css'`)
    const start=s.indexOf('    {toast&&!show&&<div role="status" className="gm-shared-change-toast gm-notification-toast-v2">')
    const end=s.indexOf('    {show&&<section',start)
    if(start<0||end<0)throw Error('No se encontró el aviso emergente de Notificaciones V2.')
    s=s.slice(0,start)+`    {toast&&!show&&<NotificationToast note={toast} onOpen={()=>{resetFilter('todas',false);setShow(true);setToast(null);pollRef.current?.()}} onClose={()=>setToast(null)}/>}

`+s.slice(end)
    s=r(s,'const categoryKey=categoryOf(n),transition=stateTransition(n),isExpanded=expanded.has(n.id)','const appearance=notificationAppearance(n),transition=stateTransition(n),isExpanded=expanded.has(n.id)')
    s=r(s,"className={'gm-notification-card-v2 '+(n.leida?'gm-notification-read':'gm-notification-unread')}","className={'gm-notification-card-v2 gm-notification-card-v3 gm-tone-'+appearance.tone+' '+(n.leida?'gm-notification-read':'gm-notification-unread')}")
    s=r(s,'              <span className="gm-notification-summary-main">','              <NotificationToneIcon tone={appearance.tone}/>\n              <span className="gm-notification-summary-main">')
    s=r(s,'<span className={\'gm-notification-chip gm-notification-chip-\'+categoryKey}>{titleOf(n)}</span>','<span className="gm-notification-title-text">{appearance.title}</span>')
    s=r(s,'<strong className="gm-notification-subject">{summaryOf(n)}</strong>','<span className="gm-notification-subject">{appearance.subject}</span>')
    s=r(s,'{error&&<p className="gm-error" role="alert">{error}</p>}','{error&&<div className="gm-notification-inline-alert gm-tone-danger" role="alert"><NotificationToneIcon tone="danger" size={18}/><span>{error}</span></div>}')
    // Los filtros, la lectura, los enlaces y la sincronización permanecen sin cambios.
    return s
  })
  update('src/components/Layout/Sidebar.jsx',(s,r)=>{
    s=r(s,"import Icon from '../Common/Icon'","import Icon from '../Common/Icon'\n"+marker)
    const old="{user.rol==='admin'&&<button type=\"button\" className={module==='usuarios'?'active':''} onClick={()=>goModule('usuarios')}><Icon name=\"users\" size={16}/> Usuarios y permisos</button>}"
    const next="{user.rol==='admin'&&<><button type=\"button\" className={module==='usuarios'?'active':''} onClick={()=>goModule('usuarios')}><Icon name=\"users\" size={16}/> Usuarios y permisos</button><button type=\"button\" className={module==='manual'?'active':''} onClick={()=>goModule('manual')}><Icon name=\"report\" size={16}/> Manual de usuario</button></>}"
    return r(s,old,next)
  })
  update('src/components/Modules/ModulePanel.jsx',(s,r)=>{
    s=r(s,"import UsersPanel from './UsersPanel'","import UsersPanel from './UsersPanel'\n"+marker+"\nimport UserManualPanel from './UserManualPanel'")
    s=r(s,"  usuarios:['users','Usuarios y permisos']","  usuarios:['users','Usuarios y permisos'],\n  manual:['report','Manual de usuario']")
    s=r(s,"if(module==='usuarios' && user.rol!=='admin')return null","if(['usuarios','manual'].includes(module) && user?.rol!=='admin')return null")
    return r(s,"      {module==='usuarios' && <UsersPanel/>}","      {module==='usuarios' && <UsersPanel/>}\n      {module==='manual' && <UserManualPanel/>}")
  })
  update('src/components/Account/AccountPanel.jsx',(s,r)=>{
    s=r(s,"import UsersPanel from '../Modules/UsersPanel'","import UsersPanel from '../Modules/UsersPanel'\n"+marker+"\nimport UserManualPanel from '../Modules/UserManualPanel'")
    s=r(s,'className="account-tabs"','className="account-tabs gm-manual-tabs"')
    const current="{user.rol==='admin'&&<button type=\"button\" className={!editingContact&&tab==='usuarios'?'active':''} onClick={()=>selectTab('usuarios')} disabled={phoneBusy}>Usuarios</button>}"
    const legacy="{user.rol==='admin'&&<button type=\"button\" className={tab==='usuarios'?'active':''} onClick={()=>setTab('usuarios')}>Usuarios</button>}"
    if(s.includes(current)){
      s=r(s,current,current+"\n        {user.rol==='admin'&&<button type=\"button\" className={!editingContact&&tab==='manual'?'active':''} onClick={()=>selectTab('manual')} disabled={phoneBusy}>Manual de usuario</button>}")
      s=r(s,"</form>:tab==='usuarios'&&user.rol==='admin'?<UsersPanel/>:<AuditPanel compact/>}","</form>:tab==='manual'&&user.rol==='admin'?<UserManualPanel/>:tab==='usuarios'&&user.rol==='admin'?<UsersPanel/>:<AuditPanel compact/>}")
    }else{
      s=r(s,legacy,legacy+"{user.rol==='admin'&&<button type=\"button\" className={tab==='manual'?'active':''} onClick={()=>setTab('manual')}>Manual de usuario</button>}")
      s=r(s,"{tab==='bitacora'?<AuditPanel compact/>:<UsersPanel/>}","{tab==='manual'&&user.rol==='admin'?<UserManualPanel/>:tab==='usuarios'&&user.rol==='admin'?<UsersPanel/>:<AuditPanel compact/>}")
    }
    return s
  })
  // Validar todos los archivos antes de escribir los cambios.
  const written=[]
  try{
    for(const edit of edits){
      written.push(edit);fs.writeFileSync(edit.full,edit.result,'utf8');console.log('Actualizado:',edit.file)
    }
  }catch(e){for(const edit of written)fs.writeFileSync(edit.full,edit.original,'utf8');throw e}
  console.log('Avisos y manual instalados. Configura src/config/manual.js y ejecuta npm run build.')
}catch(e){
  console.error('No se pudo instalar:',e.message)
  console.error('No se aplicaron cambios parciales. Verifica que estés en la raíz del proyecto y tengas Notificaciones V2. Envía el mensaje si no coincide tu versión.')
  process.exitCode=1
}
