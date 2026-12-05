/** Reportes: paginación explícita, sin encabezados ni pies flotantes. */
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
const text=value=>escapeHtml(value===null||value===undefined||value===''?'—':value)
const asset=(base,name)=>escapeHtml(new URL(`assets/imagenes/${name}`,base).href)
const table=rows=>`<table><colgroup><col style="width:14%"><col style="width:15%"><col style="width:21%"><col style="width:20%"><col style="width:30%"></colgroup><thead><tr><th>Lote</th><th>Manzano</th><th>Superficie</th><th>Estado</th><th>Propietario</th></tr></thead><tbody>${rows.length?rows.map(row=>`<tr><td>${text(row.codigo)}</td><td>${text(row.manzano)}</td><td>${row.superficie==null||row.superficie===''?'—':`${text(row.superficie)} m²`}</td><td>${text(row.estado)}</td><td>${text(row.propietario)}</td></tr>`).join(''):'<tr><td colspan="5">No se encontraron lotes para los filtros seleccionados.</td></tr>'}</tbody></table>`

export function buildReportHtml({urbanization,status,date,groups=[],restricted=false,baseUrl}){
  const header=asset(baseUrl,'reporte-encabezado-2026.png'),footer=asset(baseUrl,'reporte-pie-2026.png')
  return `<!doctype html><html lang="es"><head><meta charset="UTF-8"><title>GeoMax — Reporte general de lotes</title><style>
  @page{size:letter portrait;margin:5mm}
  *{box-sizing:border-box}html,body{margin:0;padding:0;color:#111;background:white}body{font:8.2pt/1.3 Poppins,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .sheet{width:205.9mm;height:268mm;display:grid;grid-template-rows:35mm minmax(0,1fr) 10.3mm;gap:3mm;break-after:page;page-break-after:always;margin:0;padding:0}
  .sheet:last-child{break-after:auto;page-break-after:auto}
  .report-header,.report-footer{display:flex;align-items:center;justify-content:center;min-width:0;min-height:0}
  .report-header img,.report-footer img{display:block;width:100%;height:100%;object-fit:contain}
  .report-content{min-height:0;min-width:0;padding:0 7mm;display:flow-root}
  h1{text-align:center;font-size:12pt;line-height:1.2;margin:0 0 4mm;font-weight:700}
  .metadata{font-size:8.3pt;margin:0 0 3mm}.metadata p{margin:0;line-height:1.4;overflow-wrap:anywhere}
  h2{font-size:10pt;margin:0 0 2mm}h3{font-size:8.5pt;margin:2mm 0 1.3mm;overflow-wrap:anywhere}
  table{width:100%;border-collapse:collapse;table-layout:fixed;margin:0 0 2mm}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}
  th,td{border:.65pt solid #222;text-align:center;padding:1.35mm 1mm;vertical-align:middle;font-size:7.7pt;line-height:1.25;overflow-wrap:anywhere}th{font-weight:700;background:#f5f5f5}td{font-weight:400}
  .note{font-size:7pt;line-height:1.3;margin:1.5mm 0;overflow-wrap:anywhere}.continuation{font-size:10pt;text-align:center;margin:0 0 2mm;font-weight:700}
  #source{display:none}
  </style></head><body>
  <template id="page-template"><section class="sheet"><header class="report-header"><img src="${header}" alt="MAX Inversiones"></header><main class="report-content"></main><footer class="report-footer"><img src="${footer}" alt="Siempre ahí para ti"></footer></section></template>
  <div id="source"><div class="intro"><h1>GEOMAX — REPORTE GENERAL DE LOTES</h1><div class="metadata"><p>Urbanización: ${text(urbanization)}</p><p>Ubicación: Sucre, Chuquisaca, Bolivia</p><p>Fecha de emisión: ${text(date)}</p><p>Tipo de reporte: General de lotes</p>${status?`<p>Estado filtrado: ${text(status)}</p>`:''}</div><h2>1. Detalle general de lotes</h2></div>
  ${groups.length?groups.map(group=>`<section class="group"><h3>${text(group.nombre)}</h3>${table(group.rows||[])}</section>`).join(''):`<section class="group">${table([])}</section>`}
  ${groups.some(g=>g.rows.some(r=>r.reservado))?'<p class="note">En los lotes reservados, la columna Propietario identifica al titular de la reserva, no una transferencia de propiedad.</p>':''}${restricted?'<p class="note">Los datos personales de los titulares están restringidos a usuarios autorizados.</p>':''}</div><div id="pages"></div></body></html>`
}

/** Cada hoja reserva espacio real al membrete. Se mide la altura de cada fila
 * con la fuente definitiva, en lugar de estimar una cantidad fija de filas. */
export function paginateReport(doc){
  const source=doc.getElementById('source'),pages=doc.getElementById('pages'),template=doc.getElementById('page-template')
  pages.replaceChildren()
  let content
  const newPage=()=>{
    const sheet=template.content.firstElementChild.cloneNode(true)
    pages.append(sheet);content=sheet.querySelector('.report-content')
    if(pages.children.length===1)content.append(source.querySelector('.intro').cloneNode(true))
    else{const title=doc.createElement('div');title.className='continuation';title.textContent='GEOMAX — REPORTE GENERAL DE LOTES (continuación)';content.append(title)}
  }
  // Reserve 2 px to avoid rounding differences between screen and print.
  const fits=()=>content.scrollHeight<=content.clientHeight && Array.from(content.children).every(el=>el.getBoundingClientRect().bottom<=content.getBoundingClientRect().bottom-2)
  newPage()
  for(const group of source.querySelectorAll('.group')){
    const original=group.querySelector('table'),heading=group.querySelector('h3')
    const rows=Array.from(original.tBodies[0].rows)
    let block,body,count
    const startGroup=continued=>{
      block=doc.createElement('section');block.className='group'
      if(heading){const h=heading.cloneNode(true);if(continued)h.textContent+=' (continuación)';block.append(h)}
      const t=original.cloneNode(true);body=t.tBodies[0];body.replaceChildren();block.append(t);content.append(block);count=0
    }
    startGroup(false)
    for(let i=0;i<rows.length;i++){
      const row=rows[i].cloneNode(true);body.append(row)
      if(!fits()){
        row.remove();if(count===0)block.remove()
        newPage();startGroup(i>0);body.append(row)
        if(!fits())throw new Error('Una fila del reporte excede la altura de una página. Revise los datos del lote.')
      }
      count++
    }
  }
  for(const note of source.querySelectorAll('.note')){
    const copy=note.cloneNode(true);content.append(copy)
    if(!fits()){copy.remove();newPage();content.append(copy);if(!fits())throw new Error('El texto del reporte excede la altura de una página.')}
  }
  return pages.children.length
}

export async function printReport(options){
  const frame=document.createElement('iframe');frame.title='Reporte de lotes para impresión';frame.setAttribute('aria-hidden','true')
  Object.assign(frame.style,{position:'fixed',width:'205.9mm',height:'268mm',left:'-10000px',top:'0',border:'0'})
  try{
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('No se pudo preparar la impresión.')),20000);frame.onload=()=>{clearTimeout(timer);resolve()};frame.onerror=()=>{clearTimeout(timer);reject(new Error('No se pudo cargar el reporte.'))};frame.srcdoc=buildReportHtml(options);document.body.appendChild(frame)})
    const doc=frame.contentDocument,win=frame.contentWindow;if(!doc||!win)throw new Error('El navegador no permite abrir el reporte.')
    const font=doc.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap'
    await new Promise(resolve=>{const timer=setTimeout(()=>{font.remove();resolve()},2500);const finish=()=>{clearTimeout(timer);resolve()};font.onload=async()=>{try{await Promise.all([doc.fonts.load('400 8.2pt Poppins'),doc.fonts.load('700 12pt Poppins')])}finally{finish()}};font.onerror=()=>{font.remove();finish()};doc.head.append(font)})
    paginateReport(doc)
    await Promise.all(Array.from(doc.images,img=>img.decode()))
    win.addEventListener('afterprint',()=>setTimeout(()=>frame.remove(),1000),{once:true});win.focus();win.print();setTimeout(()=>frame.remove(),300000)
  }catch(error){frame.remove();throw error}
}
