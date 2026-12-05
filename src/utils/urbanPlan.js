// Contrato GeoJSON para importación en lote. No se importan datos personales ni precios del archivo.
const normalize=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[\s-]+/g,'_')
const pick=(p,keys)=>keys.map(k=>p[k]).find(v=>v!==undefined&&v!==null&&v!=='')
const types={urbanizacion:'perimetro',perimetro:'perimetro',limite:'perimetro',lote:'lote',predio:'lote',area_verde:'area_verde',verde:'area_verde',area_equipamiento:'area_equipamiento',equipamiento:'area_equipamiento',via:'via',vias:'via',calle:'via',calles:'via'}
const equal=(a,b)=>a[0]===b[0]&&a[1]===b[1]
export function polygon(g){
 if(g?.type!=='Polygon'||!Array.isArray(g.coordinates)||!g.coordinates.length||g.coordinates.length>10)throw Error('Se requiere un Polygon GeoJSON.')
 for(const ring of g.coordinates){
  if(!Array.isArray(ring)||ring.length<4||ring.length>1500||!ring.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90)||!equal(ring[0],ring.at(-1))||new Set(ring.slice(0,-1).map(p=>p.slice(0,2).join(','))).size<3)throw Error('Polígono inválido: verifica cierre y coordenadas WGS 84 [longitud, latitud].')
  const [x,y]=ring[0];let area=0;for(let i=1;i<ring.length;i++)area+=(ring[i-1][0]-x)*(ring[i][1]-y)-(ring[i][0]-x)*(ring[i-1][1]-y)
  if(Math.abs(area)<1e-16)throw Error('Polígono sin superficie.')
 }
 return {type:'Polygon',coordinates:g.coordinates.map(r=>r.map(p=>p.slice(0,2)))}
}
export function parseUrbanPlan(data){
 const features=data?.type==='FeatureCollection'?data.features:data?.type==='Feature'?[data]:[{type:'Feature',geometry:data,properties:{}}]
 if(!Array.isArray(features)||!features.length||features.length>1000)throw Error('El archivo debe contener de 1 a 1000 polígonos.')
 if(data.crs&&!/4326|CRS84/i.test(JSON.stringify(data.crs)))throw Error('Exporta el archivo a EPSG:4326 (WGS 84).')
 const result={perimetro:null,lotes:[],areas:[]},codes=new Set()
 features.forEach((f,i)=>{
  try{
   if(f?.type!=='Feature')throw Error('Objeto GeoJSON no válido.')
   const p=f.properties||{},g=polygon(f.geometry)
   const raw=pick(p,['tipo_predio','tipo','clase','categoria'])
   const kind=types[normalize(raw)]||(!raw&&features.length===1?'perimetro':null)
   if(!kind)throw Error('Indica tipo: perimetro, lote, area_verde, area_equipamiento o via.')
   if(kind==='perimetro'){
    if(result.perimetro)throw Error('Solo se permite un perímetro general.')
    result.perimetro=g;return
   }
   const rawSurface=pick(p,['superficie_m2','superficie','area_m2','metros_cuadrados','superficie_plano_m2','area'])
   const surface=rawSurface==null?null:Number(String(rawSurface).replace(',','.'))
   if(rawSurface!=null&&(!Number.isFinite(surface)||surface<=0||surface>1e9))throw Error('Superficie no válida.')
   if(kind==='lote'){
    const block=String(pick(p,['manzano','manzana','bloque'])??'').trim(),num=String(pick(p,['lote_numero','numero_lote','nro_lote','lote','codigo','numero'])??'').trim()
    if(!block||block.length>60||!num||num.length>60||surface===null)throw Error('El lote requiere manzano, número/código y superficie_m2 oficial.')
    const code=num.toLowerCase().startsWith(block.toLowerCase()+'-')?num:`${block}-${num}`
    if(codes.has(code.toLowerCase()))throw Error('Código duplicado: '+code)
    codes.add(code.toLowerCase())
    result.lotes.push({geometry:g,properties:{codigo:code,manzano:block,superficie_m2:surface}})
   }else result.areas.push({geometry:g,properties:{tipo:kind,nombre:kind==='area_verde'?'Área verde':kind==='area_equipamiento'?'Área de equipamiento':'Vía',superficie_plano_m2:surface,solo_lectura:true,comercializable:false}})
  }catch(e){throw Error(`Elemento ${i+1}: ${e.message}`)}
 })
 return result
}
export function validLocation(lat,lon){
 if(String(lat??'').trim()===''||String(lon??'').trim()==='')throw Error('Indica latitud y longitud juntas.')
 const a=Number(lat),b=Number(lon)
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a)>90||Math.abs(b)>180)throw Error('Coordenadas inválidas.')
 return [b,a]
}

export function validatePlanBounds(plan,perimeter){
 const ring=perimeter.coordinates[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),tol=0.000001
 const w=Math.min(...xs)-tol,e=Math.max(...xs)+tol,s=Math.min(...ys)-tol,n=Math.max(...ys)+tol
 for(const f of [...plan.lotes,...plan.areas])if(f.geometry.coordinates.some(r=>r.some(([x,y])=>x<w||x>e||y<s||y>n)))throw Error(`El elemento ${f.properties.codigo||f.properties.nombre} queda fuera de la extensión del perímetro.`)
}
