// Copia cifrada en IndexedDB. La contraseña de GeoMax y el token nunca se almacenan aquí.
const DB='geomax-modo-campo-v1', STORE='vault', KEY='local'
async function database(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB,1)
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE)
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
async function action(mode,callback){
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode), req=callback(tx.objectStore(STORE))
    let result
    req.onsuccess=()=>{result=req.result}
    tx.oncomplete=()=>{db.close();resolve(result)}
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||req.error||Error('No se pudo acceder a los datos locales.'))}
  })
}
export const loadVault=()=>action('readonly',s=>s.get(KEY))
export async function storeVault(v,expected){
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),get=store.get(KEY)
    let conflict=false
    get.onsuccess=()=>{
      if((get.result?.revision??null)!==expected){conflict=true;tx.abort();return}
      store.put(v,KEY)
    }
    tx.oncomplete=()=>{db.close();resolve()}
    tx.onerror=tx.onabort=()=>{db.close();reject(conflict?Error('La copia cambió en otra pestaña. Recarga la página y vuelve a desbloquearla.'):tx.error||Error('No fue posible guardar.'))}
  })
}
export const clearVault=()=>action('readwrite',s=>s.delete(KEY))
const enc=new TextEncoder(),dec=new TextDecoder()
export async function deriveKey(pass,salt){
  const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:300000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function encryptVault(data,key,salt){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(data)))
  return {schema:1,revision:crypto.randomUUID(),salt,iv,ciphertext}
}
export async function decryptVault(v,key){
  if(v.schema!==1)throw Error('Versión local no compatible.')
  const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},key,v.ciphertext)
  return JSON.parse(dec.decode(plaintext))
}
