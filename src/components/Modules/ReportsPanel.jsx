import {useEffect,useMemo,useState} from 'react'
import {api,logAction} from '../../services/api'
import Icon from '../Common/Icon'
import {useAuth} from '../../context/AuthContext'
import {printReport} from '../../utils/report-print'
import {useMapContext} from '../../context/MapContext'
import {downloadCsv,statusLabel} from '../../utils/export'

const naturalSorter=new Intl.Collator('es',{numeric:true,sensitivity:'base'})
const clean=(value)=>value===null||value===undefined||value===''?'—':String(value)
const shortDate=(value)=>new Date(value).toLocaleDateString('es-BO',{timeZone:'America/La_Paz'})

/** Reporte general según DIseño recivo.pdf, con titulares sujetos a permisos. */
export default function ReportsPanel({initialUrbanization='todas'}={}){
  const {lotesRevision}=useMapContext()
  const {user}=useAuth()
  const canSeeOwners=['admin','editor'].includes(user?.rol)
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [loaded,setLoaded]=useState(false)
  const [summary,setSummary]=useState(null)
  const [lots,setLots]=useState([])
  const [filter,setFilter]=useState(initialUrbanization)
  const [status,setStatus]=useState('todos')
  const [error,setError]=useState('')
  const load=()=>{setLoading(true);setLoaded(false);return Promise.all([api('/summary'),api('/lots')])
    .then(([s,l])=>{setSummary(s);setLots(l.features||[]);setLoaded(true);setError('')})
    .catch(e=>{setLots([]);setError(e.message)})
    .finally(()=>setLoading(false))}
  useEffect(()=>{load()},[lotesRevision])

  const filtered=useMemo(()=>lots.filter(f=>
    (filter==='todas'||f.properties.urbanizacion===filter)&&
    (status==='todos'||f.properties.estado===status)
  ).sort((a,b)=>naturalSorter.compare(clean(a.properties.urbanizacion),clean(b.properties.urbanizacion))||naturalSorter.compare(clean(a.properties.manzano),clean(b.properties.manzano))||naturalSorter.compare(clean(a.properties.codigo),clean(b.properties.codigo))),[lots,filter,status])

  const count={disponible:0,reservado:0,vendido:0}
  for(const lot of filtered){
    if(lot.properties.estado in count)count[lot.properties.estado]++
  }

  // Consulta únicamente operaciones vigentes de los lotes filtrados; no añade PII al mapa.
  const reportRows=async()=>{
    const rows=[]
    for(let offset=0;offset<filtered.length;offset+=6){
      rows.push(...await Promise.all(filtered.slice(offset,offset+6).map(async f=>{
        const p=f.properties
        let propietario=p.estado==='disponible'?'MAX Inversiones':'Sin registrar'
        if(['reservado','vendido'].includes(p.estado)){
          if(!canSeeOwners)propietario='Restringido'
          else if(p.ultimaOperacionId){
            const {operations}=await api(`/lot-operations?lotId=${encodeURIComponent(p.id)}`)
            const op=(operations||[]).find(o=>o.id===p.ultimaOperacionId&&o.tipo===p.estado)
            const name=[op?.persona?.nombre,op?.persona?.apellido].filter(Boolean).join(' ').trim()
            if(name)propietario=name
          }
        }
        return {urbanizacion:clean(p.urbanizacion),codigo:clean(p.codigo),manzano:clean(p.manzano),superficie:p.superficie_m2,estado:statusLabel[p.estado]||clean(p.estado),propietario,reservado:p.estado==='reservado'}
      })))
    }
    return rows
  }
  const exportReport=async format=>{
    if(busy||loading||!loaded)return
    setBusy(true);setError('')
    try{
      const rows=await reportRows()
      if(format==='csv'){
        downloadCsv('GeoMax_Reporte_General_Lotes.csv',['Urbanización','Lote','Manzano','Superficie (m²)','Estado','Propietario'],rows.map(r=>[r.urbanizacion,r.codigo,r.manzano,r.superficie,r.estado,r.propietario]))
      }else{
        const grouped=new Map()
        for(const row of rows){if(!grouped.has(row.urbanizacion))grouped.set(row.urbanizacion,[]);grouped.get(row.urbanizacion).push(row)}
        await printReport({urbanization:filter==='todas'?'Todas las urbanizaciones':filter,status:status==='todos'?'':statusLabel[status]||status,date:shortDate(new Date()),groups:Array.from(grouped,([nombre,rows])=>({nombre,rows})),restricted:!canSeeOwners,baseUrl:new URL(import.meta.env.BASE_URL,window.location.origin).href})
      }
      logAction('exportar_reporte',`Reporte general de ${rows.length} lotes ${format.toUpperCase()} · ${filter}, ${status}`)
    }catch(e){setError(e.message||'No se pudo generar el reporte.')}
    finally{setBusy(false)}
  }

  return <div className="gm-stack">
    <div className="gm-row-wrap"><button type="button" className="gm-secondary" disabled={busy||loading} onClick={load}><Icon name="refresh" size={15}/> Actualizar</button></div>
    <div className="gm-two-col">
      <label className="gm-label">Urbanización<select disabled={busy||loading} value={filter} onChange={e=>setFilter(e.target.value)}><option value="todas">Todas</option>{(summary?.porUrbanizacion||[]).map(u=><option key={u.nombre} value={u.nombre}>{u.nombre}</option>)}</select></label>
      <label className="gm-label">Estado<select disabled={busy||loading} value={status} onChange={e=>setStatus(e.target.value)}><option value="todos">Todos</option>{Object.entries(statusLabel).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
    </div>
    <div className="gm-stats gm-stats-three">{[['Total',filtered.length],['Disponibles',count.disponible],['Reservados',count.reservado],['Vendidos',count.vendido]].map(([title,qty])=><div key={title}><small>{title}</small><strong>{qty}</strong></div>)}</div>
    <div className="gm-inline-actions"><button type="button" disabled={busy||loading||!loaded} onClick={()=>exportReport('csv')} className="gm-primary"><Icon name="download" size={17}/> Exportar CSV</button><button type="button" disabled={busy||loading||!loaded} onClick={()=>exportReport('pdf')} className="gm-secondary"><Icon name="print" size={17}/> Imprimir / PDF</button></div>
    {busy&&<p className="gm-muted" role="status">Preparando reporte y consultando titulares…</p>}
    <div className="gm-list">{filtered.slice(0,100).map(f=><article className="gm-list-card" key={f.properties.id}><div className="gm-list-details"><strong>{clean(f.properties.codigo)}</strong><small>Manzano {clean(f.properties.manzano)} · {clean(f.properties.superficie_m2)} m²</small></div><span className={'gm-pill '+f.properties.estado}>{statusLabel[f.properties.estado]||f.properties.estado}</span></article>)}</div>
    {filtered.length>100&&<p className="gm-muted">El listado en pantalla muestra 100 lotes. El PDF y el CSV incluyen todos los resultados.</p>}
    {error&&<p className="gm-error" role="alert">{error}</p>}

  </div>
}
