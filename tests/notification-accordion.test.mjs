import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nextExpandedNotification} from '../src/utils/notification-accordion.js'
test('Abre una sola notificación y cierra la anterior',()=>{
  let expanded=null
  expanded=nextExpandedNotification(expanded,'aviso-1')
  assert.equal(expanded,'aviso-1')
  expanded=nextExpandedNotification(expanded,'aviso-2')
  assert.equal(expanded,'aviso-2')
  expanded=nextExpandedNotification(expanded,'aviso-2')
  assert.equal(expanded,null)
})
test('Alternar entre muchas notificaciones nunca acumula identificadores',()=>{
  let opened=null
  for(let i=0;i<3000;i++){
    opened=nextExpandedNotification(opened,'nota-'+i)
    assert.equal(opened,'nota-'+i)
  }
  assert.equal(nextExpandedNotification(opened,'nota-2999'),null)
})
test('Lista de bloques, filas sin altura fija y acordeón con espacio propio',()=>{
  const css=readFileSync(new URL('../src/styles/notification-center-v4.css',import.meta.url),'utf8')
  assert.match(css,/grid-template-rows:auto minmax\(0,1fr\)/)
  assert.match(css,/\.gmn4-list\{\s*display:block;min-height:0;height:auto;overflow-y:auto/)
  assert.match(css,/\.gmn4-card\{\s*display:block;[^}]+height:auto;max-height:none/)
  assert.match(css,/\.gmn4-detail\[hidden\]\{display:none!important\}/)
  const component=readFileSync(new URL('../src/components/Reservations/NotificationCenterPanel.jsx',import.meta.url),'utf8')
  assert.match(component,/expandedId===n\.id/)
  assert.match(component,/nextExpandedNotification\(current,id\)/)
  assert.match(component,/data-geomax-notifications="compact-v5"/)
  assert.match(component,/onOpen\(n\)/)
  assert.match(component,/notificationWhatsApp\(n,user\)/)
})

test('La tarjeta compacta no renderiza asunto, transición, fecha ni accesos',()=>{
  const component=readFileSync(new URL('../src/components/Reservations/NotificationCenterPanel.jsx',import.meta.url),'utf8')
  const css=readFileSync(new URL('../src/styles/notification-center-v4.css',import.meta.url),'utf8')
  assert.match(component,/isExpanded&&<strong className="gmn4-subject"/)
  assert.match(component,/isExpanded&&transition&&/)
  assert.match(component,/isExpanded&&<small>\{formatDate\(n.fecha\)\}/)
  assert.match(component,/isExpanded&&direct&&<div className="gmn4-actions gmn4-quick-actions"/)
  assert.match(component,/isExpanded&&<div className="gmn4-detail-content"/)
  assert.match(css,/\.gmn4-card:not\(\.gmn4-open\) \.gmn4-summary\{\s*min-height:46px;height:auto;max-height:none;[^}]*align-items:center/)
  assert.match(css,/\.gmn4-expand\{display:grid;place-items:center/)
})
