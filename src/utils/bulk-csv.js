// CSV UTF-8 compatible con Excel. No interpreta fórmulas.
const escapeCell=value=>{let v=String(value??'');if(/^[\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
export function encodeBulkCsv(columns,rows){return '\uFEFF'+[columns,...rows.map(r=>columns.map(k=>r[k]))].map(r=>r.map(escapeCell).join(';')).join('\r\n')}
export function parseBulkCsv(raw){
 const text=raw.replace(/^\uFEFF/,'');const delimiter=text.split(/\r?\n/,1)[0].includes(';')?';':','
 const records=[];let row=[],cell='',quoted=false,closed=false
 const push=()=>{row.push(cell);cell='';closed=false};const line=()=>{push();if(row.some(x=>x.trim()))records.push(row);row=[]}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else{quoted=false;closed=true}}else cell+=c;continue}
 if(c==='"'){if(cell||closed)throw Error('Comillas CSV no válidas.');quoted=true;continue}
 if(c===delimiter){push();continue}if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue}if(closed)throw Error('Contenido inesperado después de una celda entre comillas.');cell+=c}
 if(quoted)throw Error('El archivo contiene comillas sin cerrar.');if(cell||row.length||closed)line()
 const headers=(records.shift()||[]).map(v=>v.trim());if(!headers.length||new Set(headers).size!==headers.length||!headers.includes('manzano')||!['codigo','lote'].some(k=>headers.includes(k))||!['nombre','apellido','ci','numero','numeroRef','nuevo_estado'].some(k=>headers.includes(k)))throw Error('Encabezados incorrectos. Usa manzano, codigo o lote y al menos un campo editable; incluye urbanizacion si importas todas.')
 if(records.length>3000)throw Error('Máximo 3000 filas por archivo.')
 return records.map((r,i)=>{if(r.length!==headers.length)throw Error(`Fila ${i+2}: cantidad de columnas incorrecta.`);return Object.fromEntries(headers.map((k,j)=>[k,r[j].replace(/^'(?=\s*[=+@-])/,'')]))})
}
