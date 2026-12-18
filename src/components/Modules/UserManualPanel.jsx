import {BookOpen,ExternalLink,FileText} from 'lucide-react'
import {useAuth} from '../../context/AuthContext'
import {resolveManualUrl} from '../../config/manual.js'
import '../../styles/user-manual.css'

export default function UserManualPanel(){
  const {user}=useAuth()
  if(user?.rol!=='admin')return null
  const url=resolveManualUrl(import.meta.env.VITE_GEOMAX_MANUAL_URL)
  return <section className="gm-manual-card" aria-label="Manual de usuario de GeoMax">
    <div className="gm-manual-icon"><BookOpen size={25} strokeWidth={1.7} aria-hidden="true"/></div>
    <h3>Manual de usuario de GeoMax</h3>
    <p>Consulta las instrucciones de uso y administración del sistema.</p>
    <div className="gm-manual-file">
      <FileText size={23} strokeWidth={1.7} aria-hidden="true"/>
      <div><strong>Manual de usuario</strong><small>Documento PDF · GitHub</small></div>
    </div>
    {url?<a className="gm-manual-open" href={url} target="_blank" rel="noopener noreferrer">Ver manual <ExternalLink size={15} aria-hidden="true"/></a>:
      <p className="gm-manual-pending" role="status">El enlace al PDF aún no está configurado.</p>}
  </section>
}
