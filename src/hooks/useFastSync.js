import {useEffect,useRef,useState} from 'react'
import {fetchRevision,syncDelay} from '../services/sync-client.js'
import {getToken} from '../services/api.js'

// El intervalo verifica un token, no descarga registros completos. La campana
// mantiene su sondeo original como respaldo y se refresca al detectar un cambio.
export default function useFastSync(userId,role,onChange,notificationPoll){
  const available=useRef(false)
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    available.current=false;setReady(false)
    if(!userId)return
    let stopped=false,busy=false,timer=null,queued=false,failures=0,previous=null
    function schedule(delay){
      clearTimeout(timer)
      if(!stopped&&navigator.onLine)timer=setTimeout(run,delay)
    }
    function unavailable(){
      available.current=false
      if(!stopped)setReady(false)
    }
    async function run(){
      clearTimeout(timer)
      if(stopped||!getToken()||!navigator.onLine)return
      if(busy){queued=true;return}
      busy=true
      const authToken=getToken()
      try{
        const data=await fetchRevision()
        if(stopped||getToken()!==authToken||!navigator.onLine)return
        const recovering=failures>0||!available.current
        failures=0;available.current=true;setReady(true)
        // Incluso tras una interrupción de red se comprueba el último estado.
        if(data.token!==previous||recovering){
          const hadPrevious=previous!==null
          previous=data.token
          onChange()
          if(hadPrevious)notificationPoll.current?.()
        }
      }catch{
        if(!stopped){failures++;unavailable()}
      }finally{
        busy=false
        if(!stopped&&getToken()&&navigator.onLine){
          const delay=queued?0:syncDelay(document.visibilityState==='visible',failures)
          queued=false;schedule(delay)
        }
      }
    }
    const wake=()=>{clearTimeout(timer);if(busy){queued=true;return}run()}
    const visibility=()=>{
      if(document.visibilityState==='visible')wake()
      else if(!busy)schedule(syncDelay(false,failures))
    }
    const offline=()=>{clearTimeout(timer);unavailable()}
    window.addEventListener('focus',wake)
    window.addEventListener('online',wake)
    window.addEventListener('offline',offline)
    document.addEventListener('visibilitychange',visibility)
    run()
    return()=>{
      stopped=true;clearTimeout(timer);available.current=false
      window.removeEventListener('focus',wake);window.removeEventListener('online',wake)
      window.removeEventListener('offline',offline);document.removeEventListener('visibilitychange',visibility)
    }
  },[userId,role,onChange,notificationPoll])
  return {available,ready}
}
