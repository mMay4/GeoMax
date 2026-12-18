import {useEffect,useRef,useState} from 'react'
import {bbox} from '@turf/turf'
import Icon from '../Common/Icon'
// GEOMAX_AVISOS_MANUAL_V1
import LayerController from '../Map/LayerController'
import ResponsiveDrawer from './ResponsiveDrawer'
import {useMapContext} from '../../context/MapContext'
import {useWorkspace} from '../../context/WorkspaceContext'
import {api,logAction} from '../../services/api'
import {useAuth} from '../../context/AuthContext'
import {MAP_VIEWS,switchMapView} from '../../utils/mapViews'
const MENU=[['resumen','dashboard','Resumen'],['urbanizaciones','urbanizations','Urbanizaciones y lotes'],['puntos','location','Puntos de interés'],['cotizaciones','quotes','Cotizaciones'],['reportes','reports','Reportes'],['bitacora','audit','Bitácora']]
export default function Sidebar(){
  const {user}=useAuth()
  const {sidebarOpen,baseMap,setBaseMap,map,setSelectedFeature,lotesRevision}=useMapContext()
  const {module,open}=useWorkspace()
  const [urbanizaciones,setUrbanizaciones]=useState([]),[error,setError]=useState(''),[selectedId,setSelectedId]=useState(null)
  useEffect(()=>{let active=true;api('/urbanizaciones').then(d=>{if(active){setUrbanizaciones(d.features);setError('')}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[lotesRevision])
  const goToUrbanization=f=>{
    try{const [w,s,e,n]=bbox(f);setSelectedId(f.properties.id);setSelectedFeature(null);map?.fitBounds([[w,s],[e,n]],{padding:70,maxZoom:18.35,duration:800,pitch:map.getPitch(),bearing:map.getBearing()});logAction('consulta_urbanizacion',f.properties.nombre,f.properties.id)}catch(e){setError(e.message)}
  }
  const cancelViewChange=useRef(null)
  useEffect(()=>()=>cancelViewChange.current?.(),[map])
  const changeBaseMap=k=>{
    if(!map||!MAP_VIEWS[k]||k===baseMap)return
    cancelViewChange.current?.()
    try{
      cancelViewChange.current=switchMapView(map,k)
      setBaseMap(k)
      logAction('cambio_vista',k)
    }catch(e){setError(e.message)}
  }
  const goModule=key=>{open(key)}
  return <>
    <aside className={`sidebar gm-sidebar ${sidebarOpen?'':'closed'}`} aria-label="Opciones del geovisor">
      <div className="gm-sidebar-content">
        <section className="gm-sidebar-section"><h2><Icon name="urbanizations" size={17}/> Urbanizaciones</h2><div className="gm-urbanizations">{urbanizaciones.map(f=><button key={f.properties.id} type="button" className={`gm-urbanization ${selectedId===f.properties.id?'active':''}`} onClick={()=>goToUrbanization(f)}>{f.properties.nombre}</button>)}{error&&<p className="gm-empty">{error}</p>}{!error&&!urbanizaciones.length&&<p className="gm-empty">Sin urbanizaciones registradas.</p>}</div></section>
        <div className="gm-sidebar-layer"><LayerController/></div>
        <section className="gm-sidebar-section"><h2><Icon name="map" size={17}/> Vistas</h2><div className="gm-views" role="group" aria-label="Tipo de mapa">{Object.entries(MAP_VIEWS).map(([k,{label}])=><button type="button" key={k} className={baseMap===k?'active':''} aria-pressed={baseMap===k} disabled={!map} title={k==='threeD'?'Vista satelital con terreno tridimensional':label} onClick={()=>changeBaseMap(k)}>{label}</button>)}</div></section>
        <section className="gm-sidebar-section gm-sidebar-legend"><h2>Estado de lotes</h2><div><span className="gm-dot sold"/> Vendidos</div><div><span className="gm-dot reserved"/> Reservados</div><div><span className="gm-dot available"/> Disponibles</div><div><span className="gm-dot pending"/> Por confirmar</div></section>
        <section className="gm-sidebar-section gm-sidebar-legend"><h2>Áreas de uso público</h2><div><span className="gm-dot green-area"/> Área verde</div><div><span className="gm-dot equipment-area"/> Área de equipamiento</div><div><span className="gm-dot road-area"/> Vías</div></section>
        <section className="gm-sidebar-section gm-sidebar-functions"><h2><Icon name="settings" size={17}/> Módulos de GeoMax</h2><div className="gm-menu-links">{MENU.map(([k,ic,label])=><button key={k} className={(module===k||(k==='urbanizaciones'&&module==='lotes'))?'active':''} type="button" onClick={()=>goModule(k)}><Icon name={ic} size={16}/>{label}</button>)}{user.rol==='admin'&&<><button type="button" className={module==='usuarios'?'active':''} onClick={()=>goModule('usuarios')}><Icon name="users" size={16}/> Usuarios y permisos</button><button type="button" className={module==='manual'?'active':''} onClick={()=>goModule('manual')}><Icon name="report" size={16}/> Manual de usuario</button></>}</div></section>
      </div>
    </aside>
    <ResponsiveDrawer open={sidebarOpen}/>
  </>
}
