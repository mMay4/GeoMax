import {useEffect,useState} from 'react'
import {api} from '../../services/api'

const emptyPerson=()=>({nombre:'',apellido:'',ci:'',numero:'',numeroRef:''})
const dateLocal=value=>{
  if(!value)return ''
  const d=new Date(value)
  if(Number.isNaN(d.getTime()))return ''
  const local=new Date(d.getTime()-d.getTimezoneOffset()*60000)
  return local.toISOString().slice(0,16)
}

/** Edición de datos personales sin volver a reservar ni vender un lote. */
export default function LotHolderEditor({lotId,initialProperties,onClose,onSaved}){
  const [lot,setLot]=useState(null)
  const [person,setPerson]=useState(emptyPerson)
  const [modalidad,setModalidad]=useState('')
  const [detalleModalidad,setDetalleModalidad]=useState('')
  const [reservaVenceEn,setReservaVenceEn]=useState('')
  const [hasOperation,setHasOperation]=useState(false)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')

  useEffect(()=>{
    let alive=true
    setLoading(true)
    setError('')
    Promise.all([api('/lots'),api(`/lot-operations?lotId=${encodeURIComponent(lotId)}`)])
      .then(([lots,history])=>{
        if(!alive)return
        const current=(lots.features||[]).find(f=>String(f.properties?.id)===String(lotId))
        if(!current)throw new Error('No se encontró el lote.')
        if(!['vendido','reservado'].includes(current.properties.estado))
          throw new Error('Solo se puede registrar titular en lotes reservados o vendidos.')
        setLot(current)
        const operation=(history.operations||[]).find(op=>
          op.id===current.properties.ultimaOperacionId && op.tipo===current.properties.estado)
        setHasOperation(Boolean(operation))
        setPerson({...emptyPerson(),...(operation?.persona||{})})
        setModalidad(operation?.modalidad||'')
        setDetalleModalidad(operation?.detalleModalidad||'')
        setReservaVenceEn(dateLocal(current.properties.reservaVenceEn))
      })
      .catch(err=>{if(alive)setError(err.message)})
      .finally(()=>{if(alive)setLoading(false)})
    return()=>{alive=false}
  },[lotId])

  useEffect(()=>{
    const onKey=event=>{if(event.key==='Escape'&&!saving)onClose()}
    window.addEventListener('keydown',onKey)
    return()=>window.removeEventListener('keydown',onKey)
  },[onClose,saving])

  const update=(field,value)=>setPerson(prev=>({...prev,[field]:value}))
  const estado=lot?.properties.estado||initialProperties?.estado
  const needsReservationDate=estado==='reservado'&&!hasOperation&&!lot?.properties.reservaVenceEn
  const save=async event=>{
    event.preventDefault()
    if(saving||!lot)return
    setSaving(true)
    setError('')
    try{
      const body={persona:person}
      if(estado==='vendido'){
        body.modalidad=modalidad
        if(modalidad==='otro')body.detalleModalidad=detalleModalidad
      }
      if(needsReservationDate){
        const date=new Date(reservaVenceEn)
        if(!reservaVenceEn||Number.isNaN(date.getTime()))throw new Error('Indica el vencimiento de la reserva.')
        body.reservaVenceEn=date.toISOString()
      }
      const result=await api(`/lots/${encodeURIComponent(lotId)}/holder`,{method:'PATCH',body})
      onSaved(result.feature)
    }catch(err){setError(err.message)}finally{setSaving(false)}
  }

  return <div className="gm-price-editor-backdrop" role="presentation" onMouseDown={event=>{
    if(event.target===event.currentTarget&&!saving)onClose()
  }}>
    <section className="gm-price-editor gm-holder-editor" role="dialog" aria-modal="true"
      aria-label={`Registrar o editar titular del lote ${initialProperties?.codigo||lotId}`}>
      <header className="gm-price-editor__header">
        <div>
          <small>MAX INVERSIONES · GEOMAX</small>
          <h2>Registrar o editar titular</h2>
          <p>Lote {lot?.properties.codigo||initialProperties?.codigo||lotId} · {lot?.properties.urbanizacion||initialProperties?.urbanizacion||''}</p>
        </div>
        <button className="gm-price-editor__close" type="button" onClick={onClose} disabled={saving} aria-label="Cerrar formulario">×</button>
      </header>
      {loading?<p className="gm-price-editor__loading" role="status">Cargando titular…</p>:
        <form className="gm-price-editor__form" onSubmit={save}>
          {lot&&<>
            <p className="gm-price-editor__summary">
              <strong>Estado actual: {estado==='vendido'?'Vendido':'Reservado'}</strong> · Lote {lot.properties.codigo} · Manzano {lot.properties.manzano||'—'}
            </p>
            <div className="gm-price-editor__grid">
              <label>Nombre *
                <input type="text" required minLength={2} maxLength={70} autoComplete="off"
                  value={person.nombre} onChange={e=>update('nombre',e.target.value)}/>
              </label>
              <label>Apellido *
                <input type="text" required minLength={2} maxLength={80} autoComplete="off"
                  value={person.apellido} onChange={e=>update('apellido',e.target.value)}/>
              </label>
              <label>CI
                <input type="text" maxLength={30} autoComplete="off"
                  value={person.ci} onChange={e=>update('ci',e.target.value)}/>
              </label>
              <label>Celular
                <input type="tel" inputMode="tel" maxLength={22} autoComplete="off"
                  value={person.numero} onChange={e=>update('numero',e.target.value)}/>
              </label>
              <label>Número de referencia
                <input type="tel" inputMode="tel" maxLength={22} autoComplete="off"
                  value={person.numeroRef} onChange={e=>update('numeroRef',e.target.value)}/>
              </label>
              {estado==='vendido'&&<label>Modalidad de compra
                <select value={modalidad} onChange={e=>setModalidad(e.target.value)}>
                  <option value="">Sin registrar</option>
                  <option value="contado">Al contado</option>
                  <option value="credito">Crédito / financiamiento</option>
                  <option value="cuotas">Pago en cuotas</option>
                  <option value="otro">Otra modalidad</option>
                </select>
              </label>}
              {estado==='vendido'&&modalidad==='otro'&&<label>Especificar modalidad *
                <input type="text" required minLength={3} maxLength={100} value={detalleModalidad}
                  onChange={e=>setDetalleModalidad(e.target.value)}/>
              </label>}
              {needsReservationDate&&<label>Fecha y hora límite de reserva *
                <input type="datetime-local" required value={reservaVenceEn}
                  onChange={e=>setReservaVenceEn(e.target.value)}/>
              </label>}
            </div>
            {estado==='reservado'&&!needsReservationDate&&lot.properties.reservaVenceEn&&
              <p className="gm-holder-editor__expiry">Reserva hasta: {new Date(lot.properties.reservaVenceEn).toLocaleString('es-BO')}</p>}
          </>}
          {error&&<p className="gm-price-editor__error" role="alert">{error}</p>}
          <div className="gm-price-editor__actions">
            <button type="button" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" disabled={!lot||saving}>{saving?'Guardando…':'Guardar titular'}</button>
          </div>
        </form>
      }
    </section>
  </div>
}
