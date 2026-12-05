/** Ejecutar con todas las instancias de GeoMax detenidas. Vista previa por defecto. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {USE_POSTGRES} from '../server/config.mjs';
import {connectPostgres} from '../server/postgres-store.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const store=path.join(root,'server','data','geomax-local.json');
const args=process.argv.slice(2);
const allowed=['--aplicar','--karapanza','--pampas'];
if(args.some(a=>!allowed.includes(a))||args.includes('--karapanza')&&args.includes('--pampas'))throw new Error('Uso: node scripts/importar-titulares.mjs [--karapanza | --pampas] [--aplicar]');
const apply=args.includes('--aplicar');
const files=args.includes('--karapanza')?['karapanza-2026-12-04.json']:args.includes('--pampas')?['pampas-2026-12-04.json']:['karapanza-2026-12-04.json','pampas-2026-12-04.json'];
const sources=files.map(f=>JSON.parse(fs.readFileSync(path.join(root,'server','importaciones',f),'utf8')));
const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().replace(/\s+/g,' ').toUpperCase();
const code=s=>norm(s).replace(/^([A-Z]+)-0+(\d+)$/,'$1-$2');
const fullname=p=>[p?.nombre,p?.apellido].filter(Boolean).join(' ').trim();
const isLive=o=>['activa','registrada'].includes(o.estado);
let pg;
try{
 const port=Number(process.env.GEOMAX_API_PORT||3001);
 let running=false;
 try{await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(2000)});running=true}catch{}
 if(running)throw new Error('Detén GeoMax y su API antes de importar.');
 if(USE_POSTGRES)pg=await connectPostgres();
 const original=pg?await pg.load():JSON.parse(fs.readFileSync(store,'utf8'));
 if(!Array.isArray(original?.collections?.lotes?.features)||!Array.isArray(original?.collections?.urbanizaciones?.features)||!Array.isArray(original.operations)||!Array.isArray(original.audit))throw new Error('Base de GeoMax inexistente o incompatible. No se escribieron datos.');
 const db=structuredClone(original), now=new Date().toISOString();
 const changes=[], skipped=[], unchanged=[];
 for(const source of sources){
   const onlySold=source.fuente==='Reporte_total_Karapanza_de_Corazon_3.pdf';
   const names=new Set([source.urbanizacion,...source.aliases].map(norm));
   const urban=db.collections.urbanizaciones.features.filter(f=>names.has(norm(f.properties?.nombre)));
   if(urban.length!==1){for(const row of source.registros)skipped.push({urbanizacion:source.urbanizacion,lote:row.codigo,titular:row.titular||'—',motivo:'No se identificó una única urbanización en esta base.'});continue;}
   const up=urban[0].properties;
   const lots=db.collections.lotes.features.filter(f=>norm(f.properties?.urbanizacion)===norm(up.nombre));
   const seen=new Set();
   for(const row of source.registros){
     const label={urbanizacion:up.nombre,lote:row.codigo,titular:row.titular||'—'};
     const skip=motivo=>skipped.push({...label,motivo});
     if(seen.has(code(row.codigo)))throw new Error('Lote duplicado en el archivo: '+row.codigo);
     seen.add(code(row.codigo));
     if(onlySold&&row.estado!=='vendido'){skip('Excluido: el PDF no confirma venta. No se modifica el estado ni el titular.');continue;}
     if(row.revision){skip(row.revision);continue;}
     if(!['vendido','disponible'].includes(row.estado)||row.estado==='vendido'&&!row.titular){skip('Estado o titular insuficiente.');continue;}
     const matches=lots.filter(f=>code(f.properties?.codigo)===code(row.codigo));
     if(matches.length!==1){skip('No existe una coincidencia única del lote.');continue;}
     const p=matches[0].properties;
     if(p.tipo_predio&&p.tipo_predio!=='lote'||p.tipoPredio&&p.tipoPredio!=='lote'||p.noComercializable===true){skip('Área no comercializable.');continue;}
     if(!['pendiente','disponible','vendido','reservado'].includes(p.estado)){skip('Estado actual no reconocido.');continue;}
     if(onlySold&&p.estado!=='vendido'){skip('Excluido: el lote no está vendido en GeoMax. Estado conservado: '+p.estado);continue;}
     const ops=db.operations.filter(o=>o.lotId===p.id);
     const linked=ops.find(o=>o.id===p.ultimaOperacionId);
     const live=ops.filter(isLive);
     const same=linked&&linked.tipo===row.estado&&norm(fullname(linked.persona))===norm(row.titular);
     if(p.estado===row.estado&&((row.estado==='vendido'&&same)||(row.estado==='disponible'&&!p.ultimaOperacionId&&!live.length))){unchanged.push({...label});continue;}
     const before=p.estado;
     let action='';
     if(row.estado==='vendido'&&p.estado==='vendido'&&linked&&linked.tipo==='vendido'&&isLive(linked)&&live.length===1&&!fullname(linked.persona)){
       // Completar únicamente nombre faltante: preservar CI, teléfono, modalidad y condiciones.
       linked.persona={...(linked.persona||{}),nombre:row.titular,apellido:''};
       linked.actualizado=now;linked.fuenteTitular=source.fuente;linked.fechaReporteTitular=source.fechaReporte;
       action='Completar titular existente';
     }else{
       if(p.ultimaOperacionId||live.length||p.estado==='reservado'||p.estado==='vendido'&&row.estado!=='vendido'){skip('Conflicto con estado u operación vigente; no se sobrescribe.');continue;}
       if(row.estado==='vendido'){
         const op={id:randomUUID(),lotId:p.id,codigo:p.codigo,urbanizacion:p.urbanizacion,tipo:'vendido',persona:{nombre:row.titular,apellido:'',ci:'',numero:'',numeroRef:''},creado:now,usuarioId:'sistema',usuario:'sistema',estado:'registrada',reservaVenceEn:null,modalidad:null,detalleModalidad:'',titularRegularizado:true,fuente:source.fuente,fechaReporte:source.fechaReporte};
         db.operations.push(op);p.ultimaOperacionId=op.id;action='Registrar titular';
       }else action='Actualizar estado';
       if(!onlySold)p.estado=row.estado;
     }
     changes.push({...label,anterior:before,nuevo:p.estado,accion:action});
     db.audit.push({id:randomUUID(),fecha:now,usuarioId:'sistema',usuario:'sistema',nombre:'Importación administrativa',accion:'importacion_masiva_lote',detalle:`${p.codigo}: ${action}; ${before} → ${p.estado}. Fuente: ${source.fuente} (${source.fechaReporte})`,referencia:p.id});
   }
 }
 // Garantía adicional: ningún estado de Karapanza puede cambiar en esta importación.
 const karNames=new Set(sources.filter(s=>s.fuente==='Reporte_total_Karapanza_de_Corazon_3.pdf').flatMap(s=>[s.urbanizacion,...s.aliases]).map(norm));
 for(const old of original.collections.lotes.features.filter(f=>karNames.has(norm(f.properties?.urbanizacion)))){
   const updated=db.collections.lotes.features.find(f=>f.properties?.id===old.properties?.id);
   if(!updated||updated.properties.estado!==old.properties.estado)throw new Error('Se detectó un cambio no permitido en el estado de Karapanza.');
 }
 console.log('Almacenamiento:',pg?'PostgreSQL/PostGIS':'JSON local');
 console.log(apply?'APLICACIÓN':'VISTA PREVIA — no se escriben datos');
 console.log('Cambios:');console.table(changes);console.log('Pendientes de revisión:');console.table(skipped);
 console.log(`Resumen: ${changes.length} cambios, ${skipped.length} pendientes, ${unchanged.length} sin cambios.`);
 if(apply&&changes.length){
   const backupDir=path.join(root,'server','data','respaldos-importacion');fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
   const backup=path.join(backupDir,`antes-titulares-${now.replace(/[:.]/g,'-')}.json`);
   fs.writeFileSync(backup,JSON.stringify(original,null,2),{flag:'wx',mode:0o600});
   if(pg)await pg.save(db);
   else{const tmp=store+'.import-'+randomUUID()+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(db,null,2),{flag:'wx',mode:0o600});fs.renameSync(tmp,store)}catch(e){fs.rmSync(tmp,{force:true});throw e}}
   console.log(`Actualizados: ${changes.length}. Respaldo privado: ${backup}`);
 }else if(!apply)console.log('Revisa el resultado y ejecuta el mismo comando con --aplicar para confirmar.');
}catch(e){console.error('Importación detenida:',e.message);process.exitCode=1;}
finally{if(pg)await pg.close()}
