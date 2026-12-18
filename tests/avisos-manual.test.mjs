import test from 'node:test'
import assert from 'node:assert/strict'
import {notificationAppearance} from '../src/utils/notification-appearance.js'
import {resolveManualUrl,validateManualUrl} from '../src/config/manual.js'

test('Cambios de estado utilizan título, color y transición correctos',()=>{
  for(const [estadoNuevo,title,tone] of [['vendido','Lote vendido','success'],['reservado','Lote reservado','warning'],['pendiente','Lote por confirmar','warning'],['disponible','Lote disponible','success']]){
    const result=notificationAppearance({tipo:'cambio_compartido',accion:'cambio_estado_lote',estadoAnterior:estadoNuevo==='disponible'?'reservado':'disponible',estadoNuevo,codigo:'A-3',urbanizacion:'Mi Futuro'})
    assert.equal(result.title,title);assert.equal(result.tone,tone)
    assert.match(result.subtitle,/A-3 · Mi Futuro · .* → /)
  }
})
test('Cotización próxima a vencer, vencida y actualización general',()=>{
  const now=Date.parse('2026-12-18T16:00:00Z')
  const note={tipo:'cotizacion_por_vencer',vigente:true,venceEn:'2026-12-19T16:00:00Z',codigo:'A-3'}
  assert.equal(notificationAppearance(note,now).tone,'warning')
  assert.equal(notificationAppearance(note,now+2*86400000).tone,'danger')
  assert.equal(notificationAppearance({...note,vigente:false},now).tone,'danger')
  assert.equal(notificationAppearance({tipo:'reserva_vencida'},now).tone,'warning')
  assert.equal(notificationAppearance({tipo:'cambio_compartido',accion:'precios_generales'},now).tone,'info')
})
test('Acepta enlaces HTTPS al manual de GitHub',()=>{
  // URLs ficticias exclusivamente para probar la validación; no son ubicaciones reales.
  const github='https://github.com/ejemplo/geomax/blob/main/docs/Manual%20de%20usuario.PDF'
  assert.equal(validateManualUrl(github),github)
  const raw='https://raw.githubusercontent.com/ejemplo/geomax/main/docs/manual.pdf'
  assert.equal(validateManualUrl(raw),raw)
  assert.equal(resolveManualUrl(github),github)
})
test('Rechaza enlaces inseguros, falsos o no PDF',()=>{
  for(const url of ['javascript:alert(1)','http://github.com/example/geo/blob/main/manual.pdf','https://github.com.ejemplo.invalid/manual.pdf','https://github.com/ejemplo/geomax','https://other.invalid/manual.pdf','https://user:pass@github.com/ejemplo/manual.pdf','https://github.com:444/manual.pdf']){
    assert.equal(validateManualUrl(url),'')
  }
  assert.equal(resolveManualUrl(''),'')
})
