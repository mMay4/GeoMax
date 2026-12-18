const palette={disponible:'#4caf50',reservado:'#ffb800',vendido:'#f44336',pendiente:'#b8b9b6',verde:'#a8da3b',equipamiento:'#5299df',via:'#d2d7d1',protegida:'#a0b2aa'}
const polys=g=>!g?[]:g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
export class LotMap{
 constructor(canvas,onSelect,onNote){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');this.onSelect=onSelect;this.onNote=onNote
  this.zoom=1;this.pan=[0,0];this.features=[];this.selected='';this.position=null
  this.resize=new ResizeObserver(()=>this.draw());this.resize.observe(canvas)
  let start=null
  canvas.addEventListener('pointerdown',e=>{start={x:e.clientX,y:e.clientY,pan:[...this.pan],moved:false};canvas.setPointerCapture(e.pointerId)})
  canvas.addEventListener('pointermove',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.hypot(dx,dy)>4)start.moved=true;if(start.moved){this.pan=[start.pan[0]+dx,start.pan[1]+dy];this.draw()}})
  canvas.addEventListener('pointerup',e=>{if(start&&!start.moved){const box=canvas.getBoundingClientRect();this.pick(e.clientX-box.left,e.clientY-box.top)}start=null})
  canvas.addEventListener('pointercancel',()=>{start=null})
  canvas.addEventListener('wheel',e=>{e.preventDefault();this.changeZoom(e.deltaY<0?1.2:1/1.2)},{passive:false})
 }
 setData(urban,lots,areas,reset=false){this.urban=urban;this.features=lots;this.areas=areas;if(reset)this.fit();else this.draw()}
 select(id){this.selected=id;this.draw()}
 changeZoom(factor){this.zoom=Math.min(24,Math.max(.5,this.zoom*factor));this.draw()}
 fit(){this.zoom=1;this.pan=[0,0];this.draw()}
 setPosition(position){this.position=position;this.draw()}
 draw(){
  const c=this.canvas,ctx=this.ctx,w=c.clientWidth,h=c.clientHeight;if(!w||!h)return
  const dpr=Math.min(3,window.devicePixelRatio||1)
  if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h)
  const items=[this.urban,...(this.areas||[]),...this.features].filter(Boolean)
  const coordinates=items.flatMap(f=>polys(f.geometry).flat(2))
  this.hit=[]
  if(!coordinates.length){ctx.fillStyle='#526b5b';ctx.font='14px system-ui';ctx.textAlign='center';ctx.fillText('No hay coordenadas disponibles en esta copia.',w/2,h/2);return}
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const [x,y] of coordinates){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2,cf=Math.cos(cy*Math.PI/180)||1
  const scale=Math.min((w-38)/Math.max((maxX-minX)*cf,0.000001),(h-38)/Math.max(maxY-minY,0.000001))*this.zoom
  const project=([x,y])=>[w/2+(x-cx)*cf*scale+this.pan[0],h/2-(y-cy)*scale+this.pan[1]]
  const pathFor=g=>{const path=new Path2D();for(const poly of polys(g)){for(const ring of poly){ring.forEach((p,i)=>{const [x,y]=project(p);i?path.lineTo(x,y):path.moveTo(x,y)});path.closePath()}}return path}
  if(this.urban?.geometry){const p=pathFor(this.urban.geometry);ctx.fillStyle='#dfe9dd';ctx.fill(p,'evenodd');ctx.strokeStyle='#608c68';ctx.lineWidth=2;ctx.stroke(p)}
  const paint=(f,kind,selected=false,clickable=false)=>{if(!f.geometry)return;const p=pathFor(f.geometry);ctx.fillStyle=palette[kind]||palette.pendiente;ctx.fill(p,'evenodd');ctx.strokeStyle=selected?'#a74800':'#ffffff';ctx.lineWidth=selected?3:1.2;ctx.stroke(p);if(clickable)this.hit.push({path:p,id:f.id});if(clickable){const ring=polys(f.geometry)[0]?.[0];if(ring?.length){const xy=ring.map(project);let min=Infinity,max=-Infinity,top=Infinity,bottom=-Infinity;for(const [x,y] of xy){min=Math.min(min,x);max=Math.max(max,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}if((max-min)>28&&(bottom-top)>15){ctx.fillStyle='#183a29';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 11px system-ui';ctx.fillText(f.codigo||'',(min+max)/2,(top+bottom)/2,Math.max(10,max-min-4))}}}}
  for(const a of this.areas||[])paint(a,a.kind)
  for(const l of this.features)paint(l,l.kind||l.estado,l.id===this.selected,true)
  if(this.position){const [x,y]=project(this.position);if(x>=0&&x<=w&&y>=0&&y<=h){ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle='#216bc2';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()}}
  ctx.fillStyle='#183a29';ctx.textAlign='left';ctx.textBaseline='top';ctx.font='bold 12px system-ui';ctx.fillText('↑ N',10,10)
 }
 pick(x,y){const dpr=Math.min(3,window.devicePixelRatio||1);for(let i=this.hit.length-1;i>=0;i--){const item=this.hit[i];if(this.ctx.isPointInPath(item.path,x*dpr,y*dpr,'evenodd')){this.onSelect(item.id);return}}}
}
