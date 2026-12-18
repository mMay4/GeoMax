import {createContext,useCallback,useContext,useMemo,useState} from 'react'
import {useMapContext} from './MapContext'
const WorkspaceContext=createContext(null)
export function WorkspaceProvider({children}){
  const {setMeasureMode,setMeasureResult}=useMapContext()
  const [module,setModule]=useState(null)
  const [requestedLotId,setRequestedLotId]=useState(null)
  // GEOMAX_NOTIFICATION_LINKS_V1
  const [requestedQuoteId,setRequestedQuoteId]=useState(null)
  const [requestedMapLot,setRequestedMapLot]=useState(null)
  const [drawing,setDrawing]=useState(null)
  const [drawPoints,setDrawPoints]=useState([])
  const [captured,setCaptured]=useState(null)
  const open=useCallback(name=>{setModule(name);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null);setDrawPoints([])},[])
  // Abre el formulario de edición del lote seleccionado en el mapa.
  const openLotEditor=useCallback(lotId=>{setModule('lotes');setRequestedLotId(String(lotId));setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null);setDrawPoints([])},[])
  // Abre una cotización con el lote seleccionado, sin abrir el editor comercial.
  const openLotQuote=useCallback(lotId=>{setModule('cotizaciones');setRequestedLotId(String(lotId));setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null);setDrawPoints([])},[])
  const clearRequestedLotId=useCallback(()=>setRequestedLotId(null),[])
  const openQuoteDetail=useCallback(id=>{setModule('cotizaciones');setRequestedLotId(null);setRequestedMapLot(null);setRequestedQuoteId(String(id));setDrawing(null);setDrawPoints([])},[])
  const clearRequestedQuoteId=useCallback(()=>setRequestedQuoteId(null),[])
  const openLotDetail=useCallback(feature=>{setModule(null);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(feature);setDrawing(null);setDrawPoints([]);setMeasureMode(null);setMeasureResult(null)},[setMeasureMode,setMeasureResult])
  const clearRequestedMapLot=useCallback(()=>setRequestedMapLot(null),[])
  const close=useCallback(()=>{setModule(null);setRequestedLotId(null);setRequestedQuoteId(null);setRequestedMapLot(null);setDrawing(null);setDrawPoints([])},[])
  const beginDrawing=useCallback(kind=>{setMeasureMode(null);setMeasureResult(null);setCaptured(null);setDrawPoints([]);setDrawing(kind)},[setMeasureMode,setMeasureResult])
  const addPoint=useCallback(point=>setDrawPoints(v=>[...v,point]),[])
  const finishDrawing=useCallback(()=>{
    if(drawing==='polygon'){
      if(drawPoints.length<3)return false
      setCaptured({type:'Polygon',coordinates:[[...drawPoints,drawPoints[0]]]})
    } else if(drawing==='point'){
      if(!drawPoints.length)return false
      setCaptured({type:'Point',coordinates:drawPoints[0]})
    } else return false
    setDrawing(null)
    setDrawPoints([])
    return true
  },[drawing,drawPoints])
  const cancelDrawing=useCallback(()=>{setDrawing(null);setDrawPoints([])},[])
  const value=useMemo(()=>({module,setModule,open,openLotEditor,openLotQuote,requestedLotId,clearRequestedLotId,requestedQuoteId,clearRequestedQuoteId,openQuoteDetail,requestedMapLot,clearRequestedMapLot,openLotDetail,close,drawing,drawPoints,captured,setCaptured,beginDrawing,addPoint,finishDrawing,cancelDrawing}),
    [module,open,openLotEditor,openLotQuote,requestedLotId,clearRequestedLotId,requestedQuoteId,clearRequestedQuoteId,openQuoteDetail,requestedMapLot,clearRequestedMapLot,openLotDetail,close,drawing,drawPoints,captured,setCaptured,beginDrawing,addPoint,finishDrawing,cancelDrawing])
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}
export function useWorkspace(){const v=useContext(WorkspaceContext);if(!v)throw new Error('WorkspaceProvider requerido');return v}
