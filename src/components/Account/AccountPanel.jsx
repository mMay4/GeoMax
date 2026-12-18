import {useEffect,useState} from 'react'
import {useAuth} from '../../context/AuthContext'
import AuditPanel from '../Modules/AuditPanel'
import UsersPanel from '../Modules/UsersPanel'
// GEOMAX_AVISOS_MANUAL_V1
import UserManualPanel from '../Modules/UserManualPanel'
import Icon from '../Common/Icon'
import PhoneField from '../Common/PhoneField'
import {useWorkspace} from '../../context/WorkspaceContext'

export default function AccountPanel({onClose}){
  const {user,logout,updatePhone,presence}=useAuth()
  const {close}=useWorkspace()
  const [tab,setTab]=useState('bitacora')
  const [editingContact,setEditingContact]=useState(!user.telefono)
  const [telefono,setTelefono]=useState(user.telefono||'')
  const [phoneError,setPhoneError]=useState('')
  const [phoneBusy,setPhoneBusy]=useState(false)
  const [phoneSaved,setPhoneSaved]=useState(false)
  const beginEdit=()=>{
    setTelefono(user.telefono||'')
    setPhoneError('')
    setPhoneSaved(false)
    setEditingContact(true)
  }
  const cancelEdit=()=>{
    setTelefono(user.telefono||'')
    setPhoneError('')
    setEditingContact(false)
  }
  const selectTab=next=>{
    if(phoneBusy)return
    cancelEdit()
    setPhoneSaved(false)
    setTab(next)
  }
  const savePhone=async e=>{
    e.preventDefault()
    if(phoneBusy)return
    setPhoneBusy(true)
    setPhoneError('')
    setPhoneSaved(false)
    try{
      await updatePhone(telefono)
      setEditingContact(false)
      setPhoneSaved(true)
    }catch(err){setPhoneError(err.message)}
    finally{setPhoneBusy(false)}
  }
  useEffect(()=>{
    const onEsc=e=>{if(e.key==='Escape'&&!phoneBusy)onClose()}
    window.addEventListener('keydown',onEsc)
    return()=>window.removeEventListener('keydown',onEsc)
  },[onClose,phoneBusy])
  const exit=async()=>{close();await logout();onClose()}

  return <div className="account-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!phoneBusy)onClose()}}>
    <section className="account-panel" role="dialog" aria-modal="true" aria-label="Mi cuenta y bitácora">
      <div className="account-head">
        <div>
          <small>GEOMAX · MAX INVERSIONES</small>
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            <h2>Mi cuenta</h2>
            <button type="button" className="account-close" style={{display:'grid',placeItems:'center',width:32,height:32,flexShrink:0}} title="Editar mi contacto" aria-label="Editar mi contacto" aria-expanded={editingContact} aria-controls="account-contact-editor" disabled={phoneBusy} onClick={editingContact?cancelEdit:beginEdit}>
              <Icon name="edit" size={17}/>
            </button>
          </div>
        </div>
        <button type="button" onClick={onClose} className="account-close" aria-label="Cerrar panel" disabled={phoneBusy}><Icon name="close" size={21}/></button>
      </div>
      <div className="account-profile">
        <div className="account-avatar">{user.nombre.slice(0,1).toUpperCase()}</div>
        <div>
          <strong>{user.nombre}</strong>
          <span>@{user.usuario} · {user.rol==='lector'?'Consulta':user.rol==='admin'?'Administrador':'Editor'}</span>
          <small className="account-status">Cuenta {user.activo?'activa':'inactiva'}</small>
          <small>{user.telefono||'WhatsApp pendiente de registrar'}</small>
          {phoneSaved&&<small className="gm-success" role="status">Número actualizado.</small>}
        </div>
      </div>
      <div role="status" style={{padding:'10px 24px',borderBottom:'1px solid #dce5dc',color:'#28634c',fontSize:'13px',background:'#f2f7ef'}}>
        <span aria-hidden="true" style={{display:'inline-block',width:9,height:9,borderRadius:'50%',background:presence?'#31845e':'#929292',marginRight:8}}/>
        <strong>{presence?`${presence.count} ${presence.count===1?'usuario conectado':'usuarios conectados'}`:'Conexiones no disponibles'}</strong>
        <small style={{display:'block',marginTop:3,color:'#68756d'}}>Actividad reciente · actualización cada 15 segundos</small>
      </div>
      <nav className="account-tabs gm-manual-tabs" aria-label="Apartados de mi cuenta">
        <button type="button" className={!editingContact&&tab==='bitacora'?'active':''} onClick={()=>selectTab('bitacora')} disabled={phoneBusy}>Mi bitácora</button>
        {user.rol==='admin'&&<button type="button" className={!editingContact&&tab==='usuarios'?'active':''} onClick={()=>selectTab('usuarios')} disabled={phoneBusy}>Usuarios</button>}
        {user.rol==='admin'&&<button type="button" className={!editingContact&&tab==='manual'?'active':''} onClick={()=>selectTab('manual')} disabled={phoneBusy}>Manual de usuario</button>}
      </nav>
      <div className="account-scroll gm-account-content">
        {editingContact?<form id="account-contact-editor" className="gm-form gm-form-card" onSubmit={savePhone}>
          <h3>Editar mi número de WhatsApp</h3>
          <p className="gm-note">Registra el número de tu cuenta de WhatsApp. Para contactar clientes, inicia sesión en WhatsApp con ese número.</p>
          <PhoneField value={telefono} onChange={setTelefono}/>
          {phoneError&&<p className="gm-error" role="alert">{phoneError}</p>}
          <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
            <button type="submit" className="gm-primary" disabled={phoneBusy}><Icon name="save" size={16}/>{phoneBusy?'Guardando…':'Guardar número'}</button>
            <button type="button" className="gm-secondary" onClick={cancelEdit} disabled={phoneBusy}>Cancelar</button>
          </div>
        </form>:tab==='manual'&&user.rol==='admin'?<UserManualPanel/>:tab==='usuarios'&&user.rol==='admin'?<UsersPanel/>:<AuditPanel compact/>}
      </div>
      <div className="account-foot">
        <button type="button" className="account-logout" onClick={exit} disabled={phoneBusy}><Icon name="logout" size={16}/> Cerrar sesión</button>
        <button type="button" className="account-secondary" onClick={onClose} disabled={phoneBusy}>Volver al mapa</button>
      </div>
    </section>
  </div>
}
