import assert from 'node:assert/strict'
import test from 'node:test'
import {categoryOf,titleOf,stateTransition,matchesCategory} from '../src/utils/notification-view.js'
import {notificationMeta,notificationSelection,markAllVisible,publicSharedNote} from '../server/notifications.mjs'
const note=(id,props={})=>({id,fecha:'2026-12-18T12:00:00.000Z',tipo:'cambio_compartido',destino:'lotes',leidoPor:[],...props})
test('categorías de notificaciones históricas y nuevas',()=>{
 assert.equal(categoryOf(note('1',{tipo:'cotizacion_por_vencer'})),'cotizaciones')
 assert.equal(categoryOf(note('2',{tipo:'reserva_vencida'})),'reservas')
 assert.equal(categoryOf(note('3',{accion:'cambio_estado_lote',mensaje:'Estado: disponible → vendido'})),'estados')
 assert.equal(categoryOf(note('4',{accion:'modificacion_lotes',mensaje:'Estado: disponible → reservado · precios o condiciones actualizados'})),'estados')
 assert.equal(categoryOf(note('5',{accion:'modificacion_lotes',mensaje:'actualizó el precio o las condiciones comerciales del lote'})),'precios')
 assert.equal(categoryOf(note('6',{accion:'precios_generales',destino:'urbanizaciones'})),'precios')
 assert.equal(categoryOf(note('7',{destino:'usuarios'})),'usuarios')
 assert.equal(categoryOf(note('8',{accion:'creacion_cotizacion',destino:'cotizaciones'})),'cotizaciones')
 assert.equal(titleOf(note('9',{tipo:'cotizacion_por_vencer',vigente:true,venceEn:'2099-01-01'})),'Cotización por vencer')
 assert(matchesCategory(note('10',{accion:'cambio_estado_lote'}),'estados'))
})
test('estado anterior y nuevo para avisos compactos',()=>{
 const n=note('a',{mensaje:'Estado: reservado → disponible'})
 assert.deepEqual(stateTransition(n),{previous:'reservado',target:'disponible'})
 assert.deepEqual(notificationMeta(n),{categoria:'estados',estadoAnterior:'reservado',estadoNuevo:'disponible'})
 assert.equal(stateTransition(note('b',{mensaje:'disponible → disponible'})),null)
})
test('el filtro se aplica antes de paginar y el aviso más reciente no depende del filtro',()=>{
 const oldest=note('quote',{tipo:'cotizacion_por_vencer',destino:'cotizaciones',leidoPor:['A']})
 const visible=[oldest,...Array.from({length:150},(_,i)=>note('l'+i,{accion:'cambio_estado_lote'}))]
 const result=notificationSelection(visible,'A','cotizaciones',10)
 assert.equal(result.total,1);assert.equal(result.notes[0].id,'quote');assert.equal(result.unread,150);assert.equal(result.latestChange.id,'l149');assert.equal(result.latestStateChange.id,'l149')
 assert.equal(result.categoryCounts.estados,150)
 assert.equal(notificationSelection(visible,'A','cotizaciones',10,true).total,0)
})
test('marcar todas conserva las lecturas ajenas y respeta el conjunto visible',()=>{
 const visible=Array.from({length:150},(_,i)=>note(String(i),{leidoPor:i===0?['B']:[]}))
 const hidden=note('private',{soloAdmin:true})
 assert.equal(markAllVisible(visible,'A'),150)
 assert.equal(markAllVisible(visible,'A'),0)
 assert.deepEqual(visible[0].leidoPor,['B','A'])
 assert.equal(notificationSelection(visible,'A').unread,0)
 assert.equal(notificationSelection(visible,'B').unread,149)
 assert.deepEqual(hidden.leidoPor,[])
})
test('la salida compartida no contiene contactos ni lista de lectores ni ID de actor',()=>{
 const shared=publicSharedNote(note('x',{actor:'Usuario ficticio',actorId:'privado',contacto:{nombre:'privado'},leidoPor:['A']}),'A')
 assert.equal(shared.leida,true);assert.equal(shared.actor,'Usuario ficticio')
 assert(!JSON.stringify(shared).includes('privado'));assert(!('leidoPor' in shared))
})
