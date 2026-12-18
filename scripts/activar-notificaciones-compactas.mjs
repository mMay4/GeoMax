// V5: presenta tarjetas compactas. Mantiene la API, las acciones y los permisos existentes.
import fs from 'node:fs'
import {spawnSync} from 'node:child_process'

try {
  const panel='src/components/Reservations/NotificationCenterPanel.jsx'
  const wrapper='src/components/Reservations/ReservationNotifications.jsx'
  for (const file of [panel,wrapper,'src/styles/notification-center-v4.css','src/utils/notification-accordion.js','src/utils/notification-links.js']) {
    fs.accessSync(file)
  }
  const text=fs.readFileSync(panel,'utf8')
  if (!text.includes('data-geomax-notifications="compact-v5"')) {
    throw new Error('No se reemplazó NotificationCenterPanel.jsx con la versión compacta V5. Extrae el ZIP completo y acepta reemplazar los archivos.')
  }
  const connected=()=> {
    const source=fs.readFileSync(wrapper,'utf8')
    return source.includes('GEOMAX_NOTIFICATION_ACCORDION_V4') &&
      source.includes("import NotificationCenterPanel from './NotificationCenterPanel.jsx'") &&
      source.includes('{show&&<NotificationCenterPanel')
  }
  if (!connected()) {
    const result=spawnSync(process.execPath,['scripts/activar-notificaciones-acordeon.mjs'],{stdio:'inherit'})
    if (result.error) throw result.error
    if (result.status!==0||!connected()) throw new Error('El componente no se pudo conectar. Conserva el mensaje de la instalación anterior.')
  }
  console.log('GeoMax: notificaciones compactas V5 instaladas. Al abrir una, se cierra la anterior.')
  console.log('Ejecuta npm run build y sube los cambios a GitHub para desplegar Vercel.')
} catch (error) {
  console.error('Error de instalación:',error.message)
  process.exitCode=1
}
