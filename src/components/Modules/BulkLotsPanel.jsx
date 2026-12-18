import {useState} from 'react'
import {api} from '../../services/api'
import {useAuth} from '../../context/AuthContext'
import Icon from '../Common/Icon'
import {encodeBulkCsv,parseBulkCsv} from '../../utils/bulk-csv'
export default function BulkLotsPanel({urbanization='',onApplied}){
 const {user}=useAuth(),admin=user?.rol==='admin'
 const [rows,setRows]=useState([]),[fileName,setFileName]=useState(''),[allowState,setAllowState]=useState(false),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const run=async fn=>{setBusy(true);setError('');setNotice('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}}
 const download=(simple=false)=>run(async()=>{const {columns,rows}=await api(`/bulk-lots/export?urbanizacion=${encodeURIComponent(urbanization)}`);const editable=['nombre','apellido','ci','numero','numeroRef','nuevo_estado'];const cols=simple?columns.filter(k=>k!=='id'&&k!=='superficie_m2'&&k!=='precio_usd_referencia'):columns;const records=simple?rows.map(r=>({...r,...Object.fromEntries(editable.map(k=>[k,'']))})):rows;const blob=new Blob([encodeBulkCsv(cols,records)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`GeoMax_${urbanization||'Todas'}_${simple?'Plantilla_Simple':'Carga_Masiva'}.csv`.replace(/[^\p{L}\p{N}_.-]/gu,'_');document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);setNotice(`${rows.length} lotes exportados.`)})
 const selectFile=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;setRows([]);setResult(null);setFileName('');await run(async()=>{if(!/\.csv$/i.test(f.name)||f.size>1500000)throw Error('Selecciona un CSV UTF-8 de hasta 1,5 MB.');const data=parseBulkCsv(await f.text());if(!data.length)throw Error('El archivo no contiene registros.');setRows(data);setFileName(f.name)})}
 const payload=()=>({urbanizacion:urbanization,rows,allowState})
 const validate=()=>{setResult(null);return run(async()=>setResult(await api('/bulk-lots/preview',{method:'POST',body:payload()})))}
 const apply=()=>{if(!result||result.errors||!result.updates||!window.confirm(`¿Confirmar la actualización de ${result.updates} lotes? Se guardará un respaldo privado.`))return;return run(async()=>{try{const r=await api('/bulk-lots/apply',{method:'POST',body:{...payload(),fingerprint:result.fingerprint}});setResult(null);setRows([]);setFileName('');setNotice(`${r.updates} lotes actualizados. Respaldo creado.`);onApplied?.()}catch(e){setResult(null);throw e}})}
 return <div className="gm-stack">
 <h3>Carga y exportación masiva · {urbanization||'Todas las urbanizaciones'}</h3>
 <p className="gm-note">Descarga los registros comerciales en CSV, compatible con Excel. No incluye polígonos ni áreas protegidas.</p>
 <button type="button" className="gm-primary" disabled={busy} onClick={()=>download(false)}><Icon name="download" size={16}/> Exportar datos / plantilla CSV</button>
 {admin&&<><h3>Importar datos comerciales</h3><button type="button" className="gm-secondary" disabled={busy} onClick={()=>download(true)}><Icon name="download" size={16}/> Descargar plantilla sencilla (sin ID)</button><p className="gm-note">Usa una fila por lote. Identifica cada lote por urbanización, manzano y código (por ejemplo A-14) o número de lote en la columna lote (14). Si elegiste una urbanización, puedes omitir su nombre. El ID es opcional; si lo incluyes, debe coincidir con el lote. Completa nombre, apellido, CI y contactos. Las celdas vacías conservan los datos anteriores; los precios y superficies son informativos. Guarda como CSV UTF-8. No importa PDF directamente.</p>
 <label className="gm-label">Archivo CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={selectFile}/></label>
 {fileName&&<p className="gm-muted">{fileName} · {rows.length} registros</p>}
 <label className="gm-quote-check"><input type="checkbox" disabled={busy} checked={allowState} onChange={e=>{setAllowState(e.target.checked);setResult(null)}}/> Permitir cambios de estado (columna nuevo_estado)</label>
 <p className="gm-note">Por defecto no se modifican estados. Las ventas y reservas existentes no se revierten; los conflictos deben resolverse individualmente.</p>
 <button type="button" className="gm-secondary" disabled={busy||!rows.length} onClick={validate}>Validar archivo</button>
 {result&&<><p className={result.errors?'gm-error':'gm-success'} role="status">{result.updates} por actualizar · {result.errors} errores · {result.preview.length-result.updates-result.errors} sin cambios</p><div className="gm-list" style={{maxHeight:300,overflowY:'auto'}}>{result.preview.map(r=><article className="gm-list-card" key={r.fila}><div className="gm-list-details"><strong>Fila {r.fila} · {r.codigo}</strong><small>{r.detalle}</small><span className={r.resultado==='error'?'gm-error':'gm-muted'}>{r.resultado}</span></div></article>)}</div><button type="button" className="gm-primary" disabled={busy||result.errors>0||!result.updates} onClick={apply}>Confirmar importación</button></>}
 </>}
 {busy&&<p className="gm-muted">Procesando…</p>}{error&&<p className="gm-error" role="alert">{error}</p>}{notice&&<p className="gm-success" role="status">{notice}</p>}
 </div>
}
