// Inicia la API correcta antes de abrir Vite. No mata procesos ajenos.
import '../server/config.mjs'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { QUOTE_TERMS_VERSION } from '../src/utils/quoteTerms.js'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const port=Number(process.env.GEOMAX_API_PORT||3001)
const webPort=5173
const instance=randomUUID()
const children=[]
let stopping=false
function stop(code=0){
 if(stopping)return
 stopping=true
 for(const c of children)if(c.pid&&!c.killed)c.kill()
 process.exitCode=code
}
process.on('SIGINT',()=>stop())
process.on('SIGTERM',()=>stop())
function assertFree(port){return new Promise((resolve,reject)=>{
 const s=net.createServer()
 s.once('error',e=>reject(new Error(`Puerto ${port} no disponible (${e.code}). Cierra la instancia anterior de GeoMax. No se inició otra API.`)))
 s.listen(port,'127.0.0.1',()=>s.close(resolve))
})}
function run(label,relative,args=[]){
 const c=spawn(process.execPath,[path.join(root,relative),...args],{cwd:root,stdio:'inherit',windowsHide:true,shell:false,env:{...process.env,GEOMAX_API_PORT:String(port),GEOMAX_DEV_INSTANCE:instance}})
 children.push(c)
 c.on('error',e=>{console.error(`${label}: ${e.message}`);stop(1)})
 c.on('exit',code=>{if(!stopping){console.error(`${label} finalizó (${code}).`);stop(code||1)}})
 return c
}
async function main(){
 if(!Number.isInteger(port)||port<1||port>65535||port===webPort)throw Error('GEOMAX_API_PORT inválido o igual al puerto web 5173.')
 await assertFree(port);await assertFree(webPort)
 console.log(`Proyecto: ${root}\nAPI esperada: http://127.0.0.1:${port}`)
 run('API','server/index.mjs')
 for(let n=0;n<120&&!stopping;n++){
  let health
  try{const r=await fetch(`http://127.0.0.1:${port}/api/health`,{signal:AbortSignal.timeout(1000)});if(r.ok)health=await r.json()}catch{}
  if(health){
   if(health.service!=='GeoMax'||health.devInstance!==instance||health.quoteTermsVersion!==QUOTE_TERMS_VERSION||health.negotiatedQuotes!==true)throw Error('La API del puerto indicado no corresponde a esta versión de GeoMax. Cierra el proceso anterior.')
   console.log('API verificada: cotizaciones negociadas habilitadas. Abre http://localhost:5173')
   run('Frontend','node_modules/vite/bin/vite.js',['--port',String(webPort),'--strictPort']);return
  }
  await new Promise(r=>setTimeout(r,500))
 }
 if(!stopping)throw Error('La API no respondió a tiempo. Revisa los errores del servidor.')
}
main().catch(e=>{console.error('[GeoMax]',e.message);stop(1)})
