/** Cotizaciones: impresión aislada, con membrete en zonas reservadas. */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const asset=(base,name)=>esc(new URL(`assets/imagenes/${name}`,base).href)

export function buildQuotePrintHtml(baseUrl){
  const header=asset(baseUrl,'reporte-encabezado-2026.png')
  const footer=asset(baseUrl,'reporte-pie-2026.png')
  return `<!doctype html><html lang="es"><head><meta charset="UTF-8"><title>GeoMax — Cotización de lote</title><style>
  @page{size:letter portrait;margin:5mm}
  *{box-sizing:border-box}html,body{margin:0;padding:0;color:#171717;background:#fff}body{font:8pt/1.28 Poppins,Arial,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  .sheet{width:205.9mm;height:268mm;display:grid;grid-template-rows:35mm minmax(0,1fr) 10.3mm;gap:3mm;break-after:page;page-break-after:always;margin:0;padding:0}
  .sheet:last-child{break-after:auto;page-break-after:auto}
  .quote-header,.quote-footer{display:flex;align-items:center;justify-content:center;min-width:0;min-height:0}
  .quote-header img,.quote-footer img{display:block;width:100%;height:100%;object-fit:contain}
  .quote-content{min-width:0;min-height:0;display:flow-root;padding:0 7mm;overflow-wrap:anywhere}
  h1{font-size:11pt;line-height:1.2;margin:0 0 3mm;text-align:center;font-weight:700}
  .quote-block{display:flow-root;margin:0 0 1.4mm;break-inside:avoid-page}
  .gm-quote-sheet__map{margin:0 auto 1.5mm;padding:0;max-width:145mm;width:100%}
  .gm-quote-sheet__map img,.gm-quote-sheet__map svg{display:block;width:100%;height:55mm;object-fit:contain}
  .gm-quote-sheet__map-empty{padding:3mm;border:.5pt solid #aaa;color:#555;text-align:center;margin:0 0 1mm}
  .gm-template-quote__section{font-size:8.7pt;font-weight:700;line-height:1.25;margin:0 0 1mm;break-after:avoid-page}
  .gm-template-quote__table{width:100%;table-layout:fixed;border-collapse:collapse;margin:0;font-size:7.7pt;line-height:1.25}
  .gm-template-quote__table th,.gm-template-quote__table td{border-top:.55pt solid #999;border-bottom:.55pt solid #999;padding:1mm 1.2mm;text-align:left;vertical-align:middle;overflow-wrap:anywhere}
  .gm-template-quote__table th{width:21%;font-weight:700}.gm-template-quote__table td{width:29%;font-weight:400}
  .gm-template-quote__table tr{break-inside:avoid-page}
  .gm-template-quote__client,.gm-template-quote__observations,.gm-template-quote__location{font-size:7.8pt;line-height:1.3;margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
  a{color:#28634c;text-decoration:underline;overflow-wrap:anywhere}
  </style></head><body><template id="quote-page"><section class="sheet"><header class="quote-header"><img src="${header}" alt="MAX Inversiones"></header><main class="quote-content"></main><footer class="quote-footer"><img src="${footer}" alt="Siempre ahí para ti"></footer></section></template><div id="pages"></div></body></html>`
}

/** Copia los valores ya renderizados desde la cotización histórica, sin recalcularlos. */
export function paginateQuote(doc,source){
  const pages=doc.getElementById('pages'),template=doc.getElementById('quote-page')
  pages.replaceChildren();let content
  const newPage=()=>{
    const sheet=template.content.firstElementChild.cloneNode(true);pages.append(sheet)
    content=sheet.querySelector('.quote-content')
    const h=doc.createElement('h1');h.textContent='GEOMAX — COTIZACIÓN DE LOTE'+(pages.children.length>1?' (continuación)':'');content.append(h)
  }
  const fits=()=>content.scrollHeight<=content.clientHeight&&Array.from(content.children).every(el=>el.getBoundingClientRect().bottom<=content.getBoundingClientRect().bottom-2)
  const block=()=>{const b=doc.createElement('div');b.className='quote-block';return b}
  const append=(b)=>{
    content.append(b)
    if(fits())return true
    b.remove();return false
  }
  const copy=node=>{
    const clone=doc.importNode(node,true)
    // Preserve a fully qualified HTTP(S) link in the print document, not a JS handler.
    for(const link of clone.querySelectorAll('a[href]')){
      const href=link.getAttribute('href')
      if(/^https:\/\//i.test(href)){link.setAttribute('href',new URL(href).href);link.removeAttribute('target')}
    }
    return clone
  }
  const nodes=Array.from(source.children)
  newPage()
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i],b=block();b.append(copy(n))
    if(n.matches('h2')&&nodes[i+1]?.matches('table'))b.append(copy(nodes[++i]))
    if(append(b))continue
    // Evitar que el título de una sección quede separado de sus valores.
    if(content.children.length>1)newPage()
    if(append(b))continue
    // Observaciones excepcionalmente largas: conservar todo el texto en varias páginas.
    if(n.matches('.gm-template-quote__observations')){
      let remaining=n.textContent||''
      while(remaining.length){
        const part=block(),p=doc.createElement('p');p.className=n.className;part.append(p);content.append(part)
        let lo=1,hi=remaining.length,best=0
        while(lo<=hi){const mid=Math.floor((lo+hi)/2);p.textContent=remaining.slice(0,mid);if(fits()){best=mid;lo=mid+1}else hi=mid-1}
        if(!best){part.remove();throw new Error('No hay espacio suficiente para imprimir las observaciones.')}
        if(best<remaining.length){const space=remaining.lastIndexOf(' ',best-1);if(space>best/2)best=space+1}
        p.textContent=remaining.slice(0,best);remaining=remaining.slice(best)
        if(remaining.length)newPage()
      }
      continue
    }
    throw new Error('Una sección de la cotización excede el tamaño de la hoja. Revise sus datos antes de imprimir.')
  }
  return pages.children.length
}

export async function printQuote(source,{baseUrl}){
  const frame=document.createElement('iframe');frame.title='Cotización para impresión';frame.setAttribute('aria-hidden','true')
  Object.assign(frame.style,{position:'fixed',width:'205.9mm',height:'268mm',left:'-10000px',top:'0',border:'0'})
  try{
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No se pudo preparar la impresión.')),20000);frame.onload=()=>{clearTimeout(timer);resolve()};frame.onerror=()=>{clearTimeout(timer);reject(new Error('No se pudo cargar la cotización.'))};frame.srcdoc=buildQuotePrintHtml(baseUrl);document.body.appendChild(frame)})
    const doc=frame.contentDocument,win=frame.contentWindow;if(!doc||!win)throw new Error('El navegador no permite abrir la cotización.')
    const font=doc.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap'
    await new Promise(resolve=>{const timer=setTimeout(()=>{font.remove();resolve()},2500);const finish=()=>{clearTimeout(timer);resolve()};font.onload=async()=>{try{await Promise.all([doc.fonts.load('400 8pt Poppins'),doc.fonts.load('700 11pt Poppins')])}catch{}finally{finish()}};font.onerror=()=>{font.remove();finish()};doc.head.append(font)})
    paginateQuote(doc,source)
    const images=Array.from(doc.images)
    await Promise.all(images.map(async img=>{
      let timer
      try{await Promise.race([img.decode(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de espera agotado')),6000)})])}
      catch{if(img.closest('.quote-header,.quote-footer'))throw new Error('No se pudo cargar el membrete corporativo. Compruebe los archivos de la actualización de reportes.');const note=doc.createElement('div');note.className='gm-quote-sheet__map-empty';note.textContent='Vista satelital no disponible. Consulte el enlace de ubicación.';img.replaceWith(note)}
      finally{clearTimeout(timer)}
    }))
    win.addEventListener('afterprint',()=>setTimeout(()=>frame.remove(),1000),{once:true});win.focus();win.print();setTimeout(()=>frame.remove(),300000)
  }catch(error){frame.remove();throw error}
}
