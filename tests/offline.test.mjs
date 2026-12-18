import assert from 'node:assert/strict'
import test from 'node:test'
import {offlineSnapshot,offlineLotVersion,validOfflineDraftId} from '../server/offline.mjs'
import {snapshotValid,snapshotFresh,canQuote,draftStatus,draftTerms,quoteDefaults} from '../public/offline/model.js'
import {deriveKey,encryptVault,decryptVault} from '../public/offline/storage.js'
import {randomUUID} from 'node:crypto'
const geometry={type:'Polygon',coordinates:[[[-65,-19],[-64.999,-19],[-64.999,-18.999],[-65,-19]]]}
const urban={geometry,properties:{id:'U-1',nombre:'Ficticia'}}
const lot={geometry,properties:{id:'LOTE-1',urbanizacion:'Ficticia',codigo:'A-1',manzano:'A',estado:'disponible',superficie_m2:250,precio_usd:'9000',cuota_inicial_usd:'1000',plazo_meses:'80',tipo_cambio:'8',modalidad_financiamiento:'plazo_fijo',ci:'PRIVADO',nombre_comprador:'PRIVADO',numero:'PRIVADO'}}
const snapshot=(u={id:'1',rol:'admin'},l=lot)=>offlineSnapshot({user:u,urbanizaciones:[urban],lotes:[l],areas:[{geometry,properties:{id:'AREA-1',urbanizacion:'Ficticia',tipo:'area_verde',nombre:'PRIVADO'}}]})
test('la copia contiene solo propiedades autorizadas; los datos del cliente no salen del servidor',()=>{
 const s=snapshot();assert(snapshotValid(s));assert(snapshotFresh(s));assert(!JSON.stringify(s).includes('PRIVADO'));assert.equal(s.areas[0].kind,'verde');assert(canQuote(s,s.lotes[0]))
})
test('caducidad de 72 horas y restricciones de perfil',()=>{
 const s=snapshot();assert(!snapshotFresh(s,Date.parse(s.expiresAt)));assert(!canQuote(snapshot({id:'2',rol:'lector'}),s.lotes[0]));assert(!canQuote(s,{...s.lotes[0],estado:'vendido'}))
})
test('la versión cambia cuando cambian el precio, el estado o las condiciones generales',()=>{
 const original=offlineLotVersion(lot,urban)
 assert.notEqual(original,offlineLotVersion({...lot,properties:{...lot.properties,precio_usd:'10000'}},urban))
 assert.notEqual(original,offlineLotVersion({...lot,properties:{...lot.properties,estado:'vendido'}},urban))
 assert.notEqual(original,offlineLotVersion(lot,{...urban,properties:{...urban.properties,condiciones_generales:{precio_referencia_usd:'10000'}}}))
 assert.equal(original,offlineLotVersion({...lot,properties:{...lot.properties,ci:'OTRO_DATO_PRIVADO'}},urban))
})
test('el cálculo de borrador usa las mismas condiciones del sistema',()=>{
 const s=snapshot(),l=s.lotes[0]
 const t=draftTerms(l,{...quoteDefaults(l),descuento_general_pct:'10'})
 assert.equal(t.precio_usd,'8100');assert.equal(t.cuota_mensual_bs_exacta,'710')
 const draft={lotId:l.id,lotVersion:l.version}
 assert.equal(draftStatus(draft,s).code,'ready')
 assert.equal(draftStatus(draft,{...s,lotes:[{...l,version:'otra'}]}).code,'changed')
 assert.equal(draftStatus(draft,{...s,lotes:[{...l,estado:'vendido'}]}).code,'blocked')
 assert(validOfflineDraftId(randomUUID()));assert(!validOfflineDraftId('invalido'))
})
test('cifrado y descifrado con contraseña local; contraseña incorrecta rechazada',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16)),key=await deriveKey('clave-ficticia-larga',salt),wrong=await deriveKey('clave-ficticia-incorrecta',salt)
 const value={snapshot:snapshot(),drafts:[]},encrypted=await encryptVault(value,key,salt)
 assert.deepEqual(await decryptVault(encrypted,key),value);await assert.rejects(decryptVault(encrypted,wrong))
 assert(!JSON.stringify(encrypted).includes('Ficticia'))
})
