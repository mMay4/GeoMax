import test from 'node:test'
import assert from 'node:assert/strict'
import {planUrbanDeletion,publicUrbanDeletion,confirmUrbanDeletion,applyUrbanDeletion} from '../server/urban-delete.mjs'
const NAME='Demostración de prueba',ID='URB-1234ABCD'
const feature=(id,properties)=>({properties:{id,...properties},geometry:{type:'Polygon',coordinates:[]}})
const mock=()=>({collections:{
 urbanizaciones:{features:[feature(ID,{nombre:NAME}),feature('URB-8765ABCD',{nombre:'Otra urbanización'})]},
 lotes:{features:[feature('L-01',{urbanizacion:NAME,estado:'disponible'}),feature('L-02',{urbanizacion:NAME,estado:'pendiente'}),feature('L-03',{urbanizacion:'Otra urbanización',estado:'vendido'})]},
 areas:{features:[feature('AREA-01',{urbanizacion:NAME,solo_lectura:true}),feature('AREA-02',{urbanizacion:'Otra urbanización',solo_lectura:true})]},
 puntos:{features:[feature('POI-01',{nombre:'Punto de prueba'})]}},
 quotes:[],operations:[],users:[{id:'person'}],notifications:[{id:'n'}]})
const confirmation=p=>({confirmName:p.name,fingerprint:p.fingerprint})
test('Borra solo la urbanización seleccionada, sus lotes y áreas tras confirmar',()=>{
 const db=mock(),before=structuredClone(db),p=planUrbanDeletion(db,ID)
 assert.deepEqual(db,before)
 assert.equal(p.allowed,true);assert.equal(p.lotCount,2);assert.equal(p.areaCount,1)
 assert.equal(publicUrbanDeletion(p).selectedLots,undefined)
 assert.deepEqual(applyUrbanDeletion(db,p,confirmation(p)),{ok:true,lotes:2,areas:1})
 for(const k of ['urbanizaciones','lotes','areas'])assert.equal(db.collections[k].features.length,1)
 assert.equal(db.collections.lotes.features[0].properties.id,'L-03')
 for(const k of ['users','notifications','quotes','operations'])assert.deepEqual(db[k],before[k])
 assert.deepEqual(db.collections.puntos,before.collections.puntos)
})
test('Impide borrar lotes vendidos, reservados o con titular aunque estén disponibles',()=>{
 for(const patch of [{estado:'vendido'},{estado:'reservado'},{ultimaOperacionId:'op'},{fecha_venta:'2026-01-01'},{cliente:'Persona de prueba'}]){
  const db=mock();Object.assign(db.collections.lotes.features[0].properties,patch)
  const before=structuredClone(db),p=planUrbanDeletion(db,ID)
  assert.equal(p.allowed,false);assert.throws(()=>applyUrbanDeletion(db,p,confirmation(p)),e=>e.status===409)
  assert.deepEqual(db,before)
 }
})
test('Impide cotizaciones y operaciones históricas por lote o urbanización',()=>{
 for(const [key,entry] of [['quotes',{lotId:'L-01',estado:'vencida'}],['operations',{lotId:'L-02',estado:'cancelada'}],['quotes',{urbanizacion:NAME,lotId:'otro'}]]){
  const db=mock();db[key].push(entry);assert.equal(planUrbanDeletion(db,ID).allowed,false)
 }
})
test('Protege urbanizaciones iniciales y nombres ambiguos',()=>{
 const db=mock();assert.equal(planUrbanDeletion(db,ID,[ID]).allowed,false)
 db.collections.urbanizaciones.features.push(feature('URB-EEEEEEEE',{nombre:NAME.toLowerCase()}))
 assert.throws(()=>planUrbanDeletion(db,ID),e=>e.status===409)
})
test('Exige el nombre y huella actual de vista previa',()=>{
 const db=mock(),p=planUrbanDeletion(db,ID)
 assert.throws(()=>confirmUrbanDeletion(p,{confirmName:'Incorrecto',fingerprint:p.fingerprint}),e=>e.status===400)
 db.collections.lotes.features[0].properties.precio=123
 const changed=planUrbanDeletion(db,ID)
 assert.throws(()=>confirmUrbanDeletion(changed,confirmation(p)),e=>e.status===409)
})
