import {useEffect,useMemo,useState} from 'react'
import {bbox} from '@turf/turf'
import {api} from '../../services/api'
import {useAuth} from '../../context/AuthContext'
import {useMapContext} from '../../context/MapContext'
import {useWorkspace} from '../../context/WorkspaceContext'
import {money,statusLabel} from '../../utils/export'
import Icon from '../Common/Icon'
import OperationFields,{emptyOperation,operationPayload} from '../Reservations/OperationFields'
import Countdown from '../Reservations/Countdown'
import {formatExactoBoliviano} from '../../utils/financing'
import {parseUrbanPlan,validLocation} from '../../utils/urbanPlan'
import {priceMode} from '../../utils/commercial'
import CommercialFields from './CommercialFields'
import {formatDate,whatsappUrl,sellerMessage,confirmSellerWhatsApp} from '../../utils/reservas'
const CONFIG={
  urbanizaciones:{label:'urbanización',plural:'urbanizaciones',newButton:'Nueva urbanización'},
  lotes:{label:'lote',plural:'lotes',newButton:'Nuevo lote'},
  puntos:{label:'punto de interés',plural:'puntos',newButton:'Nuevo punto'}
}
function initial(type,urbanizations){
  if(type==='urbanizaciones')return {nombre:'',descripcion:'',direccion:'',latitud:'',longitud:'',geometry:null,plano:null}
  if(type==='puntos')return {nombre:'',tipo:'otro',descripcion:'',geometry:null}
  return {modo_precio:'general',codigo:'',urbanizacion:urbanizations[0]?.properties?.nombre||'',estado:'disponible',superficie_m2:'',precio:'',precio_usd:'',cuota_inicial_usd:'',plazo_meses:'',tipo_cambio:'7',promocion:'',vigencia_cotizacion_dias:'',fecha_venta:'',servicios:[],manzano:'',observaciones:'',geometry:null}
}
export default function CatalogManager({type,requestedLotId=null,clearRequestedLotId=()=>{},scopedUrban='',onViewLots,onGeneralTerms,onReport}){
  const {user}=useAuth(),{map,setSelectedFeature,actualizarDatos,lotesRevision}=useMapContext()
  const {captured,setCaptured,beginDrawing}=useWorkspace()
  const [list,setList]=useState([]),[urbanizations,setUrbanizations]=useState([]),[counts,setCounts]=useState({})
  const [filter,setFilter]=useState(''),[stateFilter,setStateFilter]=useState('todos')
  const [form,setForm]=useState(null),[editingId,setEditingId]=useState(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [history,setHistory]=useState([])
  const [originalState,setOriginalState]=useState('disponible')
  const [operation,setOperation]=useState(emptyOperation)
  const [lotOperations,setLotOperations]=useState([])
  const canEdit=user.rol==='admin'||user.rol==='editor'
  const admin=user.rol==='admin'
  const config=CONFIG[type]
  const newUrbanization=type==='urbanizaciones'&&!editingId
  useEffect(()=>{if(type==='urbanizaciones')api('/summary').then(s=>setCounts(Object.fromEntries(s.porUrbanizacion.map(u=>[u.nombre,u.total])))).catch(()=>{})},[type,lotesRevision])
  const load=async()=>{
    const [collection, urb]=await Promise.all([api('/'+type),api('/urbanizaciones')])
    setList(collection.features)
    setUrbanizations(urb.features)
  }
  useEffect(()=>{let alive=true;Promise.all([api('/'+type),api('/urbanizaciones')]).then(([d,u])=>{if(alive){setList(d.features);setUrbanizations(u.features)}}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false}},[type,lotesRevision])
  useEffect(()=>{
    if(!captured||!form)return
    setForm(f=>type==='urbanizaciones'&&captured.type==='Point'?{...f,latitud:String(captured.coordinates[1]),longitud:String(captured.coordinates[0])}:{...f,geometry:captured})
    setCaptured(null)
    setNotice('Geometría capturada. Revisa los datos y guarda el registro.')
  },[captured,form,setCaptured])
  const filtered=useMemo(()=>list.filter(f=>{
    const p=f.properties
    const text=[p.nombre,p.codigo,p.urbanizacion,p.manzano,p.tipo].join(' ').toLowerCase()
    return (!scopedUrban||type!=='lotes'||p.urbanizacion===scopedUrban)&&text.includes(filter.toLowerCase()) && (type!=='lotes'||stateFilter==='todos'||p.estado===stateFilter)
  }),[list,filter,stateFilter,type,scopedUrban])
  const startNew=()=>{setForm({...initial(type,urbanizations),...(type==='lotes'&&scopedUrban?{urbanizacion:scopedUrban}:{})});setEditingId(null);setOriginalState('disponible');setOperation(emptyOperation());setLotOperations([]);setError('');setNotice('');setHistory([])}
  const edit=f=>{
    setEditingId(f.properties.id)
    setForm({...f.properties,tipo_cambio:f.properties.tipo_cambio||'7',geometry:f.geometry,...(type==='lotes'?{modo_precio:priceMode(f.properties)}:{}),...(type==='urbanizaciones'?{latitud:f.properties.coordenada_referencia?.[1]??'',longitud:f.properties.coordenada_referencia?.[0]??'',plano:null}:{})})
    setOriginalState(f.properties.estado||'disponible')
    setOperation(emptyOperation());setLotOperations([])
    setError('');setNotice('')
    if(type==='lotes'){
      api(`/lots/${f.properties.id}/history`).then(d=>setHistory(d.entries)).catch(()=>setHistory([]))
      api('/lot-operations?lotId='+encodeURIComponent(f.properties.id)).then(d=>{
        setLotOperations(d.operations)
        const recent=d.operations[0]
        if(recent?.persona)setOperation(old=>({...old,...recent.persona}))
      }).catch(()=>setLotOperations([]))
    }else setHistory([])
  }
  useEffect(()=>{
    if(type!=='lotes'||!requestedLotId||!list.length)return
    const selected=list.find(f=>String(f.properties.id)===String(requestedLotId))
    if(!selected)return
    if(canEdit)edit(selected)
    else {setFilter(selected.properties.codigo||'');setStateFilter('todos')}
    clearRequestedLotId()
  },[type,requestedLotId,list,canEdit,clearRequestedLotId])
  const focus=f=>{
    try{
      if(f.geometry.type==='Point')map?.flyTo({center:f.geometry.coordinates,zoom:16,essential:true})
      else {
        const [w,s,e,n]=bbox(f)
        map?.fitBounds([[w,s],[e,n]],{padding:80,maxZoom:17,duration:700,pitch:map.getPitch(),bearing:map.getBearing()})
      }
      setSelectedFeature(type==='lotes'?f:null)
    }catch(e){setError(e.message)}
  }
  const submit=async e=>{
    e.preventDefault();setError('');setNotice('')
    if(!form?.geometry){setError('Debes dibujar o importar una geometría antes de guardar.');return}
    setBusy(true)
    try{
      const fullImport=newUrbanization&&form.plano
      const path=fullImport?'/urbanizaciones/import':(type==='lotes'?'/lots':'/'+type)+(editingId?'/'+editingId:'')
      if(type==='urbanizaciones'&&(String(form.latitud??'').trim()||String(form.longitud??'').trim()))validLocation(form.latitud,form.longitud)
      const payload={...form, geometry:form.geometry}
      if(!fullImport)delete payload.plano
      delete payload.planoResumen
      if(type==='lotes'){
        if(form.estado!==(editingId?originalState:'disponible') && ['reservado','vendido'].includes(form.estado))
          payload.operacion=operationPayload(operation,form.estado)
        payload.superficie_m2=form.superficie_m2===''?null:Number(form.superficie_m2)
        payload.precio=form.precio===''?null:Number(form.precio)
        payload.precio_usd=(form.precio_usd??'').toString().trim()
        payload.cuota_inicial_usd=(form.cuota_inicial_usd??'').toString().trim()
        payload.plazo_meses=form.plazo_meses===''||form.plazo_meses===null||form.plazo_meses===undefined?null:Number(form.plazo_meses)
        payload.tipo_cambio=form.tipo_cambio||'7'
        payload.promocion=(form.promocion??'').toString().trim()
        payload.vigencia_cotizacion_dias=form.estado==='reservado'&&form.vigencia_cotizacion_dias!==''&&form.vigencia_cotizacion_dias!==null&&form.vigencia_cotizacion_dias!==undefined?Number(form.vigencia_cotizacion_dias):null
        payload.fecha_venta=form.estado==='vendido'?form.fecha_venta||null:null
        payload.servicios=Array.isArray(form.servicios)?form.servicios:[]
      }
      const result=await api(path,{method:editingId?'PATCH':'POST',body:payload})
      await load();actualizarDatos()
      setNotice(fullImport?`Urbanización creada con ${result.lotes} lotes y ${result.areas} áreas protegidas.`:editingId?'Registro actualizado.':'Registro creado correctamente.')
      setForm(null);setEditingId(null)
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  // GEOMAX_URBAN_DELETE_V1
  const remove=async f=>{
    if(busy)return
    setError('');setNotice('')
    if(type==='urbanizaciones'){
      if(!admin){setError('Solo el administrador puede eliminar una urbanización.');return}
      setBusy(true)
      try{
        const route='/urbanizaciones/'+encodeURIComponent(f.properties.id)+'/eliminacion-definitiva'
        const preview=await api(route)
        if(!preview.allowed){setError(preview.reasons.join(' '));return}
        const typed=window.prompt('Se eliminará definitivamente «'+preview.name+'» junto con '+preview.lotCount+' lotes y '+preview.areaCount+' áreas. No se eliminarán otras urbanizaciones. Se guardará un respaldo.\n\nPara confirmar, escribe el nombre exacto de la urbanización:')
        if(typed===null)return
        if(typed!==preview.name){setError('El nombre no coincide. No se eliminó nada.');return}
        const result=await api(route,{method:'POST',body:{confirmName:typed,fingerprint:preview.fingerprint}})
        await load();actualizarDatos()
        setNotice('Urbanización eliminada: '+result.lotes+' lotes y '+result.areas+' áreas. Respaldo guardado.')
      }catch(e){setError(e.message)}finally{setBusy(false)}
      return
    }
    if(!window.confirm(`¿Eliminar ${config.label} «${f.properties.nombre||f.properties.codigo}»? Esta operación quedará en bitácora.`))return
    try{await api(`/${type}/${f.properties.id}`,{method:'DELETE'});await load();actualizarDatos();setNotice('Registro eliminado.');setError('')}
    catch(e){setError(e.message)}
  }
  const importGeo=async e=>{
    const file=e.target.files?.[0];if(!file)return
    try{
      if(file.size>1_800_000)throw Error('El archivo supera el límite de 1,8 MB. Simplifica el plano en QGIS.')
      const payload=JSON.parse(await file.text())
      if(newUrbanization){
        const parsed=parseUrbanPlan(payload)
        setForm(f=>({...f,plano:payload,geometry:parsed.perimetro||f.geometry,planoResumen:{lotes:parsed.lotes.length,areas:parsed.areas.length,perimetro:!!parsed.perimetro}}))
        setNotice(`Plano validado: ${parsed.lotes.length} lotes, ${parsed.areas.length} áreas.${parsed.perimetro?' Perímetro importado.':' Dibuja el perímetro para completar la importación.'}`);setError('');return
      }
      if(payload.type==='FeatureCollection'&&payload.features?.length!==1)throw Error('Selecciona un archivo con una única geometría para este registro.')
      const geometry=payload.type==='FeatureCollection'?payload.features?.[0]?.geometry:payload.type==='Feature'?payload.geometry:payload
      if(!geometry||geometry.type!==(type==='puntos'?'Point':'Polygon'))throw Error('Tipo de geometría no válido.')
      setForm(f=>({...f,geometry}))
      setNotice('Geometría importada. Comprueba los atributos antes de guardar.')
      setError('')
    }catch(err){setError('No se pudo importar el GeoJSON: '+err.message)}finally{e.target.value=''}
  }
  return <div className="gm-stack">
    {!form ? <>
      <div className="gm-row-wrap">
        <p className="gm-muted">{filtered.length} {config.plural} registrados.</p>
        {canEdit&&<button className="gm-primary" type="button" onClick={startNew}><Icon name="add" size={16}/>{config.newButton}</button>}
      </div>
      <label className="gm-label">Buscar
        <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Nombre, código o manzano…"/>
      </label>
      {type==='lotes'&&<label className="gm-label">Estado
        <select value={stateFilter} onChange={e=>setStateFilter(e.target.value)}>
          <option value="todos">Todos</option>
          {Object.entries(statusLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select>
      </label>}
      <div className="gm-list">
        {filtered.map(f=>{
          const p=f.properties
          const protectedRecord=p.solo_lectura===true || /areas?[ _-]+verdes?|zonas?[ _-]+verdes?|equipamiento/i.test(`${p.tipo||''} ${p.categoria||''} ${p.clase||''} ${p.uso_suelo||''} ${p.nombre||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,''))
          return <article className="gm-list-card" key={p.id}>
            <div className="gm-list-details"><strong>{p.nombre||p.codigo}</strong>
              <small>{type==='lotes'?`${p.urbanizacion} · Manzano ${p.manzano||'—'} · ${p.superficie_m2??'—'} m²`:type==='puntos'?p.tipo:`${counts[p.nombre]??0} lotes · Sucre`}</small>
              {type==='urbanizaciones'&&p.condiciones_generales&&<small>Tarifa general: US$ {Number(p.condiciones_generales.precio_m2_usd).toLocaleString('es-BO',{maximumFractionDigits:4})}/m²</small>}
              {type==='lotes'&&<span className={'gm-pill '+p.estado}>{statusLabel[p.estado]||p.estado}{p.precio_usd?` · US$ ${formatExactoBoliviano(p.precio_usd)}`:p.precio!==null&&p.precio!==undefined?` · ${money(p.precio)}`:''}</span>}
              {type==='lotes'&&p.estado==='reservado'&&p.reservaVenceEn&&<Countdown expiresAt={p.reservaVenceEn}/>}
            </div>
            <div className={"gm-row-actions "+(type==='urbanizaciones'?'gm-urban-actions':'')}>
              {type==='urbanizaciones'&&onViewLots&&<button type="button" onClick={()=>onViewLots(f)} title="Ver lotes" aria-label="Ver lotes"> <Icon name="layers" size={15}/> Lotes</button>}
              {type==='urbanizaciones'&&canEdit&&onGeneralTerms&&<button type="button" onClick={()=>onGeneralTerms(f)} title="Precios generales" aria-label="Precios generales">Precios</button>}
              <button onClick={()=>focus(f)} title="Ver en mapa" aria-label="Ver en mapa"><Icon name="location" size={16}/></button>
              {type==='urbanizaciones'&&onReport&&<button type="button" title="Reporte de urbanización" aria-label="Reporte de urbanización" onClick={()=>onReport(f)}><Icon name="reports" size={16}/></button>}
              {canEdit&&!protectedRecord&&<button onClick={()=>edit(f)} title="Editar" aria-label="Editar"><Icon name="edit" size={16}/></button>}
              {admin&&!protectedRecord&&<button className="danger" onClick={()=>remove(f)} title="Eliminar" aria-label="Eliminar"><Icon name="delete" size={16}/></button>}
            </div>
          </article>
        })}
        {!filtered.length&&<p className="gm-muted">No hay registros con estos filtros.</p>}
      </div>
    </> : <>
      <button className="gm-text-btn" type="button" onClick={()=>{setForm(null);setError('');setNotice('')}}><Icon name="left" size={16}/> Volver al listado</button>
      <h3>{editingId?`Editar ${config.label}`:config.newButton}</h3>
      <form onSubmit={submit} className="gm-form">
        {type==='urbanizaciones'&&<>
          <label>Nombre de urbanización<input required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label>
          <label>Dirección o referencia<input value={form.direccion||''} onChange={e=>setForm({...form,direccion:e.target.value})}/></label>
          <label>Descripción<textarea rows={3} value={form.descripcion||''} onChange={e=>setForm({...form,descripcion:e.target.value})}/></label>
          {editingId&&onGeneralTerms&&<button type="button" className="gm-secondary" onClick={()=>onGeneralTerms(list.find(f=>f.properties.id===editingId))}>Editar precios generales</button>}
          <div className="gm-two-col"><label>Latitud (opcional)<input type="number" step="any" min="-90" max="90" value={form.latitud??''} onChange={e=>setForm({...form,latitud:e.target.value})}/></label><label>Longitud (opcional)<input type="number" step="any" min="-180" max="180" value={form.longitud??''} onChange={e=>setForm({...form,longitud:e.target.value})}/></label></div>
          <button type="button" className="gm-secondary" onClick={()=>{try{const center=validLocation(form.latitud,form.longitud);map?.flyTo({center,zoom:17,essential:true});setError('')}catch(e){setError(e.message)}}}><Icon name="location" size={15}/> Ir a coordenadas</button>
          <button type="button" className="gm-secondary" onClick={()=>beginDrawing('point')}><Icon name="location" size={15}/> Marcar ubicación en mapa</button>
        </>}
        {type==='lotes'&&<>
          <label>Código de lote<input required value={form.codigo} onChange={e=>setForm({...form,codigo:e.target.value})}/></label>
          <label>Urbanización<select required disabled={!!scopedUrban} value={form.urbanizacion} onChange={e=>setForm({...form,urbanizacion:e.target.value})}>
            <option value="">Seleccionar…</option>
            {urbanizations.map(f=><option key={f.properties.id} value={f.properties.nombre}>{f.properties.nombre}</option>)}
          </select></label>
          <div className="gm-two-col"><label>Manzano<input value={form.manzano||''} onChange={e=>setForm({...form,manzano:e.target.value})}/></label>
            <label>Estado<select value={form.estado} onChange={e=>setForm({...form,estado:e.target.value})} disabled={editingId&&originalState==='vendido'&&!admin}>{Object.entries(statusLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
          {editingId&&originalState==='vendido'&&!admin&&<p className="gm-note">Solo Administración puede revertir una venta. Puedes modificar los demás atributos del lote.</p>}
          {form.estado!==(editingId?originalState:'disponible')&&<p className="gm-status-notice">Cambio solicitado: {statusLabel[editingId?originalState:'disponible']} → {statusLabel[form.estado]}. Se registrará en la bitácora.</p>}
          {form.estado==='reservado' && form.estado===originalState && editingId && form.reservaVenceEn &&<div className="gm-status-notice">Vencimiento actual: {formatDate(form.reservaVenceEn)} <Countdown expiresAt={form.reservaVenceEn}/></div>}
          {form.estado!==(editingId?originalState:'disponible') && ['reservado','vendido'].includes(form.estado)&&<OperationFields tipo={form.estado} value={operation} onChange={setOperation}/>}
          <label>Superficie (m²)<input type="number" min="0" step="0.01" value={form.superficie_m2??''} onChange={e=>setForm({...form,superficie_m2:e.target.value})}/></label>
          <CommercialFields value={form} onChange={setForm} urbanPlan={urbanizations.find(f=>f.properties.nombre===form.urbanizacion)?.properties.condiciones_generales} original={list.find(f=>f.properties.id===editingId)?.properties} locked={!!editingId&&['reservado','vendido'].includes(originalState)}/>
          {form.estado==='reservado'&&<label>Vigencia de la cotización (días)<input type="number" min="1" max="365" value={form.vigencia_cotizacion_dias??''} onChange={e=>setForm({...form,vigencia_cotizacion_dias:e.target.value})}/></label>}
          {form.estado==='vendido'&&<label>Fecha de venta<input type="date" value={form.fecha_venta??''} max={new Date().toISOString().slice(0,10)} onChange={e=>setForm({...form,fecha_venta:e.target.value})}/></label>}
          <label>Observaciones<textarea rows={2} value={form.observaciones||''} onChange={e=>setForm({...form,observaciones:e.target.value})}/></label>
        </>}
        {type==='puntos'&&<>
          <label>Nombre<input required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label>
          <label>Categoría<select value={form.tipo} onChange={e=>setForm({...form,tipo:e.target.value})}>
            <option value="colegio">Colegio</option><option value="salud">Centro de salud</option>
            <option value="transporte">Transporte</option><option value="comercio">Comercio</option><option value="otro">Otro</option>
          </select></label>
          <label>Descripción<textarea rows={2} value={form.descripcion||''} onChange={e=>setForm({...form,descripcion:e.target.value})}/></label>
        </>}
        <div className="gm-geometry-section">
          <strong>{newUrbanization?'Plano completo de la urbanización (GeoJSON)':'Ubicación geográfica'}</strong>
          {newUrbanization&&form.planoResumen&&<p className="gm-success">{form.planoResumen.lotes} lotes · {form.planoResumen.areas} áreas · {form.planoResumen.perimetro?'Perímetro incluido':'Perímetro pendiente de dibujo'}</p>}
          <p className="gm-muted">{form.geometry?`${form.geometry.type} cargado · ${form.geometry.type==='Point'?'1 ubicación':`${form.geometry.coordinates?.[0]?.length-1||0} vértices`}`:'Todavía no se ha definido geometría.'}</p>
          <div className="gm-inline-actions">
            <button type="button" className="gm-secondary" onClick={()=>beginDrawing(type==='puntos'?'point':'polygon')}><Icon name="location" size={15}/> {type==='urbanizaciones'?'Dibujar perímetro':'Dibujar en mapa'}</button>
            <label className="gm-file-label"><Icon name="upload" size={15}/> Importar GeoJSON<input type="file" accept=".geojson,.json,application/geo+json" onChange={importGeo}/></label>
          </div>
          <p className="gm-note">{newUrbanization?'Importa el plano completo en WGS 84 / EPSG:4326, con tipo, manzano, número y superficie_m2. Si no incluye perímetro, puedes dibujarlo. La ubicación por coordenadas es opcional.':'El mapa permanece activo durante el dibujo. El archivo importado debe contener la geometría del registro.'}</p>
        </div>
        <button className="gm-primary" type="submit" disabled={busy||(newUrbanization&&!form.geometry)}><Icon name="save" size={16}/>{busy?'Guardando…':'Guardar cambios'}</button>
      </form>
      {type==='lotes'&&lotOperations.length>0&&<section className="gm-mini-history gm-operation-history"><h3>Personas y operaciones registradas</h3>
        <p className="gm-note">Información interna, visible solo para administradores y editores.</p>
        {lotOperations.map(op=>{
          const nombre=`${op.persona.nombre} ${op.persona.apellido}`
          const link=user.telefono?whatsappUrl(op.persona.numero,sellerMessage(`Estimado/a ${op.persona.nombre}, le saludamos de MAX Inversiones en relación con el lote ${op.codigo}.`,user)):null
          return <article className="gm-operation-card" key={op.id}><strong>{op.tipo==='reservado'?'Reserva':'Venta'} · {nombre}</strong>
            <small>CI: {op.persona.ci} · Celular: {op.persona.numero} · Referencia: {op.persona.numeroRef}</small>
            <small>Estado: {op.estado} · Registrada: {formatDate(op.creado)}</small>
            {op.tipo==='reservado'&&<small>Vencimiento: {formatDate(op.reservaVenceEn)}</small>}
            {op.tipo==='vendido'&&<small>Modalidad: {op.modalidad}{op.detalleModalidad?` — ${op.detalleModalidad}`:''}</small>}
            {!user.telefono&&<small>Registra tu número en Mi cuenta → Mi contacto para enviar mensajes.</small>}{link&&<a href={link} onClick={e=>confirmSellerWhatsApp(e,user)} target="_blank" rel="noopener noreferrer">Preparar mensaje por WhatsApp</a>}
          </article>
        })}
      </section>}
      {type==='lotes'&&history.length>0&&<section className="gm-mini-history"><h3>Movimientos relacionados</h3>{history.slice(0,8).map(a=><p key={a.id}>{a.accion} · @{a.usuario} · {new Date(a.fecha).toLocaleDateString('es-BO')}</p>)}</section>}
    </>}
    {error&&<p className="gm-error" role="alert">{error}</p>}
    {notice&&<p className="gm-success" role="status">{notice}</p>}
  </div>
}
