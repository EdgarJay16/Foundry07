import {expedition,coop,train,school,campus,levelOf,floorGuide} from './arena.mjs'
import {district} from './district.mjs'
const districts=[district(false).points,district(true).points]
import {lootFor} from './distribution.mjs'
import {part,gunFor,quickSlots} from './loadout.mjs'
import {blocks,towers,clamp,stairs,cars,halfWidth as X,halfDepth as Z} from './world.mjs'
import {has} from './arsenal.mjs'
const $=k=>document.getElementById(k)
const tau=Math.PI*2
// Generated from the real inventory profiles by tools/weapon_marks.py.
const silhouettes=[
 'M5 9 12 9 15 7 26 7 31 9 35 6 35 3 39 5 39 7 63 8 92 8 93 5 95 5 96 10 107 12 122 11 123 15 99 15 99 17 97 18 63 16 63 19 61 20 62 33 55 34 52 33 51 19 43 19 41 28 34 28 36 21 38 19 36 15 27 15 25 20 21 21 11 20 10 22 6 22zM15 15 15 17 22 17 22 15z',
 'M20 9 23 8 28 10 39 10 41 8 46 8 47 3 49 3 50 8 66 7 67 9 73 10 85 9 96 11 97 6 99 6 100 11 108 11 108 15 94 14 93 17 70 16 70 19 68 20 68 25 70 33 64 34 61 18 52 19 51 28 48 29 44 28 45 21 47 20 47 17 45 15 40 15 37 12 29 12 26 15 25 20 20 20z',
 'M38 9 40 8 41 3 43 2 46 4 60 5 80 4 82 6 90 7 89 11 83 10 80 13 65 13 64 18 62 19 53 18 50 33 39 33 45 15zM57 16 61 17 62 13 59 13 59 15z',
 'M8 15 30 16 36 14 49 14 57 13 59 9 62 9 64 12 93 9 117 11 117 13 113 15 100 18 75 21 66 20 66 27 64 28 62 28 59 25 59 22 52 22 40 25 17 26 14 20 8 17z',
 'M10 9 12 7 36 8 39 7 40 3 42 2 45 7 64 6 65 8 89 9 91 9 92 7 94 7 94 5 97 4 97 8 99 10 117 10 117 15 99 14 98 16 81 17 68 15 68 19 66 20 66 26 68 33 62 34 58 33 58 22 56 18 48 19 48 24 46 28 39 28 41 20 43 19 41 14 35 14 32 12 31 15 23 16 22 18 16 21 11 21z',
 'M4 9 32 9 35 4 38 5 38 7 61 7 81 9 108 9 109 6 111 6 112 10 114 11 122 11 123 15 108 15 108 18 62 17 62 19 60 20 61 32 51 32 51 23 49 18 42 20 41 27 35 27 35 23 38 17 37 15 33 14 24 16 17 20 4 21z',
 'M5 10 26 10 29 9 29 4 33 4 34 9 42 8 60 11 90 12 91 6 93 6 94 12 122 12 123 17 111 16 110 19 108 18 108 20 105 20 96 18 55 17 55 19 53 20 54 32 45 32 44 19 37 19 34 28 29 27 29 25 27 24 23 24 14 20 10 20 10 22 5 22zM14 16 14 18 16 19 20 19 27 22 30 22 32 20 31 16 29 18 26 18 26 16z',
 'M6 9 30 9 34 7 35 3 37 3 38 7 56 7 66 9 68 6 81 6 83 9 100 11 101 5 104 5 104 9 106 11 121 11 122 14 121 16 108 16 108 18 86 19 63 17 62 33 48 33 47 19 41 19 41 24 39 28 33 28 36 17 32 15 19 17 15 20 12 20 11 22 6 22z',
 'M20 9 22 7 40 7 40 3 43 2 46 4 46 6 59 5 67 7 87 8 92 8 92 5 94 4 96 8 107 9 108 12 107 14 98 14 94 17 67 15 67 19 65 20 67 33 62 34 60 29 60 19 58 17 54 19 49 18 47 28 40 28 41 21 43 19 42 15 34 14 26 19 21 19zM27 10 27 15 34 12z',
 'M10 10 12 8 32 9 36 6 36 3 40 5 40 7 64 8 94 8 95 5 97 5 99 11 117 11 118 15 99 15 93 18 64 16 64 19 62 20 63 33 57 34 53 33 52 19 44 19 42 28 35 28 36 23 38 21 38 16 34 15 23 20 20 20 18 22 11 23zM20 16 23 17 25 15 28 15 29 13 21 13z',
 'M4 11 6 9 34 9 37 11 48 11 47 9 57 8 60 8 61 10 68 10 68 6 72 5 73 8 86 8 104 11 117 11 117 8 119 7 121 12 124 12 124 16 84 20 56 18 54 22 45 22 43 30 38 30 34 29 38 22 37 18 28 18 12 22 11 24 6 25 4 23z',
 'M33 28 39 18 39 15 36 14 36 10 38 8 34 6 34 4 39 5 40 2 43 2 45 4 91 4 95 7 95 10 92 13 73 11 61 12 61 16 58 16 56 20 47 20 47 24 43 32 36 32zM48 17 49 19 54 19 56 16 53 16 52 18 50 16z'
]
const meleeMarks=[
 null,
 'M2 12l13-2-1-3 2-1 1 3c13-1 32-3 45-7-6 5-27 9-44 11l.5 3-2 .5-.4-3L3 16z',
 'M6 9l20-2 4-3.5q9-4 18 .5 7 5 0 10-12 6-20-1l-2-2-19 2zM31 8a9 5 0 1 1 18 0 9 5 0 1 1-18 0zM34 8a6 3.25 0 1 0 12 0 6 3.25 0 1 0-12 0z',
 'M8 12 33 8l-1-4 2-1 1-1 2 1 1-2 3-.5 2 2 1 10-1 2-3 1-2-1-2 1-2-1-.5-3-25 4z'
]
export function icon(i,melee=0){
 if(i===12)return '<svg viewBox="0 0 128 36" aria-hidden="true" fill="none" stroke="currentColor"><path stroke-width="2" d="M12 33h104L12 22l104 11M12 33l104-11"/><g stroke-width="3"><path d="M12 26L34 5l19 9h22l19-9 22 21M26 14h76"/><circle cx="12" cy="26" r="7"/><circle cx="116" cy="26" r="7"/></g></svg>'
 const skin=i===3&&meleeMarks[melee]
 const frame=skin?'0 0 64 18':'0 0 128 36'
 return '<svg viewBox="'+frame+'" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+(skin||silhouettes[i])+'"/></svg>'
}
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
 g.fillStyle='#334048';if(!expedition)g.fillRect(-60,-25,120,50)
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
 if(!expedition){
 line(38,-55,38,55,'#0d192494',5.2)
 g.setLineDash([1.7,1.1]);line(38,-55,38,55,'#b0d3e1',.56);g.setLineDash([])
 }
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
  if(full&&!school&&!train&&!expedition){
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
  if(zone.ex){
   const e=zone.ex,points=districts[+coop],mark=zone.next
   const color=e.elite>=0?'#ff7667':coop&&e.site>=0?'#77ffe2':'#ffc468'
   point(mark.x,mark.z,mark.r,color+'65')
   ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
   function pin(x,y,z,col){
    const dy=y-p.y
    ctx.save();ctx.translate(x,z);ctx.scale(1/scale,1/scale)
    ctx.fillStyle='#0a141f';ctx.strokeStyle=col;ctx.lineWidth=4
    ctx.beginPath();ctx.moveTo(-13,0);ctx.lineTo(0,-14);ctx.lineTo(13,0);ctx.lineTo(0,14);ctx.closePath()
    ctx.fill();ctx.stroke()
    if(Math.abs(dy)>1.2){
     ctx.scale(1,dy>0?1:-1);ctx.lineWidth=3
     ctx.beginPath();ctx.moveTo(-5,2);ctx.lineTo(0,-4);ctx.lineTo(5,2);ctx.stroke()
    }else point(0,0,4,col)
    ctx.restore()
   }
   if(e.ping&&e.owner!==p.id)pin(...e.ping,'#ff7258')
   pin(mark.x,mark.y,mark.z,color)
   if(full){
    ctx.lineWidth=1.05;ctx.strokeStyle='#09141ede'
    ctx.font='700 3.2px Segoe UI,Microsoft YaHei'
    for(const [i,[x,z,cn,en,y]] of points.entries()){
     const active=i===e.site,n=e.route?.indexOf(i)??-1
     const name=(n<0?'':n+1+'　')+L(cn,en)+(y?'  +'+y+'m':'')
     // Ground-level halls lie almost under two station galleries.
     const base=z+(!coop&&y>=10?5:-5)
     ctx.fillStyle=active?color:n>=0?'#ffdf97':'#e5e9ee'
     ctx.strokeText(name,x,base);ctx.fillText(name,x,base)
    }
   }
   if(coop)for(const q of snapshot.players)if(q.id<4&&q.id!==p.id){
    if(q.hp)point(q.x,q.z,10/scale,q.id===e.owner?'#ffce75':'#65ffda')
    else if(e.down[q.id]>0&&e.phase===1){
     ctx.lineWidth=4/scale;ctx.strokeStyle='#ffdb91';ctx.beginPath()
     ctx.moveTo(q.x-10/scale,q.z);ctx.lineTo(q.x+10/scale,q.z)
     ctx.moveTo(q.x,q.z-10/scale);ctx.lineTo(q.x,q.z+10/scale);ctx.stroke()
    }
   }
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
 tape.replaceChildren()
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
  const rise=z.ex?next.y-p.y:0
  const dist=Math.max(0,Math.hypot(p.x-next.x,p.z-next.z)-next.r)
  let b=Math.atan2(next.x-p.x,p.z-next.z)-p.yaw
  let degrees=Math.atan2(Math.sin(b),Math.cos(b))*180/Math.PI
  const pin=$('pin')
  pin.classList.toggle('stairs',!!route)
  pin.hidden=route?route.onStairs||dist<1.25:train||school||z.ex?.phase===2||dist<=0&&Math.abs(rise)<=1.2
  if(!pin.hidden){
   pin.style.left=clamp(50+degrees*.56,1,99)+'%'
   const height=rise>1.2?'↑ ':rise< -1.2?'↓ ':''
   put(pin,(degrees< -82?'◂ ':'')+(route?L('楼梯 ','Stairs '):height)+Math.ceil(Math.hypot(rise,dist))+' m'+(degrees>82?' ▸':''))
  }
 }
 let inventory='',lastArmor=-1,observer=-1
 function vitals(p,watch,m,who){
  const health=$('health')
  if(observer===p.id&&p.armor>lastArmor&&lastArmor>=0&&typeof matchMedia==='function'&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   $('plateLine').animate?.([{filter:'brightness(2.25)'},{filter:'brightness(1)'}],{duration:440,easing:'ease-out'})
  }
  observer=p.id;lastArmor=p.armor
  put($('hp'),p.hp);put($('plate'),p.armor)
  health.classList.toggle('critical',p.hp<35)
  $('hpLine').style.width=p.hp+'%';$('plateLine').style.width=p.armor+'%'
  $('med').hidden=watch;put($('medCount'),m.med)
  const key=watch?'spectate':m.owned?.join()+':'+m.rack?.join()+':'+p.weapon+':'+(p.melee||0)
  if(key!==inventory){
   inventory=key
   $('belt').innerHTML=watch?'':quickSlots(m).map((i,n)=>has(m,i)?'<div class="'+(i===p.weapon?'using':'')+'"><b>'+(n+1)+'</b>'+icon(i,p.melee)+'</div>':'').join('')
  }
 }
 function dispose(){
  tapeSize.disconnect()
  tape.replaceChildren()
  for(const canvas of [bg,...plans||[]])canvas.width=canvas.height=0
 }
 return {radar,compass,vitals,dispose}
}
