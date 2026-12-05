/** Ejecutar con GeoMax detenido. Vista previa por defecto; --aplicar escribe. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {USE_POSTGRES} from '../server/config.mjs';
import {connectPostgres} from '../server/postgres-store.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const store=path.join(root,'server','data','geomax-local.json');
const source=JSON.parse(fs.readFileSync(path.join(root,'server','importaciones','mi-futuro-2026-12-04.json'),'utf8'));
const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().replace(/\s+/g,' ').toUpperCase();
const code=s=>norm(s).replace(/^([A-Z]+)-0+(\d+)$/,'$1-$2');
const key='importacion-mi-futuro-reporte-2026-12-04';
const args=process.argv.slice(2);
if(args.some(a=>a!=='--aplicar'))throw new Error('Uso: node scripts/importar-mi-futuro.mjs [--aplicar]');
const apply=args.includes('--aplicar');
let pg;
try {
  // No iniciar si la API local está ejecutándose (incluye respuestas 401/404).
  const port=Number(process.env.GEOMAX_API_PORT||3001);
  let running=false;
  try{await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(2000)});running=true}catch{}
  if(running)throw new Error('Detén GeoMax y su API antes de importar.');
  if(USE_POSTGRES)pg=await connectPostgres();
  const original=pg?await pg.load():JSON.parse(fs.readFileSync(store,'utf8'));
  if(!original?.collections?.lotes?.features||!Array.isArray(original.operations)||!Array.isArray(original.audit))throw new Error('Base de GeoMax inexistente o incompatible. No se escribieron datos.');
  const db=structuredClone(original);
  const urban=db.collections.urbanizaciones?.features?.filter(f=>norm(f.properties?.nombre)===norm(source.urbanizacion))||[];
  if(urban.length!==1)throw new Error('No se identificó una única urbanización Mi Futuro.');
  const lots=db.collections.lotes.features.filter(f=>norm(f.properties?.urbanizacion)===norm(source.urbanizacion));
  const changes=[], skipped=[], unchanged=[];
  const now=new Date().toISOString();
  const seen=new Set();
  for(const row of source.registros){
    if(seen.has(code(row.codigo)))throw new Error('Código repetido en archivo de importación: '+row.codigo);
    seen.add(code(row.codigo));
    if(row.revision){skipped.push({lote:row.codigo,motivo:row.revision});continue;}
    if(!['vendido','disponible'].includes(row.estado)|| (row.estado==='vendido'&&!row.titular))throw new Error('Registro inválido: '+row.codigo);
    const matches=lots.filter(f=>code(f.properties.codigo)===code(row.codigo));
    if(matches.length!==1){skipped.push({lote:row.codigo,motivo:'No existe una coincidencia única en la base actual.'});continue;}
    const p=matches[0].properties;
    const ops=db.operations.filter(o=>o.lotId===p.id);
    const linked=ops.find(o=>o.id===p.ultimaOperacionId);
    const live=ops.filter(o=>o.estado==='activa'||o.estado==='registrada');
    const same=linked&&linked.tipo===row.estado&&norm([linked.persona?.nombre,linked.persona?.apellido].filter(Boolean).join(' '))===norm(row.titular);
    if(p.estado===row.estado && ((row.estado==='vendido'&&same)||(row.estado==='disponible'&&!linked&&!live.length))){unchanged.push(row.codigo);continue;}
    if(p.ultimaOperacionId||live.length||p.estado==='reservado'||p.estado==='vendido'&&row.estado!=='vendido'){
      skipped.push({lote:row.codigo,motivo:'Conflicto con estado u operación vigente en GeoMax; revisar manualmente.'});continue;
    }
    if(!['pendiente','disponible','vendido'].includes(p.estado)){skipped.push({lote:row.codigo,motivo:'Estado actual no reconocido.'});continue;}
    changes.push({lote:row.codigo,anterior:p.estado,nuevo:row.estado});
    p.estado=row.estado;
    if(row.estado==='vendido'){
      // El PDF no separa nombres/apellidos ni acredita condiciones financieras.
      // Conservamos el nombre completo tal como está escrito; no inventamos datos.
      const op={id:randomUUID(),lotId:p.id,codigo:p.codigo,urbanizacion:p.urbanizacion,tipo:'vendido',persona:{nombre:row.titular,apellido:'',ci:'',numero:'',numeroRef:''},creado:now,usuarioId:'sistema',usuario:'sistema',estado:'registrada',reservaVenceEn:null,modalidad:null,detalleModalidad:'',titularRegularizado:true,fuente:source.fuente,fechaReporte:source.fechaReporte};
      db.operations.push(op);p.ultimaOperacionId=op.id;
      // No asignar fecha de venta, precio ni condiciones pactadas desconocidas.
    }
    db.audit.push({id:randomUUID(),fecha:now,usuarioId:'sistema',usuario:'sistema',nombre:'Importación administrativa',accion:'importacion_masiva_lote',detalle:`${p.codigo}: ${changes.at(-1).anterior} → ${row.estado}. Fuente: ${source.fuente} (${source.fechaReporte})`,referencia:p.id});
  }
  console.log('Modo de almacenamiento:',pg?'PostgreSQL/PostGIS':'JSON local');
  console.log(apply?'APLICACIÓN':'VISTA PREVIA — no se escriben datos');
  console.table(changes);console.table(skipped);console.log('Sin cambios:',unchanged.join(', ')||'ninguno');
  if(!apply||!changes.length){console.log(!apply?'Para aplicar, revisa la lista y ejecuta el mismo comando con --aplicar.':'No hay cambios que aplicar.');}
  else{
    const stamp=now.replace(/[:.]/g,'-');
    const backupDir=path.join(root,'server','data','respaldos-importacion');
    fs.mkdirSync(backupDir,{recursive:true,mode:0o700});
    const backup=path.join(backupDir,`antes-${key}-${stamp}.json`);
    fs.writeFileSync(backup,JSON.stringify(original,null,2),{flag:'wx',mode:0o600});
    db.migrations??=[];if(!db.migrations.includes(key))db.migrations.push(key);
    if(pg)await pg.save(db);
    else{const tmp=store+'.import-'+randomUUID()+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(db,null,2),{flag:'wx',mode:0o600});fs.renameSync(tmp,store)}catch(e){fs.rmSync(tmp,{force:true});throw e}}
    console.log(`${changes.length} lotes actualizados. ${skipped.length} pendientes de revisión. Respaldo privado: ${backup}`);
  }
}catch(e){console.error('Importación detenida:',e.message);process.exitCode=1;}
finally{if(pg)await pg.close()}
