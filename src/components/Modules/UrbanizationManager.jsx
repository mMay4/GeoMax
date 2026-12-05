import {useEffect,useState} from 'react'
import {api} from '../../services/api'
import ReportsPanel from './ReportsPanel'
import {useMapContext} from '../../context/MapContext'
import CatalogManager from './CatalogManager'
import CommercialFields,{defaultGeneral} from './CommercialFields'
import Icon from '../Common/Icon'
import {normalizeGeneral} from '../../utils/commercial'
export default function UrbanizationManager({requestedLotId,clearRequestedLotId,initialLots=false}){
 const [view,setView]=useState(initialLots?'lots':'urbanizations'),[urban,setUrban]=useState(null),[terms,setTerms]=useState(null),[adopt,setAdopt]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const {actualizarDatos}=useMapContext()
 useEffect(()=>{if(requestedLotId){setView('lots');setUrban(null)}},[requestedLotId])
 const showLots=f=>{setUrban(f);setView('lots');setError('');setNotice('')}
 const showTerms=f=>{setUrban(f);setView('terms');setTerms({...defaultGeneral,...(f.properties.condiciones_generales||{})});setAdopt(false);setError('');setNotice('')}
 const showReport=f=>{setUrban(f);setView('report');setError('');setNotice('')}
 const back=()=>{setView('urbanizations');setUrban(null);setError('')}
 const save=async e=>{e.preventDefault();setError('');setBusy(true);try{
  normalizeGeneral(terms)
  const r=await api(`/urbanizaciones/${encodeURIComponent(urban.properties.id)}/precios-generales`,{method:'PATCH',body:{...terms,adoptar_anteriores:adopt}})
  actualizarDatos();setNotice(`Precios generales guardados. ${r.actualizados} lotes actualizados.`);back()
 }catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="gm-stack">
 {notice&&<p className="gm-success" role="status">{notice}</p>}
 {view!=='urbanizations'&&<button type="button" className="gm-text-btn" onClick={back}><Icon name="left" size={16}/> Volver a urbanizaciones</button>}
 {view==='urbanizations'&&<CatalogManager type="urbanizaciones" onViewLots={showLots} onGeneralTerms={showTerms} onReport={showReport}/>}
 {view==='lots'&&<><h3>{urban?.properties.nombre||'Todos los lotes'}</h3><CatalogManager key={urban?.properties.id||'all'} type="lotes" scopedUrban={urban?.properties.nombre||''} requestedLotId={requestedLotId} clearRequestedLotId={clearRequestedLotId}/></>}
 {view==='report'&&<ReportsPanel initialUrbanization={urban.properties.nombre}/>}
 {view==='terms'&&terms&&<form className="gm-form" onSubmit={save}><h3>Precios generales · {urban.properties.nombre}</h3><p className="gm-note">Los lotes disponibles o por confirmar sin precio individual heredan esta tarifa. Los reservados, vendidos y personalizados conservan sus condiciones.</p><CommercialFields general value={terms} onChange={setTerms}/><label className="gm-quote-check"><input type="checkbox" checked={adopt} onChange={e=>setAdopt(e.target.checked)}/> Aplicar también a lotes disponibles anteriores sin modalidad registrada, aunque tengan precio previo.</label><button className="gm-primary" disabled={busy} type="submit">{busy?'Guardando…':'Guardar precios generales'}</button></form>}
 {error&&<p className="gm-error">{error}</p>}
 </div>
}
