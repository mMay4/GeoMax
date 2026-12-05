import {useEffect,useState} from 'react'
import {api} from '../../services/api'
import Icon from '../Common/Icon'
import PhoneField from '../Common/PhoneField'
import {useAuth} from '../../context/AuthContext'
import {useMapContext} from '../../context/MapContext'
const emptyForm=()=>({nombre:'',usuario:'',email:'',telefono:'',contrasena:'',rol:'lector'})
export default function UsersPanel(){
  const {user,refreshUser,presence}=useAuth()
  const {lotesRevision}=useMapContext()
  const onlineIds=presence&&Array.isArray(presence.userIds)?new Set(presence.userIds):null
  const [users,setUsers]=useState([])
  const [form,setForm]=useState(emptyForm)
  const [creating,setCreating]=useState(false)
  const [editId,setEditId]=useState(null)
  const [edits,setEdits]=useState({nombre:'',email:'',telefono:'',rol:'lector',activo:true,contrasena:''})
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const load=()=>api('/users').then(d=>setUsers(d.users)).catch(e=>setError(e.message))
  useEffect(()=>{load()},[lotesRevision])
  const openCreate=()=>{if(busy)return;setForm(emptyForm());setEditId(null);setError('');setNotice('');setCreating(true)}
  const cancelCreate=()=>{if(busy)return;setCreating(false);setForm(emptyForm());setError('');setNotice('')}
  const submit=async e=>{
    e.preventDefault();if(busy||!creating)return;setBusy(true);setError('');setNotice('')
    try{await api('/users',{method:'POST',body:form});await load();setForm(emptyForm());setCreating(false);setNotice('Cuenta creada. La nueva persona ya puede iniciar sesión.')}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const edit=u=>{if(busy)return;if(creating&&!window.confirm('¿Descartar el registro de la nueva cuenta?'))return;setCreating(false);setForm(emptyForm());setEditId(u.id);setEdits({nombre:u.nombre,email:u.email||'',telefono:u.telefono||'',rol:u.rol,activo:u.activo,contrasena:''});setError('');setNotice('')}
  const save=async e=>{
    e.preventDefault();setBusy(true);setError('');setNotice('')
    try{await api('/users/'+editId,{method:'PATCH',body:edits});await load();if(editId===user?.id)await refreshUser();setEditId(null);setNotice('Datos y permisos actualizados. Se registró el cambio en la bitácora.')}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const remove=async u=>{
    if(!window.confirm(`¿Eliminar la cuenta de ${u.nombre} (@${u.usuario})? Perderá el acceso al sistema. Sus operaciones y bitácora se conservarán.`))return
    setBusy(true);setError('');setNotice('')
    try{await api('/users/'+u.id,{method:'DELETE'});if(editId===u.id)setEditId(null);await load();setNotice('Cuenta eliminada. Se conservó su historial.')}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  return <div className="gm-stack">
    <p className="gm-muted">Solo los administradores pueden registrar usuarios y cambiar permisos. Las contraseñas se guardan protegidas.</p>
    {!creating?<button type="button" className="gm-primary" style={{width:'100%',justifyContent:'center'}} disabled={busy} onClick={openCreate}><Icon name="add" size={16}/> Crear cuenta</button>:<form className="gm-form gm-form-card" onSubmit={submit} autoComplete="off"><h3>Registrar usuario</h3>
      <label>Nombre completo<input required minLength={3} value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label>
      <label>Nombre de usuario<input required minLength={3} value={form.usuario} onChange={e=>setForm({...form,usuario:e.target.value})}/></label>
      <label>Correo electrónico (Gmail)<input type="email" required maxLength={254} autoComplete="email" placeholder="nombre@gmail.com" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
      <PhoneField value={form.telefono} onChange={telefono=>setForm({...form,telefono})}/>
      <label>Contraseña (mínimo 10 caracteres)<input required minLength={10} type="password" autoComplete="new-password" value={form.contrasena} onChange={e=>setForm({...form,contrasena:e.target.value})}/></label>
      <label>Rol<select value={form.rol} onChange={e=>setForm({...form,rol:e.target.value})}><option value="lector">Consulta</option><option value="editor">Editor</option><option value="admin">Administrador</option></select></label>
      {error&&<p className="gm-error" role="alert">{error}</p>}
      <div className="gm-inline-actions" style={{display:'flex',flexWrap:'wrap',gap:8}}>
        <button className="gm-primary" type="submit" disabled={busy}><Icon name="save" size={16}/> {busy?'Guardando…':'Guardar cuenta'}</button>
        <button className="gm-secondary" type="button" disabled={busy} onClick={cancelCreate}>Cancelar</button>
      </div>
    </form>}
    <h3>Personal registrado ({users.length})</h3>
    <div className="gm-list">{users.map(u=><div className="gm-user-card" key={u.id}>
      <div className="gm-row-wrap" style={{display:'grid',gridTemplateColumns:"minmax(0,1fr) auto",alignItems:'start',gap:10}}><div style={{minWidth:0,overflowWrap:'anywhere'}}><strong>{u.nombre}</strong><small>@{u.usuario} · {u.rol} · {u.activo?'Activo':'Inactivo'}</small><small style={{display:"block",fontWeight:600,color:onlineIds?.has(u.id)&&u.activo?"#2e7956":"#69746d"}}><span aria-hidden="true">● </span>{!onlineIds?"Conexión no disponible":u.activo&&onlineIds.has(u.id)?"En línea":"Desconectado"}</small><small className="gm-user-email">{u.email||'Sin correo de recuperación'}</small><small>{u.telefono||'Falta registrar WhatsApp'}</small></div><div className="gm-user-actions" style={{display:'flex',flexDirection:'column',alignItems:'stretch',justifySelf:'end',gap:6,flexWrap:'nowrap'}}><button type="button" className="gm-secondary" style={{width:'100%',justifyContent:'center',whiteSpace:'nowrap'}} disabled={busy} onClick={()=>edit(u)}><Icon name="edit" size={15}/> Editar</button>{u.id!==user?.id&&<button type="button" className="gm-delete-user" style={{width:'100%',justifyContent:'center',whiteSpace:'nowrap'}} disabled={busy||creating} onClick={()=>remove(u)}><Icon name="delete" size={15}/> Eliminar</button>}</div></div>
      {editId===u.id&&<form className="gm-form" onSubmit={save}>
        <label>Nombre<input required minLength={3} value={edits.nombre} onChange={e=>setEdits({...edits,nombre:e.target.value})}/></label>
        <label>Correo electrónico (Gmail)<input type="email" maxLength={254} autoComplete="email" placeholder="nombre@gmail.com" value={edits.email} onChange={e=>setEdits({...edits,email:e.target.value})}/></label>
        <PhoneField value={edits.telefono} onChange={telefono=>setEdits({...edits,telefono})}/>
        <label>Rol<select value={edits.rol} onChange={e=>setEdits({...edits,rol:e.target.value})}><option value="lector">Consulta</option><option value="editor">Editor</option><option value="admin">Administrador</option></select></label>
        <label>Restablecer contraseña (opcional)<input type="password" minLength={10} value={edits.contrasena} placeholder="Dejar vacío si no cambia" onChange={e=>setEdits({...edits,contrasena:e.target.value})}/></label>
        <label className="gm-checkbox"><input type="checkbox" checked={edits.activo} onChange={e=>setEdits({...edits,activo:e.target.checked})}/> Cuenta activa</label>
        <div className="gm-inline-actions"><button type="submit" className="gm-primary" disabled={busy}>Guardar</button><button type="button" className="gm-secondary" onClick={()=>setEditId(null)}>Cancelar</button></div>
      </form>}
    </div>)}</div>
    {!creating&&error&&<p className="gm-error" role="alert">{error}</p>}
    {notice&&<p className="gm-success" role="status">{notice}</p>}
  </div>
}
