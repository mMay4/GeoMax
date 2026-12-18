// Actualización de interfaz: no modifica la API, la sincronización ni PostgreSQL.
import fs from 'node:fs'
import path from 'node:path'
const root=process.cwd()
const file='src/components/Reservations/ReservationNotifications.jsx'
const full=path.join(root,file),marker='// GEOMAX_NOTIFICATION_ACCORDION_V4'
try{
  for(const f of ['src/components/Reservations/NotificationCenterPanel.jsx','src/styles/notification-center-v4.css','src/utils/notification-accordion.js','src/utils/notification-links.js'])fs.accessSync(path.join(root,f))
  const original=fs.readFileSync(full,'utf8')
  if(original.includes(marker)){
    console.log('La actualización acordeón V4 ya está aplicada.')
  }else{
    let s=original.replace(/\r\n/g,'\n')
    function replace(before,after){
      const i=s.indexOf(before)
      if(i<0||s.indexOf(before,i+before.length)>=0)throw Error('No se reconoció un punto de instalación: '+before.slice(0,100))
      s=s.slice(0,i)+after+s.slice(i+before.length)
    }
    if(!s.includes('GEOMAX_NOTIFICATION_LINKS_V1')||!s.includes('openQuoteDetail')||!s.includes('openLotDetail'))
      throw Error('Instala primero la corrección de notificaciones con accesos directos (GEOMAX_NOTIFICATION_LINKS_V1).')
    // Aislar el panel conservando la campana, avisos emergentes, consultas y acciones.
    replace("import '../../styles/notifications-v2.css'","import '../../styles/notifications-v2.css'\n"+marker+"\nimport NotificationCenterPanel from './NotificationCenterPanel.jsx'")
    replace("  const [expanded,setExpanded]=useState(()=>new Set())\n","")
    replace("setToast(null);setExpanded(new Set());setCategory('todas')","setToast(null);setCategory('todas')")
    replace("setCategory(nextCategory);setUnreadOnly(nextUnread);setLimit(PAGE_SIZE);setExpanded(new Set())","setCategory(nextCategory);setUnreadOnly(nextUnread);setLimit(PAGE_SIZE)")
    replace("  const toggle=id=>setExpanded(prev=>{const next=new Set(prev);if(next.has(id))next.delete(id);else next.add(id);return next})\n","")
    const start=s.indexOf('    {show&&<section className="gm-notification-panel gm-notification-panel-v2"')
    const end=s.indexOf('    </section>}',start)
    if(start<0||end<0)throw Error('No se encontró el panel anterior.')
    const syncLabel=s.includes('ready:fastReady')?"error?'Sincronizando…':(fastReady?'Sincronización rápida · 2,5 s':'Actualización cada 10 s')":"error?'Sincronizando…':'Actualización cada 10 s'"
    s=s.slice(0,start)+`    {show&&<NotificationCenterPanel
      user={user} items={visibleItems} unread={unread} category={category} counts={counts}
      unreadOnly={unreadOnly} total={total} loading={loading} fetching={fetching}
      error={error} navigationError={navigationError} opening={opening}
      syncLabel={${syncLabel}}
      onClose={()=>setShow(false)} onFilter={resetFilter} onMarkAll={markAll}
      onOpen={openModule} onMark={mark} onLoadMore={()=>setLimit(n=>Math.min(3000,n+PAGE_SIZE))}
    />}`+s.slice(end+'    </section>}'.length)
    // Solo se escribe después de validar todos los puntos.
    fs.writeFileSync(full,original.includes('\r\n')?s.replace(/\n/g,'\r\n'):s,'utf8')
    console.log('Actualizado: '+file)
  }
  console.log('Notificaciones con acordeón V4 instaladas. Ejecuta npm run build y despliega Vercel.')
}catch(error){
  console.error('No se pudo instalar:',error.message)
  console.error('No se aplicaron cambios al archivo original. Envía el mensaje exacto.')
  process.exitCode=1
}
