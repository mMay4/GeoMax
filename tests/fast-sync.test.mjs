import test from 'node:test'
import assert from 'node:assert/strict'
import {MAP_DATASETS,revisionToken,changedDatasets,mapSnapshot} from '../server/fast-sync.mjs'
import {syncDelay,loadMapSnapshot} from '../src/services/sync-client.js'
const actions=new Set(['cambio_estado_lote','modificacion_lotes','modificacion_urbanizaciones','creacion_puntos','creacion_cotizacion','precios_generales','vencimiento_reserva','accion_nueva'])
const entries=[
  {id:'first',accion:'creacion_cotizacion'},
  {id:'second',accion:'cambio_estado_lote'},
  {id:'third',accion:'inicio_sesion'},
  {id:'fourth',accion:'creacion_puntos'}
]
test('sólo acciones compartidas cambian el token',()=>{
  assert.equal(revisionToken(entries.slice(0,3),actions,'test'),'test:second')
  assert.equal(revisionToken([],actions,'test'),'test:initial')
})
test('cambio de estado: sólo lotes; múltiples cambios se acumulan',()=>{
  assert.deepEqual(changedDatasets(entries.slice(0,3),actions,'test:first','test').changed,['lotes'])
  assert.deepEqual(changedDatasets(entries,actions,'test:first','test').changed,['lotes','puntos'])
  assert.deepEqual(changedDatasets(entries,actions,'test:fourth','test').changed,[])
})
test('primera carga, reinicio, versión perdida y acciones desconocidas recargan todas las capas',()=>{
  for(const since of ['', 'test:eliminada','old:fourth','test:initial'])
    assert.deepEqual(changedDatasets(entries,actions,since,'test').changed,MAP_DATASETS)
  assert.deepEqual(changedDatasets([...entries,{id:'new',accion:'accion_nueva'}],actions,'test:fourth','test').changed,MAP_DATASETS)
})
test('vencimiento, precios generales, cotizaciones y edición de urbanización',()=>{
  for(const [accion,expected] of [
    ['vencimiento_reserva',['lotes']],['modificacion_lotes',['lotes']],
    ['precios_generales',['urbanizaciones','lotes']],
    ['modificacion_urbanizaciones',['urbanizaciones','lotes','areas']],
    ['creacion_cotizacion',[]]
  ])assert.deepEqual(changedDatasets([...entries,{id:'next',accion}],actions,'test:fourth','test').changed,expected)
})
test('snapshot no devuelve usuarios, bitácora ni colecciones sin cambios',()=>{
  const db={audit:entries,users:[{id:'private'}],collections:Object.fromEntries(MAP_DATASETS.map(k=>[k,{type:'FeatureCollection',features:[]}]))}
  const first=mapSnapshot(db,actions,'')
  assert.deepEqual(Object.keys(first.datasets),MAP_DATASETS)
  assert.deepEqual(Object.keys(first).sort(),['datasets','syncVersion','token'])
  assert.deepEqual(mapSnapshot(db,actions,first.token).datasets,{})
})
test('intervalos de consulta y recuperación',()=>{
  assert.equal(syncDelay(true),2500)
  assert.equal(syncDelay(false),15000)
  assert.equal(syncDelay(true,1),5000)
  assert.equal(syncDelay(true,8),30000)
})
test('cliente fusiona la capa recibida y mantiene referencias de las demás',async()=>{
  globalThis.sessionStorage={getItem:()=> 'test-token'}
  const existing=Object.fromEntries(MAP_DATASETS.map(k=>[k,{type:'FeatureCollection',features:[]}]))
  const nuevo={type:'FeatureCollection',features:[{properties:{estado:'vendido'}}]}
  const originalFetch=globalThis.fetch
  try{
    globalThis.fetch=async(url,options)=>{
      assert.equal(url,'/api/sync/map?since=revision')
      assert.equal(options.headers.Authorization,'Bearer test-token')
      return new Response(JSON.stringify({syncVersion:1,token:'next',datasets:{lotes:nuevo}}),{status:200})
    }
    const result=await loadMapSnapshot('revision',existing)
    assert.deepEqual(result.changed,['lotes'])
    assert.deepEqual(result.data.lotes,nuevo)
    assert.equal(result.data.areas,existing.areas)
  }finally{globalThis.fetch=originalFetch;delete globalThis.sessionStorage}
})
