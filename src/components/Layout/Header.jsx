import {useEffect,useRef,useState} from 'react'
import Icon from '../Common/Icon'
import ReservationNotifications from '../Reservations/ReservationNotifications'
import {useMapContext} from '../../context/MapContext'
import {useAuth} from '../../context/AuthContext'
import {api,logAction} from '../../services/api'
import {coordinateResult,geocodeSucre,registeredPoiResults,searchPublicPoi,uniquePlaces,visibleMapPoiResults} from '../../services/geojsonService'

export default function Header({onAccountClick}){
  const {user}=useAuth()
  const {map,sidebarOpen,setSidebarOpen}=useMapContext()
  const [query,setQuery]=useState(''),[results,setResults]=useState([])
  const [loading,setLoading]=useState(false),[error,setError]=useState('')
  const [open,setOpen]=useState(false),[active,setActive]=useState(-1)
  const sequence=useRef(0),timer=useRef(null),controller=useRef(null),form=useRef(null)
  const publicPoiKey=import.meta.env.VITE_GEOAPIFY_KEY

  const invalidate=()=>{
    sequence.current++
    clearTimeout(timer.current)
    timer.current=null
    controller.current?.abort()
    controller.current=null
  }
  const close=()=>{
    invalidate();setOpen(false);setLoading(false);setActive(-1)
  }
  useEffect(()=>{
    const outside=e=>{if(form.current&&!form.current.contains(e.target))close()}
    document.addEventListener('pointerdown',outside)
    return ()=>{document.removeEventListener('pointerdown',outside);invalidate()}
  },[])

  const runSearch=async(term,autocomplete)=>{
    invalidate()
    if(!term)return
    const request=sequence.current
    const abort=new AbortController()
    controller.current=abort
    setOpen(true);setLoading(true);setError('');setResults([]);setActive(-1)
    try{
      const coordinate=coordinateResult(term)
      if(coordinate){setResults([coordinate]);return}
      const visible=visibleMapPoiResults(map,term)
      // Actualiza las sugerencias conforme llega cada proveedor; una respuesta lenta no bloquea las demás.
      const slots=[[],[],visible,[]]
      const publish=()=>{
        if(request!==sequence.current)return
        setResults(uniquePlaces(slots.flat()).slice(0,10));setActive(-1)
      }
      publish()
      const tasks=[
        [0,()=>api('/pois').then(data=>registeredPoiResults(data,term))],
        [1,()=>searchPublicPoi(term,publicPoiKey,{autocomplete,signal:abort.signal})],
        [3,()=>geocodeSucre(term,import.meta.env.VITE_MAPBOX_TOKEN,{autocomplete,signal:abort.signal})]
      ]
      const responses=await Promise.allSettled(tasks.map(async([index,load])=>{
        slots[index]=await load();publish()
      }))
      if(request!==sequence.current)return
      const items=uniquePlaces(slots.flat()).slice(0,10)
      if(!items.length){
        const failed=responses.some(r=>r.status==='rejected')
        setError(failed?'No se pudieron obtener resultados. Revisa la conexión o las claves del buscador.':!publicPoiKey?'No se encontraron resultados. La búsqueda de comercios externos requiere configurar Geoapify.':'No se encontraron calles o puntos de interés.')
      }
      if(!autocomplete)logAction('busqueda',term)
    }catch(err){if(request===sequence.current)setError(err.message)}finally{if(request===sequence.current)setLoading(false)}
  }

  const changeQuery=value=>{
    invalidate();setQuery(value);setResults([]);setError('');setActive(-1);setLoading(false)
    const term=value.trim()
    setOpen(term.length>=3)
    if(term.length<3)return
    // Esperar una pausa al escribir reduce peticiones y evita búsquedas por cada tecla.
    setLoading(true)
    timer.current=setTimeout(()=>runSearch(term,true),450)
  }
  const selectResult=item=>{
    close();map?.flyTo({center:item.center,zoom:16,essential:true})
    setQuery(item.place_name);setResults([]);setError('')
    logAction('busqueda',item.place_name)
  }
  const search=e=>{
    e.preventDefault()
    if(open&&active>=0&&results[active]){selectResult(results[active]);return}
    if(query.trim())runSearch(query.trim(),false)
  }
  const keyDown=e=>{
    if(e.key==='Escape'){e.preventDefault();close();return}
    if(!open||!results.length)return
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault()
      setActive(i=>e.key==='ArrowDown'?(i+1)%results.length:(i<=0?results.length-1:i-1))
    }
  }
  useEffect(()=>{
    if(open&&active>=0)document.getElementById(`gm-place-${active}`)?.scrollIntoView({block:'nearest'})
  },[active,open])

  return <header className="header gm-header">
    <div className="gm-header-brand"><button type="button" className="gm-header-menu" onClick={()=>setSidebarOpen(!sidebarOpen)} title={sidebarOpen?'Ocultar menú':'Mostrar menú'} aria-label="Alternar menú"><Icon name="menu" size={21}/></button><strong>GEOMAX</strong><span className="gm-header-subtitle">MAX INVERSIONES</span></div>
    <form ref={form} className="gm-search" role="search" onSubmit={search} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}>
      <div className="gm-search-field"><Icon name="search" size={17}/><input value={query} onChange={e=>changeQuery(e.target.value)} onKeyDown={keyDown} onFocus={()=>{if(results.length||error)setOpen(true)}} autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?'gm-place-suggestions':undefined} aria-activedescendant={open&&active>=0&&results[active]?`gm-place-${active}`:undefined} placeholder="Buscar calles, comercios o lugares…" aria-label="Buscar calles, direcciones o puntos de interés"/><button type="submit">Buscar</button></div>
      {open&&<div className="gm-search-results"><div id="gm-place-suggestions" role="listbox" aria-label="Sugerencias geográficas">{results.map((item,index)=><button key={item.id+'-'+index} id={`gm-place-${index}`} type="button" role="option" aria-selected={active===index} tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>selectResult(item)} style={active===index?{background:'#edf7f0'}:undefined}>{item.place_name}<small style={{display:'block',opacity:0.7}}>{item.source}</small></button>)}</div>{loading&&<p role="status" style={{color:'#30795A'}}>Buscando lugares…</p>}{error&&<p role="status">{error}</p>}{results.some(item=>item.source.startsWith('Geoapify'))&&<p style={{fontSize:11}}>Datos: <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>}</div>}
    </form>
    <button type="button" className="gm-header-account" onClick={onAccountClick} title={`Mi cuenta: ${user.nombre}`}><Icon name="user" size={18}/><span>Mi cuenta</span></button>
    <a data-geomax-offline="true" className="gm-header-account" href="/offline/index.html"
      title="Modo sin conexión" aria-label="Modo sin conexión" style={{textDecoration:'none',flexShrink:0}}>
      <span aria-hidden="true" style={{display:'inline'}}>↓</span><span>Sin conexión</span>
    </a>
    <ReservationNotifications/>
  </header>
}
