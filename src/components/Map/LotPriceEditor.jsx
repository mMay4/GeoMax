import {useEffect,useState} from 'react'
import {api} from '../../services/api'
import CommercialFields from '../Modules/CommercialFields'
import {priceMode} from '../../utils/commercial'

const normalize=properties=>({...properties,modo_precio:priceMode(properties),tipo_cambio:properties.tipo_cambio||'7',servicios:Array.isArray(properties.servicios)?properties.servicios:[]})

export default function LotPriceEditor({lotId,initialProperties,onClose,onSaved}){
  const [feature,setFeature]=useState(null),[urbanPlan,setUrbanPlan]=useState(null)
  const [form,setForm]=useState(()=>normalize(initialProperties||{}))
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')

  useEffect(()=>{
    let alive=true
    setLoading(true);setError('');setFeature(null)
    Promise.all([api('/lots'),api('/urbanizaciones')]).then(([{features},urbanizations])=>{
      if(!alive)return
      const current=(features||[]).find(f=>String(f.properties.id)===String(lotId))
      if(!current)throw Error(`El lote ${initialProperties?.codigo||lotId} no se encontró en el servidor.`)
      setFeature(current)
      setUrbanPlan(urbanizations.features.find(f=>f.properties.nombre===current.properties.urbanizacion)?.properties.condiciones_generales||null)
      setForm(normalize(current.properties))
    }).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)})
    return()=>{alive=false}
  },[lotId,initialProperties?.codigo])

  useEffect(()=>{
    const handleKey=e=>{if(e.key==='Escape'&&!saving)onClose()}
    window.addEventListener('keydown',handleKey)
    return()=>window.removeEventListener('keydown',handleKey)
  },[onClose,saving])

  const status=feature?.properties?.estado||initialProperties?.estado||'disponible'
  const update=(key,value)=>setForm(previous=>({...previous,[key]:value}))
  const save=async event=>{
    event.preventDefault()
    if(!feature||saving)return
    setError('')
    // Los datos históricos de un lote vendido pueden completarse por etapas.
    // Solo se calcula la mensualidad cuando están presentes los cuatro importes.
    setSaving(true)
    try{
      const b={
        properties:{...feature.properties,...form,
          // Los plazos de cotización son exclusivos de lotes reservados.
          vigencia_cotizacion_dias:status==='reservado'?form.vigencia_cotizacion_dias:null,
          // Se permite completar la fecha histórica de una venta ya registrada.
          fecha_venta:status==='vendido'?form.fecha_venta:null},
        geometry:feature.geometry
      }
      const result=await api(`/lots/${encodeURIComponent(lotId)}`,{method:'PATCH',body:b})
      onSaved(result.feature)
    }catch(e){setError(e.message)}finally{setSaving(false)}
  }

  return <div className="gm-price-editor-backdrop" role="presentation" onMouseDown={e=>{
    if(e.target===e.currentTarget&&!saving)onClose()
  }}>
    <section className="gm-price-editor" role="dialog" aria-modal="true" aria-label={`Editar plan de pago del lote ${initialProperties?.codigo||lotId}`}>
      <header className="gm-price-editor__header">
        <div><small>MAX INVERSIONES · GEOMAX</small><h2>Editar precios del lote {initialProperties?.codigo||lotId}</h2>
          <p>{initialProperties?.urbanizacion||'Urbanización'}</p></div>
        <button type="button" className="gm-price-editor__close" onClick={onClose} disabled={saving} aria-label="Cerrar formulario">×</button>
      </header>
      {loading?<p className="gm-price-editor__loading" role="status">Cargando datos del lote…</p>:<form className="gm-price-editor__form" onSubmit={save}>
        {!feature?<p className="gm-price-editor__error" role="alert">{error||'No se pudo cargar el lote.'}</p>:<>
          <p className="gm-price-editor__summary"><strong>{feature.properties.codigo}</strong> · Manzano {feature.properties.manzano||'—'} · {feature.properties.superficie_m2??'—'} m² · Estado: {feature.properties.estado||'—'}</p>
          <CommercialFields value={form} onChange={setForm} urbanPlan={urbanPlan} original={feature.properties} locked={['vendido','reservado'].includes(status)}/>
          <div className="gm-price-editor__grid">
            {status==='reservado'&&<label>Vigencia de cotización (días)<input type="number" min="1" max="365" value={form.vigencia_cotizacion_dias??''} onChange={e=>update('vigencia_cotizacion_dias',e.target.value)}/></label>}
            {status==='vendido'&&<label>Fecha de venta<input type="date" value={form.fecha_venta??''} max={new Date().toISOString().slice(0,10)} onChange={e=>update('fecha_venta',e.target.value)}/></label>}
          </div>
        </>}
        {error&&feature&&<p className="gm-price-editor__error" role="alert">{error}</p>}
        <div className="gm-price-editor__actions"><button type="button" onClick={onClose} disabled={saving}>Cancelar</button><button type="submit" disabled={!feature||saving}>{saving?'Guardando…':'Guardar precios y condiciones'}</button></div>
      </form>}
    </section>
  </div>
}
