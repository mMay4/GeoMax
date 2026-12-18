import {loadVault,storeVault,clearVault,deriveKey,encryptVault,decryptVault} from './storage.js'
import {snapshotValid,snapshotFresh,canQuote,draftStatus,quoteDefaults,draftTerms,money,dateLabel,QUOTE_TERMS_VERSION,matchesQuoteTerms} from './model.js'
import {LotMap} from './map.js'
const $=id=>document.getElementById(id), token=()=>sessionStorage.getItem('geomax_access_token')
const make=(tag,content,cls)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=content;if(cls)n.className=cls;return n}
const put=(node,...children)=>node.replaceChildren(...children)
const action=(txt,cls,fn)=>{const b=make('button',txt,cls);b.type='button';b.onclick=fn;return b}
const formData=form=>Object.fromEntries(new FormData(form).entries())
let encrypted=null,key=null,salt=null,data=null,selected='',editing=null,sending=null,busy=false,installPrompt=null,swOK=false,liveChecked=false,lockTimer=null
const map=new LotMap($('map'),chooseLot)
const quoteForm=$('quote-form'),sendDialog=$('send-dialog')
function notice(text='',bad=false){$('notice').hidden=!text;$('notice').textContent=text;$('notice').className='notice'+(bad?' error':'')}
function connection(){const on=navigator.onLine;$('connection').className='status'+(on?'':' offline');$('connection').textContent=on?'Red disponible':'Sin conexión';$('refresh').disabled=busy||!on;return on}
function setBusy(value){busy=value;$('access-submit').disabled=value||(!encrypted&&!swOK);$('refresh').disabled=value||!navigator.onLine;$('lock').disabled=value;$('erase').disabled=value;$('reset').disabled=value;if(value){for(const b of $('draft-list').querySelectorAll('button'))b.disabled=true}else if(data)renderDrafts();quoteForm.querySelector('button[type=submit]').disabled=value;$('send-form').querySelector('button[type=submit]').disabled=value}
async function api(path,body){
 if(!token())throw Error('Inicia sesión en GeoMax y vuelve a abrir Sin conexión desde el menú.')
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000)
 let response
 try{response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token(),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:controller.signal})}finally{clearTimeout(timer)}
 const result=await response.json().catch(()=>({}))
 if(!response.ok){const e=Error(response.status===401?'La sesión venció. Inicia sesión nuevamente en GeoMax.':result.error||'No se pudo consultar el servidor ('+response.status+').');e.status=response.status;throw e}
 return result
}
async function download(){
 const snapshot=await api('/offline/snapshot')
 if(!snapshotValid(snapshot))throw Error('El servidor no tiene la actualización offline compatible. Verifica Render.')
 return snapshot
}
async function save(next){
 const value=await encryptVault(next,key,salt)
 await storeVault(value,encrypted?.revision??null)
 encrypted=value;data=next
}
function accessMode(){
 $('workspace').hidden=true;$('access').hidden=false;$('local-actions').hidden=true
 $('access-title').textContent=encrypted?'Desbloquear copia local':'Preparar este dispositivo'
 $('access-text').textContent=encrypted?'Introduce la contraseña local que definiste al descargar GeoMax. Puedes desbloquear sin internet.':'Primero inicia sesión con internet en GeoMax. Crea una contraseña independiente y descarga el plano de todas las urbanizaciones. La copia caduca a las 72 horas.'
 $('confirm-wrap').hidden=!!encrypted;$('confirm').required=!encrypted;$('consent-wrap').hidden=!!encrypted;$('consent').required=!encrypted
 $('access-submit').textContent=encrypted?'Desbloquear':'Descargar datos';$('reset').hidden=!encrypted
 $('pass').value='';$('confirm').value='';$('consent').checked=false;setBusy(false)
}
function lock(){
 if(busy)return
 key=null;salt=null;data=null;selected='';editing=null;sending=null;liveChecked=false
 if(sendDialog.open)sendDialog.close()
 $('send-form').reset();quoteForm.reset();quoteForm.hidden=true;put($('draft-list'));put($('detail'));put($('list'));put($('urban'));$('search').value=''
 // Eliminar del DOM y de memoria visual toda referencia a la copia.
 map.setData(null,[],[],true);map.setPosition(null);accessMode();notice('Copia bloqueada. Usa tu contraseña local para abrirla de nuevo.')
}
function touch(){clearTimeout(lockTimer);if(data)lockTimer=setTimeout(()=>{if(data&&!busy)lock();else if(data)touch()},15*60*1000)}
for(const name of ['pointerdown','keydown','touchstart'])window.addEventListener(name,touch,{passive:true})
async function erase(){
 if(busy||!confirm('¿Eliminar esta copia y todos los borradores pendientes de este dispositivo? No elimina registros de GeoMax.'))return
 try{await clearVault();encrypted=null;lock();notice('Copia local eliminada.')}catch(e){notice(e.message,true)}
}
$('erase').onclick=erase;$('reset').onclick=erase;$('lock').onclick=lock
$('access-form').onsubmit=async e=>{
 e.preventDefault();if(busy)return;setBusy(true);notice()
 try{
  const pass=$('pass').value
  if(pass.length<8)throw Error('Usa al menos 8 caracteres.')
  if(encrypted){salt=encrypted.salt;key=await deriveKey(pass,salt);let opened;try{opened=await decryptVault(encrypted,key)}catch{throw Error('Contraseña local incorrecta o copia dañada.')}if(!snapshotValid(opened.snapshot)||!Array.isArray(opened.drafts))throw Error('La copia no es compatible. Elimínala y vuelve a descargar.');data=opened}
  else{
   if(!swOK)throw Error('La aplicación todavía no está preparada para abrirse sin internet.')
   if(pass!==$('confirm').value)throw Error('Las contraseñas no coinciden.')
   if(!navigator.onLine)throw Error('La primera descarga necesita internet.')
   const snapshot=await download();salt=crypto.getRandomValues(new Uint8Array(16));key=await deriveKey(pass,salt);await save({snapshot,drafts:[]});liveChecked=true
   try{await navigator.storage?.persist?.()}catch{}
  }
  $('pass').value='';$('confirm').value='';showWorkspace();notice('Copia abierta en este dispositivo.')
 }catch(e){key=null;salt=null;data=null;notice(e.message,true)}finally{setBusy(false);connection()}
 if(data&&navigator.onLine&&token())await refresh(false)
}
function showWorkspace(){
 $('workspace').hidden=false;$('access').hidden=true;$('local-actions').hidden=false
 showSnapshot(true);renderDrafts();touch()
}
function showSnapshot(reset=false){
 const s=data.snapshot,fresh=snapshotFresh(s)
 $('copy-state').textContent=fresh?'Copia disponible':'Copia vencida'
 $('dates').textContent='Última descarga: '+dateLabel(s.downloadedAt)+' · Vence: '+dateLabel(s.expiresAt)
 $('sync-state').textContent=liveChecked?'Comprobación con el servidor realizada.':'Sin comprobar cambios posteriores a la descarga.'
 $('stale-banner').hidden=fresh;$('catalog').hidden=!fresh
 if(!fresh){map.setData(null,[],[],true);selected='';quoteForm.hidden=true;put($('list'));put($('detail'));return}
 const prior=$('urban').value
 put($('urban'),...s.urbanizaciones.map(u=>{const o=make('option',u.nombre);o.value=u.nombre;return o}))
 if(s.urbanizaciones.some(u=>u.nombre===prior))$('urban').value=prior
 renderLots(reset)
 if(selected&&!s.lotes.some(l=>l.id===selected))selected=''
 if(selected)showDetail(false)
}
function visibleLots(){
 const s=data.snapshot,urb=$('urban').value,st=$('state').value,q=$('search').value.toLocaleLowerCase('es').trim()
 return s.lotes.filter(l=>l.urbanizacion===urb&&(!st||l.estado===st)&&(!q||[l.codigo,l.manzano].some(v=>v.toLocaleLowerCase('es').includes(q))))
}
function renderLots(reset=false){
 if(!data||!snapshotFresh(data.snapshot))return
 const s=data.snapshot,urb=$('urban').value,lots=visibleLots(),u=s.urbanizaciones.find(o=>o.nombre===urb)
 map.setData(u,lots,s.areas.filter(a=>a.urbanizacion===urb),reset);map.select(selected)
 $('map-note').textContent=lots.length+' lotes visibles · plano propio de GeoMax · sin calles ni satélite'
 put($('list'),...lots.map(l=>{const b=action(l.codigo||'Sin código',selected===l.id?'selected':'',()=>chooseLot(l.id));b.append(make('small',(l.kind||l.estado)+' · '+(l.superficie_m2||'—')+' m²'));return b}))
 if(!lots.length)put($('list'),make('p','No hay lotes que coincidan.','muted'))
}
$('urban').onchange=()=>{selected='';editing=null;quoteForm.hidden=true;put($('detail'),make('p','Selecciona un lote en el plano o el listado.'));renderLots(true)}
$('state').onchange=()=>renderLots(false);$('search').oninput=()=>renderLots(false)
$('zoom-in').onclick=()=>map.changeZoom(1.25);$('zoom-out').onclick=()=>map.changeZoom(.8);$('fit').onclick=()=>map.fit()
$('locate').onclick=()=>{
 if(!navigator.geolocation){notice('La ubicación GPS no está disponible en este navegador.',true);return}
 navigator.geolocation.getCurrentPosition(p=>{if(!data)return;map.setPosition([p.coords.longitude,p.coords.latitude]);notice('Ubicación GPS obtenida (precisión aproximada: '+Math.round(p.coords.accuracy)+' m). Si estás fuera del plano, el punto no se verá.')},()=>notice('No fue posible obtener tu GPS. Verifica los permisos y la ubicación del dispositivo.',true),{enableHighAccuracy:true,timeout:18000,maximumAge:0})
}
function chooseLot(id){if(!data||busy||!snapshotFresh(data.snapshot))return;selected=id;editing=null;showDetail(true);renderLots(false)}
function showDetail(reset){
 const s=data.snapshot,l=s.lotes.find(l=>l.id===selected);if(!l){quoteForm.hidden=true;return}
 const dl=make('dl')
 const fields=[['Urbanización',l.urbanizacion],['Manzano',l.manzano||'Sin dato'],['Estado',l.kind||l.estado],['Superficie',(l.superficie_m2||'—')+' m²'],['Precio base',money(l.precio_usd)],['Cuota inicial',money(l.cuota_inicial_usd)],['Mensualidad',money(l.cuota_mensual_bs_exacta,'Bs')],['Plazo',l.plazo_meses?l.plazo_meses+' meses':'Sin dato'],['Tipo de cambio',l.tipo_cambio||'Sin dato']]
 for(const [k,v] of fields)dl.append(make('dt',k),make('dd',v))
 put($('detail'),make('h3',l.codigo||'Lote sin código'),dl,make('p','Datos de la última descarga; disponibilidad sujeta a confirmación.','muted'))
 quoteForm.hidden=!canQuote(s,l)
 if(quoteForm.hidden){if(s.owner.role==='lector')$('detail').append(make('p','Tu rol permite consulta, no emitir cotizaciones.','muted'));return}
 if(reset){
  const form={...quoteDefaults(l),descuento_general_pct:'0',vigencia_dias:'7'}
  for(const [name,value] of Object.entries(form))if(quoteForm.elements[name])quoteForm.elements[name].value=value??''
 }
 calculate()
}
function getForm(){
 const values=formData(quoteForm)
 if(values.modalidad_financiamiento==='mensualidad_fija')values.plazo_meses=values.plazo_meses||''
 else values.mensualidad_fija_bs=''
 if(values.descuento_general_pct==='')values.descuento_general_pct='0'
 return values
}
function calculate(){
 const values=getForm(),fixed=values.modalidad_financiamiento==='mensualidad_fija'
 $('months-wrap').hidden=fixed;$('payment-wrap').hidden=!fixed
 try{
  const l=data.snapshot.lotes.find(l=>l.id===selected)
  const terms=draftTerms(l,values)
  const days=Number(values.vigencia_dias);if(!Number.isInteger(days)||days<1||days>365)throw Error('Vigencia: entre 1 y 365 días.')
  put($('calculation'),make('b','Precio final: '+money(terms.precio_usd)),make('p','Cuota mensual: '+money(terms.cuota_mensual_bs_exacta,'Bs')+' · '+terms.plazo_meses+' meses'),make('p','Contado: '+money(terms.precio_contado_usd)))
  return {terms,values}
 }catch(e){put($('calculation'),make('p',e.message,'error'));return null}
}
quoteForm.oninput=calculate
quoteForm.onsubmit=async e=>{
 e.preventDefault();if(busy||!data)return
 const l=data.snapshot.lotes.find(l=>l.id===selected),calc=calculate();if(!canQuote(data.snapshot,l)||!calc){notice('Revisa los datos y la vigencia de la copia.',true);return}
 setBusy(true)
 try{
  const prev=editing?data.drafts.find(d=>d.id===editing):null
  if(prev?.attempted)throw Error('Verifica primero si el borrador ya se emitió en el servidor.')
  const draft={id:prev?.id||crypto.randomUUID(),lotId:l.id,lotVersion:l.version,code:l.codigo,urban:l.urbanizacion,createdAt:prev?.createdAt||new Date().toISOString(),form:calc.values,terms:calc.terms,attempted:false}
  await save({...data,drafts:[...data.drafts.filter(d=>d.id!==draft.id),draft]});editing=null;notice('Borrador guardado. No se ha realizado ninguna reserva ni venta.')
  showDetail(true);renderDrafts()
 }catch(e){notice(e.message,true)}finally{setBusy(false)}
}
function renderDrafts(){
 if(!data)return
 $('draft-count').textContent='('+data.drafts.length+')'
 const cards=data.drafts.map(d=>{
  const status=draftStatus(d,data.snapshot),row=make('article',undefined,'draft-card'),left=make('div'),buttons=make('div',undefined,'actions')
  left.append(make('b',d.code+' · '+d.urban),make('small',money(d.terms.precio_usd)+' · '+money(d.terms.cuota_mensual_bs_exacta,'Bs')+'/mes · '+d.terms.plazo_meses+' meses'),make('small',dateLabel(d.createdAt)),make('small',d.attempted?'Envío anterior por verificar':status.label,status.code==='ready'?'':'warning-text'))
  const edit=action('Revisar / editar','secondary',()=>editDraft(d))
  edit.disabled=d.attempted||status.code==='blocked'||!snapshotFresh(data.snapshot)||!['admin','editor'].includes(data.snapshot.owner.role)
  const send=action('Confirmar en línea','primary',()=>beginSend(d))
  send.disabled=d.attempted||status.code!=='ready'||!snapshotFresh(data.snapshot)||!navigator.onLine||!['admin','editor'].includes(data.snapshot.owner.role)
  const del=action('Eliminar','danger',async()=>{if(busy||!confirm('¿Eliminar este borrador local?'))return;if(d.attempted){notice('Actualiza los datos primero para verificar el intento de envío.',true);return}setBusy(true);try{await save({...data,drafts:data.drafts.filter(x=>x.id!==d.id)});if(editing===d.id)editing=null;renderDrafts()}catch(e){notice(e.message,true)}finally{setBusy(false)}})
  del.disabled=d.attempted
  buttons.append(edit,send,del);row.append(left,buttons);return row
 })
 put($('draft-list'),...cards)
 if(!cards.length)put($('draft-list'),make('p','Todavía no tienes borradores.','muted'))
}
function editDraft(d){
 if(busy||d.attempted||!data)return
 const l=data.snapshot.lotes.find(l=>l.id===d.lotId);if(!canQuote(data.snapshot,l))return
 $('urban').value=l.urbanizacion;$('state').value='';$('search').value='';selected=l.id;editing=d.id
 renderLots(true);showDetail(false)
 const changed=l.version!==d.lotVersion
 // Si cambió el lote partir de condiciones actuales, no reaplicar automáticamente descuentos antiguos.
 const form=changed?{...quoteDefaults(l),descuento_general_pct:'0',vigencia_dias:d.form.vigencia_dias}:d.form
 for(const [name,value] of Object.entries(form))if(quoteForm.elements[name])quoteForm.elements[name].value=value??''
 calculate();quoteForm.scrollIntoView({behavior:'smooth',block:'start'});notice(changed?'El lote cambió: se muestran los nuevos precios. Revisa los importes y guarda nuevamente el borrador.':'Editando el borrador.')
}
async function refresh(show=true){
 if(!data||busy||!navigator.onLine)return false
 setBusy(true);if(show)notice('Consultando datos actualizados…');liveChecked=false
 try{
  const s=await download()
  if(s.owner.id!==data.snapshot.owner.id)throw Error('La copia pertenece a otra cuenta. Usa la cuenta original o elimina la copia local.')
  const drafts=[]
  const receipts=[]
  for(const d of data.drafts){
   if(d.attempted){const r=await api('/offline/receipt/'+d.id);if(r.saved){receipts.push(r.quoteId);continue}drafts.push({...d,attempted:false})}
   else drafts.push(d)
  }
  await save({snapshot:s,drafts});liveChecked=true;editing=null;selected='';quoteForm.hidden=true;put($('detail'),make('p','Selecciona un lote para consultar sus datos actualizados.'))
  showSnapshot(true);renderDrafts()
  if(show||receipts.length)notice('Copia actualizada. '+(receipts.length?'Cotizaciones confirmadas: '+receipts.join(', ')+'.':''))
  return true
 }catch(e){$('sync-state').textContent='No se pudo comprobar el servidor.';if(show)notice(e.message,true);return false}
 finally{setBusy(false);renderDrafts();connection()}
}
$('refresh').onclick=()=>refresh(true)
async function beginSend(d){
 if(busy||!data||!navigator.onLine)return
 // Actualiza estado antes de abrir el formulario; el API vuelve a validar en la escritura.
 if(!await refresh(true))return
 const current=data.drafts.find(x=>x.id===d.id)
 if(!current||draftStatus(current,data.snapshot).code!=='ready'||!canQuote(data.snapshot,data.snapshot.lotes.find(x=>x.id===current.lotId))){notice('El lote cambió o ya no está disponible. Revisa el borrador.',true);return}
 sending=current
 $('send-form').reset();$('send-error').textContent=''
 $('send-summary').textContent=current.code+' · '+current.urban+' · '+money(current.terms.precio_usd)+' · '+money(current.terms.cuota_mensual_bs_exacta,'Bs')+'/mes'
 sendDialog.showModal()
}
$('cancel-send').onclick=()=>{if(!busy){sending=null;sendDialog.close();$('send-form').reset()}}
sendDialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else{sending=null;$('send-form').reset()}})
$('send-form').onsubmit=async e=>{
 e.preventDefault();if(!sending||!data||busy)return
 const d=sending,person=formData($('send-form'))
 setBusy(true);$('send-error').textContent=''
 try{
  if(!navigator.onLine)throw Error('Se necesita conexión para emitir una cotización.')
  const s=await download()
  if(s.owner.id!==data.snapshot.owner.id||!['admin','editor'].includes(s.owner.role))throw Error('Inicia sesión con la cuenta original y permisos de edición.')
  if(draftStatus(d,s).code!=='ready')throw Error('El lote cambió. Cierra el formulario y actualiza los datos.')
  // Guardar el intento antes de enviar: si se corta la red, el mismo UUID evita duplicados.
  await save({...data,drafts:data.drafts.map(x=>x.id===d.id?{...x,attempted:true}:x)})
  const r=await api('/quotes/offline',{...d.form,...person,lotId:d.lotId,lotVersion:d.lotVersion,offlineDraftId:d.id,quoteTermsVersion:QUOTE_TERMS_VERSION,expectedTerms:d.terms})
  if(r.quote?.offlineDraftId!==d.id||!r.quote.id||(!r.alreadySaved&&!matchesQuoteTerms(r.quote,d.terms)))throw Error('No se pudo confirmar la respuesta. Actualiza para comprobar el registro antes de repetir.')
  await save({...data,drafts:data.drafts.filter(x=>x.id!==d.id)})
  sending=null;sendDialog.close();$('send-form').reset();notice('Cotización '+r.quote.id+' guardada en GeoMax. Puedes imprimirla desde Cotizaciones.');renderDrafts()
 }catch(e){$('send-error').textContent=e.message;if(data.drafts.find(x=>x.id===d.id)?.attempted){sending=null;sendDialog.close();$('send-form').reset();notice(e.message+' Actualiza los datos para comprobar si se guardó antes de volver a emitir.',true);renderDrafts()}}
 finally{setBusy(false);renderDrafts()}
}
window.addEventListener('online',()=>{connection();if(data){renderDrafts();if(token())refresh(false)}})
window.addEventListener('offline',()=>{liveChecked=false;connection();if(data){$('sync-state').textContent='Sin conexión: consultando la última copia.';renderDrafts()}})
setInterval(()=>{if(data&&!snapshotFresh(data.snapshot)&&!$('catalog').hidden){showSnapshot(false);renderDrafts()}},15000)
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false})
$('install').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install').hidden=true}}
async function init(){
 connection()
 try{
  encrypted=await loadVault()
  if(!crypto.subtle)throw Error('Abre GeoMax mediante HTTPS para usar la copia cifrada.')
  accessMode()
  if('serviceWorker' in navigator){
   try{
    if(navigator.serviceWorker.controller)swOK=true
    await navigator.serviceWorker.register('./sw.js',{scope:'./'})
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('No se pudo preparar el caché sin conexión. Recarga con internet.')),15000))])
    swOK=true
   }catch(e){notice('No se pudo preparar la aplicación offline: '+e.message,true)}
  }else notice('Este navegador no admite servicio sin conexión. Usa Chrome, Edge o Safari actualizado.',true)
  setBusy(false)
 }catch(e){notice('No se pudo abrir el almacenamiento local: '+e.message,true);$('access-submit').disabled=true}
}
init()
