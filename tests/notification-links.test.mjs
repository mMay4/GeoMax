import test from 'node:test'
import assert from 'node:assert/strict'
import {createNotificationTargets} from '../server/notification-targets.mjs'
import {requestedDestination,findNotificationLot,notificationWhatsApp} from '../src/utils/notification-links.js'
const a={type:'Feature',properties:{id:'lot-1',codigo:'A-3',urbanizacion:'Urbanización de prueba 1',estado:'reservado',ultimaOperacionId:'op-1'}}
const b={type:'Feature',properties:{id:'lot-2',codigo:'A-3',urbanizacion:'Urbanización de prueba 2',estado:'disponible'}}
const quote={id:'COT-TEST-1',lotId:'lot-1',codigo:'A-3',urbanizacion:'Urbanización de prueba 1',cliente:'Cliente ficticio',contacto:'+59170000000'}
const when='2026-12-18T12:00:00.000Z'
const db={collections:{lotes:{features:[a,b]}},quotes:[quote],operations:[{id:'op-1',lotId:'lot-1',tipo:'reservado',persona:{nombre:'Titular ficticio',numero:'+59170000001',ci:'NO-EXPOSICION'}}],audit:[{fecha:when,actorId:'ignored',usuarioId:'editor-test',accion:'creacion_cotizacion',referencia:quote.id}]}
const quoteNote={tipo:'cambio_compartido',accion:'creacion_cotizacion',actorId:'editor-test',fecha:when}
const stateNote={tipo:'cambio_compartido',accion:'cambio_estado_lote',codigo:'A-3',urbanizacion:'Urbanización de prueba 1',estadoAnterior:'disponible',estadoNuevo:'reservado'}
const sender={rol:'editor',nombre:'Asesor ficticio',telefono:'+59170000002'}

test('Nueva cotización y aviso histórico recuperan el ID exacto sin revelar teléfono a consulta',()=>{
  const resolve=createNotificationTargets(db)
  assert.equal(resolve(quoteNote,true).quoteId,quote.id)
  assert.equal(resolve(quoteNote,true).contacto.numero,quote.contacto)
  assert.equal(resolve(quoteNote,false).contacto,undefined)
  assert.equal(resolve({...quoteNote,quoteId:quote.id},false).quoteId,quote.id)
  assert.deepEqual(resolve({...quoteNote,fecha:'sin-coincidencia'},true),{})
})
test('El identificador explícito tiene prioridad y no se reasigna a un homónimo',()=>{
  const resolve=createNotificationTargets(db)
  assert.equal(resolve({...stateNote,lotId:'lot-2'},true).lotId,'lot-2')
  assert.deepEqual(resolve({...stateNote,lotId:'eliminado'},true),{lotId:'eliminado'})
  assert.equal(findNotificationLot([a,b],{...stateNote,lotId:'eliminado'}),null)
})
test('Historial de lotes se resuelve solo con urbanización y código inequívocos',()=>{
  const resolve=createNotificationTargets(db)
  assert.equal(resolve(stateNote,true).lotId,'lot-1')
  assert.equal(findNotificationLot([a,b],stateNote).properties.id,'lot-1')
  assert.equal(findNotificationLot([a,b],{...stateNote,urbanizacion:''}),null)
  const duplicate={...a,properties:{...a.properties,id:'duplicate'}}
  assert.equal(findNotificationLot([a,b,duplicate],stateNote),null)
  assert.deepEqual(createNotificationTargets({...db,collections:{lotes:{features:[a,b,duplicate]}}})(stateNote,true),{})
})
test('Contacto del titular actual solo para roles de gestión y operación vigente correspondiente',()=>{
  const resolve=createNotificationTargets(db)
  const result=resolve({...stateNote,lotId:'lot-1'},true)
  assert.equal(result.contactoActual,true)
  assert.equal(result.contacto.numero,'+59170000001')
  assert.equal(result.contacto.ci,undefined)
  assert.equal(resolve(stateNote,false).contacto,undefined)
  assert.equal(resolve({...stateNote,lotId:'lot-2'},true).contacto,undefined)
})
test('WhatsApp usa número registrado y un mensaje de seguimiento que no promete ofertas vencidas',()=>{
  const resolved={...quoteNote,...createNotificationTargets(db)(quoteNote,true)}
  const url=notificationWhatsApp(resolved,sender)
  assert.equal(new URL(url).pathname,'/59170000000')
  assert.match(new URL(url).searchParams.get('text'),/COT-TEST-1/)
  assert.equal(notificationWhatsApp(resolved,{...sender,rol:'lector'}),null)
  assert.equal(notificationWhatsApp(resolved,{...sender,telefono:''}),null)
  const expired={...resolved,tipo:'cotizacion_por_vencer',vigente:false,venceEn:'2020-01-01'}
  assert.match(new URL(notificationWhatsApp(expired,sender)).searchParams.get('text'),/condiciones vigentes/)
  assert.doesNotMatch(new URL(notificationWhatsApp(expired,sender)).searchParams.get('text'),/aprovechar las condiciones ofrecidas antes/)
})
test('Destino distingue cotización guardada frente a crear otra, y lote individual',()=>{
  assert.deepEqual(requestedDestination({...quoteNote,quoteId:'COT-TEST-1'}),{kind:'quote',id:'COT-TEST-1',module:'cotizaciones'})
  assert.deepEqual(requestedDestination({...stateNote,lotId:'lot-1'}),{kind:'lot',id:'lot-1',module:'lotes'})
})
