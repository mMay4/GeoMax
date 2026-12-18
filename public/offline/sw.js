// Solo archivos propios del modo campo. Nunca interceptar API, tokens, Mapbox ni páginas de GeoMax.
const CACHE='geomax-offline-static-v1'
const FILES=['index.html','styles.css','app.js','storage.js','model.js','map.js','quoteTerms.js','commercial.js','financing.js','manifest.webmanifest','icon-192.png','icon-512.png'].map(x=>new URL(x,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE)
  await cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))
  await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('geomax-offline-static-')&&name!==CACHE)await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return
  const url=new URL(e.request.url)
  if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return
  const target=url.pathname===new URL(self.registration.scope).pathname?FILES[0]:url.origin+url.pathname
  if(!FILES.includes(target))return
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    // Usar el conjunto de archivos de esta versión, evitando una mezcla de código durante despliegues.
    const saved=await cache.match(target)
    return saved||fetch(e.request)
  })())
})
