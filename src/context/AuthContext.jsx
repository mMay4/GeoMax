import {createContext,useContext,useEffect,useState} from 'react'
import {api,getToken,setToken} from '../services/api'
const AuthContext=createContext(null)
export function AuthProvider({children}){
  const [user,setUser]=useState(null)
  const [booting,setBooting]=useState(true)
  const [needsSetup,setNeedsSetup]=useState(false)
  const [connectionError,setConnectionError]=useState('')
  const [presence,setPresence]=useState(null)
  // El pulso se mantiene en toda la aplicación, no solo en Mi cuenta.
  const userId=user?.id,role=user?.rol
  useEffect(()=>{
    setPresence(null)
    if(!userId)return
    let active=true,busy=false
    const refresh=async()=>{
      if(busy||!getToken())return
      busy=true
      const token=getToken()
      try{const data=await api('/auth/presence');if(active&&getToken()===token)setPresence(data)}
      catch{if(active&&getToken()===token)setPresence(null)}
      finally{busy=false}
    }
    refresh()
    const timer=setInterval(refresh,15000)
    const onVisible=()=>{if(document.visibilityState==='visible')refresh()}
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',onVisible)
    return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisible)}
  },[userId,role])
  useEffect(()=>{
    let active=true
    ;(async()=>{
      try{
        const setup=await api('/auth/setup',{auth:false})
        if(!active)return
        setNeedsSetup(setup.needsSetup)
        if(getToken()){
          try{const me=await api('/auth/me');if(active)setUser(me.user)}
          catch{setToken(null)}
        }
        setConnectionError('')
      }catch(e){if(active)setConnectionError(e.message)}
      finally{if(active)setBooting(false)}
    })()
    return()=>{active=false}
  },[])
  const login=async(usuario,contrasena,nombre,email,telefono)=>{
    const isFirst=needsSetup
    const data=await api(isFirst?'/auth/setup':'/auth/login',{
      auth:false,method:'POST',body:{usuario,contrasena,...(isFirst?{nombre,email,telefono}:{})}
    })
    setToken(data.token)
    setUser(data.user)
    setNeedsSetup(false)
    setConnectionError('')
  }
  const refreshUser=async()=>{const data=await api('/auth/me');setUser(data.user);return data.user}
  const updatePhone=async telefono=>{const data=await api('/auth/me/phone',{method:'PATCH',body:{telefono}});setUser(data.user);return data.user}
  const logout=async()=>{
    try{await api('/auth/logout',{method:'POST'})}catch(e){console.warn(e.message)}
    setToken(null)
    setUser(null)
  }
  const value={user,presence,booting,needsSetup,connectionError,login,logout,refreshUser,updatePhone}
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth(){const v=useContext(AuthContext);if(!v)throw new Error('AuthProvider requerido');return v}
