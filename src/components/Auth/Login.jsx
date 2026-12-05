import {useState} from 'react'
import '../../styles/login.css'
import TopographicBackground from './TopographicBackground'
import {useAuth} from '../../context/AuthContext'
import {api} from '../../services/api'
import PhoneField from '../Common/PhoneField'

/** Pantalla original naranja y verde: estructura visual preservada. */
export default function Login(){
  const {login,needsSetup,connectionError}=useAuth()
  const [usuario,setUsuario]=useState('')
  const [contrasena,setContrasena]=useState('')
  const [nombre,setNombre]=useState('')
  const [email,setEmail]=useState('')
  const [telefono,setTelefono]=useState('')
  const [mode,setMode]=useState('login')
  const [challenge,setChallenge]=useState('')
  const [code,setCode]=useState('')
  const [notice,setNotice]=useState('')
  const [nextPassword,setNextPassword]=useState('')
  const [nextConfirm,setNextConfirm]=useState('')
  const switchMode=next=>{setMode(next);setError('');setNotice('');setChallenge('');setCode('');setNextPassword('');setNextConfirm('');setContrasena('')}
  const recover=async e=>{
    e.preventDefault();setError('');setNotice('');setBusy(true)
    try{
      if(mode==='request'){
        const result=await api('/auth/password/request',{auth:false,method:'POST',body:{email:email.trim()}})
        setChallenge(result.challenge);setMode('reset');setNotice(result.message)
      }else{
        if(nextPassword!==nextConfirm)throw new Error('Las contraseñas no coinciden.')
        await api('/auth/password/reset',{auth:false,method:'POST',body:{challenge,code,contrasena:nextPassword}})
        switchMode('login');setNotice('Contraseña actualizada. Ya puedes iniciar sesión.')
      }
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const [confirmar,setConfirmar]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const handleSubmit=async e=>{
    e.preventDefault()
    setError('')
    if(needsSetup&&contrasena!==confirmar){setError('Las contraseñas no coinciden.');return}
    setBusy(true)
    try{await login(usuario.trim(),contrasena,nombre.trim(),email.trim(),telefono)}
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <main className="login-page">
    <TopographicBackground/>
    <div className="login-vignette" aria-hidden="true"/>
    <section className="login-card">
      <h1 className="login-title">GEOMAX</h1>
      <div className="login-logo"><img src="/assets/imagenes/logo-max.png" alt="Logo de MAX Inversiones"/></div>
      {needsSetup&&<p className="login-intro">Primera configuración · crea la cuenta administradora</p>}
      {!needsSetup&&mode!=='login'?<form className="login-form" onSubmit={recover}>
        <h2 className="login-recovery-title">{mode==='request'?'Recuperar contraseña':'Ingresa el código'}</h2>
        {mode==='request'?<><p className="login-recovery-text">Escribe el correo registrado en GeoMax.</p><label className="sr-only" htmlFor="recovery-email">Correo electrónico</label><input id="recovery-email" type="email" autoComplete="email" placeholder="Correo electrónico (Gmail)" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></>:<>
          <label className="sr-only" htmlFor="recovery-code">Código de seis dígitos</label><input id="recovery-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Código de 6 dígitos" required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/>
          <label className="sr-only" htmlFor="recovery-password">Nueva contraseña</label><input id="recovery-password" type="password" autoComplete="new-password" minLength={10} maxLength={128} placeholder="Nueva contraseña" required value={nextPassword} onChange={e=>setNextPassword(e.target.value)}/>
          <label className="sr-only" htmlFor="recovery-confirm">Confirmar nueva contraseña</label><input id="recovery-confirm" type="password" autoComplete="new-password" minLength={10} maxLength={128} placeholder="Confirmar contraseña" required value={nextConfirm} onChange={e=>setNextConfirm(e.target.value)}/>
        </>}
        {notice&&<p className="login-recovery-text" role="status">{notice}</p>}
        {error&&<p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="login-button" disabled={busy}>{busy?'PROCESANDO…':mode==='request'?'ENVIAR CÓDIGO':'CAMBIAR CONTRASEÑA'}</button>
        {mode==='reset'&&<button type="button" className="login-text-button" disabled={busy} onClick={()=>switchMode('request')}>Solicitar otro código</button>}
        <button type="button" className="login-text-button" disabled={busy} onClick={()=>switchMode('login')}>Volver al inicio de sesión</button>
      </form>:<form className="login-form" onSubmit={handleSubmit}>
        {needsSetup&&<><label className="sr-only" htmlFor="registro-nombre">Nombre completo</label><input id="registro-nombre" autoComplete="name" placeholder="Nombre completo" value={nombre} onChange={e=>setNombre(e.target.value)} required minLength={3}/></>}
        <label className="sr-only" htmlFor="login-usuario">Usuario</label>
        <input id="login-usuario" type="text" placeholder="Usuario" autoComplete="username" value={usuario} onChange={e=>setUsuario(e.target.value)} required/>
        {needsSetup&&<><label className="sr-only" htmlFor="registro-email">Correo electrónico</label><input id="registro-email" type="email" autoComplete="email" placeholder="Correo electrónico (Gmail)" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254}/></>}
        {needsSetup&&<PhoneField value={telefono} onChange={setTelefono}/>}
        <label className="sr-only" htmlFor="login-contrasena">Contraseña</label>
        <input id="login-contrasena" type="password" placeholder={needsSetup?'Contraseña (mínimo 10 caracteres)':'Contraseña'} autoComplete={needsSetup?'new-password':'current-password'} value={contrasena} onChange={e=>setContrasena(e.target.value)} required minLength={needsSetup?10:1}/>
        {needsSetup&&<><label className="sr-only" htmlFor="registro-confirmar">Confirmar contraseña</label><input id="registro-confirmar" type="password" placeholder="Confirmar contraseña" autoComplete="new-password" value={confirmar} onChange={e=>setConfirmar(e.target.value)} required minLength={10}/></>}
        {notice&&<p className="login-recovery-text" role="status">{notice}</p>}
        {(error||connectionError)&&<p className="login-error" role="alert">{error||connectionError}</p>}
        <button type="submit" className="login-button" disabled={busy}>{busy?'PROCESANDO…':needsSetup?'CREAR ADMINISTRADOR':'INGRESAR'}</button>
        {!needsSetup&&<button type="button" className="login-text-button" disabled={busy} onClick={()=>switchMode('request')}>¿Olvidaste tu contraseña?</button>}
      </form>}
      <p className="login-footer">MAX INVERSIONES · GEOVISOR</p>
    </section>
  </main>
}
