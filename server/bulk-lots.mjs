import crypto from 'node:crypto'
const str=v=>String(v??'').trim()
const norm=v=>str(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ')
const fields=['nombre','apellido','ci','numero','numeroRef']
export const columns=['id','urbanizacion','manzano','codigo','superficie_m2','estado_actual','nuevo_estado','nombre','apellido','ci','numero','numeroRef','precio_usd_referencia']
const activeOp=(db,p)=>db.operations.find(o=>o.id===p.ultimaOperacionId&&o.lotId===p.id&&o.tipo===p.estado)
export function inventory(db,urban,protectedArea){
 return db.collections.lotes.features.filter(f=>!protectedArea(f)&&f.properties.comercializable!==false&&(!urban||f.properties.urbanizacion===urban)).map(f=>{
 const p=f.properties,o=activeOp(db,p),person=['vendido','reservado'].includes(p.estado)?o?.persona||{}:{}
 return {id:p.id,urbanizacion:p.urbanizacion,manzano:p.manzano,codigo:p.codigo,superficie_m2:p.superficie_m2,estado_actual:p.estado,nuevo_estado:'',...Object.fromEntries(fields.map(k=>[k,person[k]??''])),precio_usd_referencia:p.precio_usd??''}
 }).sort((a,b)=>String(a.urbanizacion).localeCompare(String(b.urbanizacion),'es',{numeric:true})||String(a.codigo).localeCompare(String(b.codigo),'es',{numeric:true}))
}
export function planBulk(db,rows,urban,allowState,protectedArea,holderInput){
 if(!Array.isArray(rows)||!rows.length||rows.length>3000)throw Object.assign(Error('Carga entre 1 y 3000 filas por archivo.'),{status:400})
 const features=db.collections.lotes.features, lots=new Map(features.map(f=>[String(f.properties.id),f])),seen=new Set(),changes=[],preview=[]
 const lookupCode=(manzano,value)=>{const m=str(manzano),v=str(value);return /^\d+$/.test(v)?`${m}-${v}`:v}
 for(const [i,r] of rows.entries()){
 const result={fila:i+2,codigo:str(r?.codigo),estado:'',resultado:'sin cambios',detalle:''};preview.push(result)
 try{
 if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Fila no válida.')
 const rowUrban=str(r.urbanizacion)||urban, manzano=str(r.manzano), code=lookupCode(manzano,str(r.codigo)||r.lote)
 if(!rowUrban||!manzano||!code)throw Error('Indica urbanización, manzano y código o número de lote.')
 if(str(r.codigo)&&str(r.lote)&&norm(lookupCode(manzano,r.codigo))!==norm(lookupCode(manzano,r.lote)))throw Error('El código y el número de lote no coinciden.')
 let f
 if(str(r.id)){f=lots.get(str(r.id));if(!f)throw Error('ID de lote inexistente.')}
 else {
 const matches=features.filter(f=>norm(f.properties.urbanizacion)===norm(rowUrban)&&norm(f.properties.manzano)===norm(manzano)&&norm(f.properties.codigo)===norm(code))
 if(matches.length!==1)throw Error(matches.length?'Coincidencia ambigua. Usa el ID de la plantilla completa.':'No se encontró el lote. Comprueba su código en GeoMax; usa una fila por lote.')
 f=matches[0]
 }
 const p=f.properties;result.codigo=`${p.urbanizacion} · ${p.codigo}`;result.estado=p.estado
 if((urban&&p.urbanizacion!==urban)||norm(rowUrban)!==norm(p.urbanizacion)||norm(code)!==norm(p.codigo)||norm(manzano)!==norm(p.manzano))throw Error('La urbanización, manzano o código no coincide con el lote.')
 if(seen.has(str(p.id)))throw Error('Lote duplicado en el archivo.');seen.add(str(p.id))
 if(protectedArea(f)||p.comercializable===false)throw Error('Área no comercializable.')
 const requested=norm(r.nuevo_estado),target=requested||p.estado
 if(requested&&!['pendiente','disponible','reservado','vendido'].includes(requested))throw Error('Estado no válido.')
 if(target!==p.estado&&!allowState)throw Error('Cambio de estado deshabilitado. Deja nuevo_estado vacío.')
 if(str(r.estado_actual)&&norm(r.estado_actual)!==p.estado)throw Error('El estado actual cambió desde la exportación. Descarga una plantilla nueva.')
 if(target!==p.estado&&!( ['pendiente','disponible'].includes(p.estado)&& (target==='vendido'||(p.estado==='pendiente'&&target==='disponible'))))throw Error('Transición no admitida en carga masiva. Gestiona la operación individualmente.')
 const op=activeOp(db,p), prior=op?.persona||{},incoming=Object.fromEntries(fields.map(k=>[k,str(r[k])]))
 // Un nombre completo ya existente no debe reescribirse ni mezclar datos de otras personas.
 if(fields.some(k=>incoming[k]&&str(prior[k])&&norm(incoming[k])!==norm(prior[k])))throw Error('Hay datos de titular distintos a los guardados. Revisa el lote individualmente.')
 const hasInput=fields.some(k=>incoming[k]);let person=null
 if(hasInput||target==='vendido'&&target!==p.estado){
 if(!['vendido','reservado'].includes(target))throw Error('Solo se registran titulares de lotes vendidos o reservados.')
 if(target==='reservado'&&!op)throw Error('Reserva sin operación vigente. Completa el registro individualmente.')
 if(p.ultimaOperacionId&&!op)throw Error('Operación vinculada inconsistente. Revisa el lote individualmente.')
 if(target==='vendido'&&!op&&db.operations.some(o=>o.lotId===p.id&&o.tipo==='vendido'&&o.estado==='registrada'))throw Error('Existe una venta previa sin vinculación. Revisa el lote individualmente.')
 const merged=Object.fromEntries(fields.map(k=>[k,str(prior[k])||incoming[k]]))
 const differs=!op||fields.some(k=>str(prior[k])!==merged[k]);if(differs){person=holderInput(merged);if(fields.some(k=>person[k]!==merged[k]))throw Error('Un dato supera la longitud admitida.')}
 }
 if(target!==p.estado||person){changes.push({id:p.id,previous:p.estado,target,person,operationId:op?.id??null});result.resultado='actualizar';result.detalle=[target!==p.estado?`${p.estado} → ${target}`:'',person?'Completar datos del titular':''].filter(Boolean).join(' · ')}
 else result.detalle='Sin modificaciones solicitadas.'
 }catch(e){result.resultado='error';result.detalle=e.message}
 }
 const errors=preview.filter(r=>r.resultado==='error').length
 // La huella vincula la aprobación con el estado actual y los cambios exactos.
 const fingerprint=crypto.createHash('sha256').update(JSON.stringify({urban,allowState,rows,changes,preview,baseline:changes.map(c=>{const p=lots.get(String(c.id)).properties;return {p,op:activeOp(db,p)}})})).digest('hex')
 return {changes,preview,errors,fingerprint}
}
