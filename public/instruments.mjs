import {train,school,campus,levelOf,floorGuide} from './arena.mjs'
import {lootFor} from './distribution.mjs'
import {part,gunFor,quickSlots} from './loadout.mjs'
import {blocks,towers,clamp,stairs,cars,halfWidth as X,halfDepth as Z} from './world.mjs'
import {has} from './arsenal.mjs'
const $=k=>document.getElementById(k)
const tau=Math.PI*2
const silhouettes=[
 'M1 7h10l1-1h5V4h-2V2h11v2h-3v2h12v1h17V6h4v3H41v1H28l1 6h-4l-1-6h-3l-2 5h-3l1-5h-5L1 13z',
 'M2 7h12l2-2h3V2h7v3h15v1h8v3h-8v1H30l2 6h-5l-2-6h-5l-2 5h-4l1-6H8l-6 4z',
 'M17 4h3V2h3v2h16v-1h3v1h2v5H31l-2 3h-4l-1 4h-7l3-7h-3zM26 9l-1 2h3l1-2z',
 'M4 6h15V4h2v2h38l-7 4-31 1v3h-2v-3H4z',
 'M1 6h12l3-2h20v1h12v2h12v2H44v1H30l2 6h-6l-2-6h-5l-1 6h-5l2-7-7 1-7 3z',
 'M1 7h10l6-2h22V4h23v2H40v1h13v2H39v2H27v5h-8v-6l-4 1-3 5H8l2-6-9 4z',
 'M1 8h9l4-2h4V5h-3V2h14v3h-4v1h8v1h25V6h4v3H36v2H24v4h-4v-4h-3l-2 5h-3l1-6-12 4z',
 'M1 5h8l3 2h4V4h12v2h17v1h15V6h3v3h-9l3 7h-2l-4-7h-8v2H32v6h-9v-6h-5l-2 5h-4l2-6H8l-7 3z',
 'M8 6h9V4h4V2h9v2h11v3h9v3H39l-2 4h-3l1-4h-6l2 7h-5l-2-7h-4l-3 5h-4l2-6H9z',
 'M1 5h9l4 2h4V4h4V2h8v2h15l2-2h2v4h10V5h4v4H48l-5 2H32l1 6h-7l-2-6h-5l-2 5h-5l2-6H9l-8 4zM3 7v4l6-2V7z',
 'M1 8l10-1 5 1 5-3h13V4h25V3h2v5H39v2H26l-3 2h-5l-4-2-12 5zM19 9v2h3l2-2z',
 'M15 3l5 1 2-2h9v1h16V2h2v5H32v2h-2l-2 3h-5l-3 4h-7l4-7v-3zM24 9v2h3l1-2zM34 4v1h4V4zM40 4v1h4V4z']
export const icon=i=>'<svg viewBox="0 0 64 18" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+silhouettes[i]+'"/></svg>'
const put=(el,str)=>{if(el.textContent!==String(str))el.textContent=str}
const compassNames=['N','NE','E','SE','S','SW','W','NW']
export function instruments(L){
 const map=$('map'),ctx=map.getContext('2d'),bg=document.createElement('canvas')
 const baseHeight=map.height,padding=school?2:10,fullHeight=Math.round(map.width*(Z+padding)/(X+padding))
 // Draw the same wall, doorway and atrium outlines used by the server.
 const plans=school?Array.from({length:4},(_,f)=>{
  const c=document.createElement('canvas'),a=c.getContext('2d'),{parts,rooms}=campus.campusPlan()
  c.width=X*40;c.height=Z*40;a.scale(20,20);a.translate(X,Z)
  a.fillStyle='#243842';a.fillRect(-X,-Z,X*2,Z*2)
  if(f){a.fillStyle='#0e1a21';a.fillRect(-7.38,-8.67,14.76,5.18)}
  for(const r of rooms)if(r.f===f){
   a.fillStyle=r.kind==='office'?'#395459':r.kind==='studio'?'#52545b':'#3c505d'
   a.fillRect(r.x-r.width/2,1,r.width,10)
  }
  for(const b of parts)if(b.y-b.h*.5<=f*4+1.1&&b.y+b.h*.5>f*4+.32&&['wall','rail','furniture'].includes(b.tag)){
   a.fillStyle=b.tag==='furniture'?'#63737a':b.tag==='rail'?'#e1b265':'#adbec3'
   a.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
  }
  a.textAlign='center';a.textBaseline='middle';a.lineJoin='round';a.lineWidth=.25;a.strokeStyle='#1c2b33'
  for(const r of rooms)if(r.f===f){
   const name=r.kind==='class'?String(f*3+2+r.x/12):r.kind==='studio'?'A'+(2+r.x/12):L(r.name.replace('办公室','办'),'OFFICE')
   a.font='bold '+(r.kind==='office'?.91:1.38)+'px Segoe UI,Microsoft YaHei,sans-serif'
   a.fillStyle='#e3ebeb';a.strokeText(name,r.x,5.7);a.fillText(name,r.x,5.7)
  }
  for(const x of [-22,22]){
   a.fillStyle='#87603e';a.fillRect(x-3.75,-10.65,7.5,7)
   for(let i=0;i<7;i++){a.fillStyle='#ffe4ae';a.fillRect(x-2.42+i*.26,-5-i*.61,3.32,.22)}
  }
  a.fillStyle='#ffd68e';a.font='bold 1.1px Segoe UI';a.fillText((f+1)+'F',0,-6.1)
  return c
 }):null
 if(train){
  bg.width=X*40;bg.height=Z*40
  const g=bg.getContext('2d')
  g.scale(20,20);g.translate(X,Z)
  g.fillStyle='#122733';g.fillRect(-X,-Z,X*2,Z*2)
  for(let i=-2;i<=2;i++){
   g.fillStyle=i%2?'#455b68':'#48515b';g.fillRect(-2.6,i*18.4-9,5.2,18)
   g.strokeStyle='#aab9bd';g.lineWidth=.08;g.strokeRect(-2.6,i*18.4-9,5.2,18)
  }
  for(const side of [-1,1])for(const [x,z] of [[1.51,30],[-1.51,7]]){
   g.fillStyle='#ffc264'
   for(let j=-5;j<=5;j++)g.fillRect(side*x-.55,side*z+j*.42,1.1,.17)
  }
 }else if(!school){
 bg.width=10*X;bg.height=10*Z
 let g=bg.getContext('2d')
 g.scale(5,5);g.translate(X,Z)
 g.fillStyle='#18232b';g.fillRect(-X,-Z,2*X,2*Z)
 g.fillStyle='#334048';g.fillRect(-60,-25,120,50)
 for(const b of blocks)if(b.tag==='shopRoof')g.fillRect(b.l,b.n,b.w,b.d)
 // Rail beds, loading lanes, overhead passages and the service tunnel share
 // coordinates with the movement and collision data.
 const line=(x,z,u,v,c,w)=>{
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,z);g.lineTo(u,v);g.stroke()
 }
 for(const z of new Set(cars.map(p=>p.z))){
  for(let x=1-X;x<X-1;x+=1.55)if(z!==54||Math.abs(x-38)>3)line(x,z-1.3,x,z+1.3,'#40505a',.34)
  for(let d of [-.74,.74]){
   line(-X,z+d,z===54?35:X,z+d,'#889599',.18)
   if(z===54)line(41,z+d,X,z+d,'#889599',.18)
  }
 }
 for(const b of blocks)if(b.tag==='deck'){
  g.fillStyle='#85989e42';g.fillRect(b.l,b.n,b.w,b.d)
 }
 g.strokeStyle='#879598';g.lineWidth=.25
 for(let b of blocks)if(b.lo<2&&b.hi>.6){
  g.fillStyle=b.tag==='cargo'?'#836958':b.tag==='step'?'#64685f':'#485861'
  if(b.radius){
   if(b.tag==='vessel'&&b.lo>0)continue
   g.beginPath();g.arc(b.x,b.z,b.radius,0,tau);g.fill();g.stroke()
   if(b.radius>2){g.beginPath();g.arc(b.x,b.z,b.radius*.65,0,tau);g.stroke()}
   continue
  }
  g.fillRect(b.l,b.n,b.w,b.d);g.strokeRect(b.l,b.n,b.w,b.d)
 }
 g.lineWidth=.55
 for(let x of towers){
  g.fillStyle='#28353a';g.beginPath();g.arc(x,-70,18,0,tau);g.fill();g.stroke()
  g.beginPath();g.arc(x,-70,12,0,tau);g.stroke()
 }
 g.strokeStyle='#a3b6bc31';g.lineWidth=.16
 for(let j=-140;j<=140;j+=20){
  g.beginPath();g.moveTo(j,-Z);g.lineTo(j,Z);g.moveTo(-X,j);g.lineTo(X,j);g.stroke()
 }
 for(const b of blocks)if(b.tag==='bridge'){
  g.fillStyle='#617783';g.fillRect(b.l,b.n,b.w,b.d)
  for(const x of [b.l,b.r])line(x,b.n,x,b.s,'#d0d8db',.32)
 }
 line(38,-55,38,55,'#0d192494',5.2)
 g.setLineDash([1.7,1.1]);line(38,-55,38,55,'#b0d3e1',.56);g.setLineDash([])
 for(const s of stairs){
  g.save();g.translate(s.x,s.z);g.scale(1,s.dir)
  g.fillStyle=s.y<0?'#487588':'#776b50'
  g.fillRect(-s.w*.5,0,s.w,s.n*.36)
  for(let d=1.2;d<s.n*.36;d+=2.2){
   line(-1,d,0,d+.9,'#f8e6b3',.38);line(1,d,0,d+.9,'#f8e6b3',.38)
  }
  g.restore()
 }
 for(let i=-140;i<=140;i+=20)line(i,-Z,i,1.6-Z,'#a8b1b2',.29)
 }
 const point=(x,y,r,c)=>{
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()
 }
 function radar(p,zone,full,snapshot){
  const w=map.width,h=full&&!train?fullHeight:baseHeight
  if(map.height!==h)map.height=h
  // Keep the direction arrow inside the viewport along all four walls.
  const scale=train?(full?h/102:w/24):full?w/(2*(X+padding)):w/(school?31:91)
  const limitX=Math.max(0,X-(w*.5-29)/scale),limitZ=Math.max(0,Z-(h*.5-29)/scale)
  const offX=full?0:clamp(p.x,-limitX,limitX)
  const offZ=full?0:clamp(p.z,-limitZ,limitZ)
  ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w*.5,h*.5);ctx.scale(scale,scale)
  ctx.translate(-offX,-offZ);ctx.drawImage(school?plans[levelOf(p.y)]:bg,-X,-Z,2*X,2*Z)
  ctx.strokeStyle='#ffffff54';ctx.lineWidth=2/scale;ctx.strokeRect(-X,-Z,2*X,2*Z)
  if(p.y<-1.6){
   ctx.fillStyle='#07121b9c';ctx.fillRect(-X,-Z,2*X,2*Z)
   ctx.fillStyle='#457485';ctx.fillRect(35,-55,6,110)
   for(const b of blocks)if(b.lo<-2.2&&b.hi>-3.7){
    ctx.fillStyle='#263942';ctx.fillRect(b.l,b.n,b.w,b.d)
   }
  }
  ctx.save();ctx.beginPath();ctx.rect(-X,-Z,2*X,2*Z);ctx.clip()
  if(school&&zone.sealed&(1<<levelOf(p.y))){ctx.fillStyle='#eb503b47';ctx.fillRect(-X,-Z,2*X,2*Z)}
  if(!train&&!school)for(let z of [zone,zone.next])if(z){
   ctx.beginPath();ctx.arc(z.x,z.z,z.r,0,tau)
   ctx.lineWidth=(z===zone?5:3)/scale
   ctx.strokeStyle=z===zone?'#ff8d37':'#dce7ed';ctx.stroke()
   if(z===zone){ctx.rect(-X,-Z,2*X,2*Z);ctx.fillStyle='#db502356';ctx.fill('evenodd')}
   else if(Math.hypot(p.x-z.x,p.z-z.z)>z.r){
    let angle=Math.atan2(z.z-p.z,z.x-p.x)
    ctx.setLineDash([13/scale,10/scale])
    ctx.beginPath();ctx.moveTo(p.x,p.z);ctx.lineTo(z.x-Math.cos(angle)*z.r,z.z-Math.sin(angle)*z.r);ctx.stroke()
    ctx.setLineDash([])
   }
  }
  ctx.restore()
  if(full&&!school&&!train){
   ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=1.3;ctx.strokeStyle='#0e1720e8'
   for(const [x,y,cn,en,small] of [[0,-88,'冷却塔区','COOLING TOWERS'],[0,0,'铸造车间','FOUNDRY'],[0,69,'铁路货场','RAIL YARD'],[-127,-5,'散料码头','ORE QUAY'],[127,-5,'精炼塔区','REFINERY'],[-88,16,'机修间','REPAIR SHOP',1],[89,16,'装配间','ASSEMBLY',1],[-22,-34,'屋顶连桥','SKYBRIDGE',1],[38,38,'地下管廊','PIPE GALLERY',1]]){
    let label=L(cn,en)
    ctx.font=small?'700 4.4px Segoe UI,Microsoft YaHei':'700 5.6px Segoe UI,Microsoft YaHei'
    ctx.fillStyle=small?'#ffc574':'#e0e7e8'
    ctx.strokeText(label,x,y);ctx.fillText(label,x,y)
   }
   ctx.fillStyle='#d1dce3';ctx.font='600 3.6px Segoe UI,Microsoft YaHei'
   ctx.save();if(p.x<0)ctx.translate(2*(X-15),0)
   ctx.fillRect(5-X,95,20,.5)
   for(let k=0;k<=2;k++)ctx.fillRect(5-X+10*k,93.9,.37,2)
   ctx.strokeText('20 m',15-X,91);ctx.fillText('20 m',15-X,91);ctx.restore()
   ctx.restore()
  }
  // Mark recoverable gear within hearing distance. Never reveal player positions.
  const loot=lootFor(snapshot.seed)
  for(let j=0;j<loot.length+(snapshot.drops?.length||0);j++){
   let k=j<loot.length?loot[j]:snapshot.drops[j-loot.length]
   if(snapshot.items[j]!=='1'||Math.abs(p.y-k.y)>1.8||Math.hypot(p.x-k.x,p.z-k.z)>20)continue
   point(k.x,k.z,9/scale,'#0e1618e9');point(k.x,k.z,6/scale,gunFor(k.t)>=0?'#ffbb56':part(k.t)?'#94cbfa':k.t===5?'#b7d1ab':'#d7e6ed')
  }
  const route=school?floorGuide(p,zone):null
  if(route){
   for(const sign of [-1,1]){
    ctx.save();ctx.translate(Math.abs(route.entry)*sign,route.z-.89);ctx.scale(1/scale,1/scale)
    ctx.fillStyle=route.blocked?'#ae311f':'#1c323c'
    ctx.strokeStyle=route.blocked?'#ffe6df':'#ffce78';ctx.lineWidth=4
    ctx.beginPath();ctx.arc(0,0,25,0,tau);ctx.fill();ctx.stroke()
    ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round'
    ctx.scale(1,route.dir);ctx.beginPath();ctx.moveTo(-12,1);ctx.lineTo(0,-11);ctx.lineTo(12,1);ctx.moveTo(0,-10);ctx.lineTo(0,13);ctx.stroke()
    ctx.restore()
   }
  }
  ctx.translate(p.x,p.z);ctx.rotate(p.yaw)
  let fov=ctx.createRadialGradient(0,0,0,0,0,155/scale)
  fov.addColorStop(0,'#ffbf5199');fov.addColorStop(1,'#ffbf5100')
  ctx.fillStyle=fov;ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,155/scale,-2.34,-.8);ctx.fill()
  ctx.scale(1/scale,1/scale)
  ctx.fillStyle='#ffba39';ctx.strokeStyle='#151e22';ctx.lineWidth=4
  ctx.beginPath();ctx.moveTo(0,-27);ctx.lineTo(-17,16);ctx.lineTo(0,8);ctx.lineTo(17,16);ctx.closePath();ctx.fill();ctx.stroke()
  ctx.restore()
  $('mapbox').classList.toggle('expanded',full)
 }
 const tape=$('tape'),ticks=[]
 // Hide any graduation intruding on the centred bearing, including narrow
 // laptop and scaled windows. Only measure when layout dimensions change.
 let blank=16
 function measureTape(){
  if(tape.clientWidth)blank=Math.max(8,($('direction').offsetWidth/2+parseFloat(getComputedStyle(tape).fontSize)*1.36)/(.0056*tape.clientWidth))
 }
 const tapeSize=new ResizeObserver(measureTape)
 tapeSize.observe(tape);tapeSize.observe($('direction'))
 for(let j=-7;j<=7;j++){
  const a=document.createElement('span');tape.appendChild(a);ticks.push(a)
 }
 function compass(p,z){
  const a=(p.yaw*180/Math.PI%360+360)%360
  put($('direction'),String(Math.round(a)%360).padStart(3,'0')+'°')
  for(let [j,k] of ticks.entries()){
   const deg=(Math.round(a/15)+j-7)*15,n=(deg+360)%360
   k.style.left=(50+(deg-a)*.56)+'%'
   k.className=(n%45===0?'cardinal':'')+(Math.abs(deg-a)<blank?' blank':'')
   put(k,n%45===0?compassNames[n/45]:n)
  }
  const route=school?floorGuide(p,z):null
  const next=route?{x:route.entry,z:route.z,r:0}:z.next||z
  const dist=Math.hypot(p.x-next.x,p.z-next.z)-next.r
  let b=Math.atan2(next.x-p.x,p.z-next.z)-p.yaw
  let degrees=Math.atan2(Math.sin(b),Math.cos(b))*180/Math.PI
  const pin=$('pin')
  pin.classList.toggle('stairs',!!route)
  pin.hidden=route?route.onStairs||dist<1.25:train||school||dist<=0
  if(!pin.hidden){
   pin.style.left=clamp(50+degrees*.56,1,99)+'%'
   put(pin,(degrees< -82?'◂ ':'')+(route?L('楼梯 ','Stairs '):'')+Math.ceil(dist)+' m'+(degrees>82?' ▸':''))
  }
 }
 let inventory=''
 function vitals(p,watch,m,who){
  const health=$('health')
  put($('hp'),p.hp);put($('plate'),p.armor)
  health.classList.toggle('critical',p.hp<35)
  $('hpLine').style.width=p.hp+'%';$('plateLine').style.width=p.armor/75*100+'%'
  $('med').hidden=watch;put($('medCount'),m.med)
  const key=watch?'spectate':m.owned?.join()+':'+m.rack?.join()+':'+p.weapon
  if(key!==inventory){
   inventory=key
   $('belt').innerHTML=watch?'':quickSlots(m).map((i,n)=>has(m,i)?'<div class="'+(i===p.weapon?'using':'')+'"><b>'+(n+1)+'</b>'+icon(i)+'</div>':'').join('')
  }
 }
 return {radar,compass,vitals}
}
