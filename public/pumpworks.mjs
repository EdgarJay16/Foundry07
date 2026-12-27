import * as T from 'three/webgpu'
import {lampGlare} from './optics.mjs'
import {panelSheet,lettering} from './panels.mjs'
import {rng} from './world.mjs'

const hot=0xffac50,chrome=0xb7c1c2,steelBlue=0x234250,teal=0x198584,
 night=0x101d24,brass=0xffb435,red=0xd6522b,ivory=0xf3eace
const tau=Math.PI*2
const markings=[
 ['中央泵房','PUMP HALL'],['西闸','WEST LOCKS'],['东闸','EAST LOCKS'],['进水口','INTAKE'],['船坞','DOCKS']
]
function signs(scene,lite){
 const atlas=panelSheet(scene,lite,4,3),{paint}=atlas
 const salt=rng(7631)
 const weather=g=>{
  for(let j=0;j<2450;j++){
   g.fillStyle=salt()<.5?'#020a1280':'#ffefd533'
   g.fillRect(salt()*512,salt()*128,1+salt(),salt()*5)
  }
 }
 for(const [i,[name,label]] of markings.entries())paint(i,g=>{
  g.fillStyle='#112833';g.fillRect(0,0,512,128)
  g.fillStyle=i===0?'#f4a232':'#79d3bf';g.fillRect(12,9,112,110)
  lettering(g,'0'+(i+1),67,68,83,'#0c1e29',100)
  lettering(g,name,292,48,49,'#fff4d6',285)
  lettering(g,label,292,95,23,'#b3e0de',285)
  g.fillStyle='#c9dfda'
  for(let j=0;j<3;j++)g.fillRect(464,28+j*30,26,13)
  weather(g)
 })
 paint(5,g=>{
  g.fillStyle='#141e21';g.fillRect(0,0,512,128)
  g.fillStyle='#ed9827';g.transform(1,0,-.66,1,0,0)
  for(let i=0;i<=10;i++)g.fillRect(i*64,0,32,128)
  weather(g)
 })
 // Housing face: monitoring instruments, pressure gradients and the
 // station cutaway. No decorative paragraphs or fake diagnostic text.
 paint(6,g=>{
  g.fillStyle='#10232a';g.fillRect(0,0,512,128)
  g.fillStyle='#498683';g.fillRect(221,14,265,95)
  g.fillStyle='#102830';g.fillRect(224,17,259,89)
  for(let i=0;i<2;i++){
   const x=62+97*i
   g.fillStyle='#9aa5a3'
   g.beginPath();g.arc(x,61,44,0,tau);g.fill()
   g.fillStyle='#1d3030';g.beginPath();g.arc(x,61,40,0,tau);g.fill()
   for(let j=0;j<24;j++){
    const a=2.16+j*.219
    g.fillStyle=j>17?'#ff7637':'#ffe3a1'
    g.fillRect(x+33*Math.cos(a),61+33*Math.sin(a),2,4)
   }
   g.strokeStyle='#f9b356';g.lineWidth=3;g.beginPath();g.moveTo(x,61);g.lineTo(x+(i?13:-15),37);g.stroke()
  }
  g.strokeStyle='#41d5ba';g.lineWidth=2;g.beginPath()
  for(let k=0;k<223;k++)g.lineTo(242+k,65-19*Math.sin(k*.068)-k*.064+salt()*5)
  g.stroke()
  g.fillStyle='#6bd6c6';g.fillRect(242,24,138,3)
  for(let j=0;j<14;j++)g.fillRect(242+j*15,91,10,4)
  weather(g)
 })
 paint(7,g=>{
  g.fillStyle='#192126';g.fillRect(0,0,512,128)
  g.strokeStyle='#536369';g.lineWidth=2
  for(const sign of [-1,1])for(let i=-140;i<640;i+=9){
   g.beginPath();g.moveTo(i,0);g.lineTo(i+sign*90,128);g.stroke()
  }
  for(let i=1;i<510;i+=64){
   g.fillStyle='#1d272e';g.fillRect(i,0,6,128)
   g.fillStyle='#a7b0ae';g.fillRect(i,0,2,128)
  }
  weather(g)
 })
 for(let i=0;i<4;i++)paint(8+i,g=>{
  g.fillStyle='#253a40';g.fillRect(0,0,512,128)
  for(let x=14;x<=490;x+=50){
   const c=g.createLinearGradient(0,0,0,128)
   c.addColorStop(0,'#152a35');c.addColorStop(.5,salt()<.25?'#ce7837':'#3e5556')
   c.addColorStop(1,'#e4a457');g.fillStyle=c;g.fillRect(x,13,44,100)
   g.fillStyle='#172b32';g.fillRect(x,81,44,6)
  }
  weather(g)
 })
 return atlas
}

export function pumpworks(scene,{box,link,tank,steel,drum,glow,instance,halo,lite}){
 const sheet=signs(scene,lite),{face}=sheet,bulbs=[],steam=[]
 const line=(a,b,r,c)=>link(a,b,r,c,steel,drum)
 const valve=new T.TorusGeometry(.368,.041,lite?4:6,lite?12:18)
 function unit(b){
  const {x,z,d,w,h,hi,tag}=b
  const idx=tag==='turbine'?0:z<0?3:4
  for(const s of [-1,1]){
   const X=x+s*(w/2-.27),Z=z+s*d/2
   face(7,x,hi-1,Z+s*.094,w*.583,.74,0,s,.41)
   face(6,x, .93,Z+s*.122,Math.min(2.2,w*.43),.62,0,s,.97)
   face(5,x, .166,Z+s*.075,w*.61,.15,0,s,.73)
   for(const j of [-1,1]){
    const a=x+j*(w*.5-.44)
    box(a,h/2,Z+s*.045,.16,h-.15,.15,steelBlue)
    for(let k=.51;k<h;k+=.81)line([a,k,Z+s*.11],[a,k,Z+s*.154],.073,chrome)
   }
   // A recessed maintenance bay with a handwheel and a pressure gauge.
   box(X+s*.086,1.58,z,.12,2.43,Math.min(3.43,d*.7),steelBlue)
   box(X+s*.148,1.61,z,.048,2.19,Math.min(3.18,d*.62),night)
   face(idx,X+s*.287,h-.56,z,Math.min(d*.78,3.49),.82,s,0,.79)
   face(6,X+s*.176,1.68,z-s*.5,Math.min(1.61,d*.32),.47,s,0,.87)
   const v=z+s*.88,k=X+s*.214
   line([k,.33,v],[k,2.71,v],.197,teal)
   for(const yy of [.51,1.06,2.27,2.53])line([k,yy,v],[k,yy+.089,v],.313,chrome)
   line([X+s*.15,1.56,v],[X+s*.44,1.56,v],.147,brass)
   const axis=X+s*.386
   instance(valve,steel,axis,1.56,v,1,1,1,red,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI*.5))
   for(let i=0;i<3;i++){
    const a=i*tau/3
    link([axis,1.56,v],[axis,1.56+Math.sin(a)*.366,v+Math.cos(a)*.366],.049,red)
   }
   box(X+s*.19,2.61,z,.23,.15,1.84,chrome)
   box(X+s*.233,2.52,z,.137,.067,1.63,0x91fff2,glow)
   bulbs.push([X+s*.326,2.48,z,0x4f9695,1.13])
  }
  if(tag==='pump'){
   const a=w*.31
   tank(x,hi+1.67,z,a,.4,night)
   for(let j=-2;j<=2;j++)box(x,hi+1.56+j*.078,z,a+.12,.043,.11,chrome)
   steam.push([x,hi+1.79,z,1.7])
  }
 }
 function girder({x,y,z,w,d}){
  const s=Math.sign(z),Z=z+s*(d/2+.052)
  if(Math.abs(z)>12){
   box(x,y,Z,w*.31,1.33,.18,night)
   face(0,x,y,Z+s*.102,5,1.32,0,s,1.24)
   for(const j of [-1,1]){
    face(5,j*6.4,y,Z+s*.098,2.59,1.31,0,s,.97)
    box(16*j,y,Z,8.1,1.29,.15,steelBlue)
    face(j===s?2:1,16*j,y,Z+s*.112,4.6,1.24,0,s,.84)
   }
  }
  for(const j of [-1,1]){
   for(let i=1;i<=4;i++){
    const X=j*(4*i+1)
    const Y=y-1.27
    box(X,Y,z,1.93,.37,.91,night)
    box(X,Y-.19,z,1.79,.099,.78,hot,glow)
    bulbs.push([X,Y-.29,z,0x994b1c,3.75])
   }
  }
 }
 // Painted shore cranes, rail bogies, stays, hoist cable and breakwater
 // buildings are beyond the boundary. Their silhouettes do not block lanes.
 function crane(x,z,s,h){
  for(const k of [-1,1])for(const j of [-1,1]){
   box(x+j*5,2,z+4*k,2,4,4.4,steelBlue)
   const foot=[x+j*5,3,z+k*4],top=[x+j*2,h,z+k*2]
   link(foot,top,1.39,brass)
   link(foot,[x-j*2,h,z+k*2],.46,red)
  }
  tank(x,h,z,8,2,steelBlue);tank(x,h+1.31,z,8.1,.61,brass)
  box(x-4*s,h+2.66,z,12,2.17,5.77,red)
  box(x-7*s,h+5.37,z,4.9,3.54,5.62,steelBlue)
  box(x+2*s,h+5.1,z,3.61,3.07,4.51,brass)
  for(const side of [-1,1]){
   face(8,x+2*s,h+5.43,z+side*2.28,3.39,1.37,0,side,.52)
   const mast=[x-3*s,h+15,z+side*1.37]
   link([x-8*s,h+4,z+side*1.73],mast,.59,brass)
   link([x-1*s,h+4,z+side*1.24],mast,.64,brass)
   link(mast,[x+23*s,h+13,z+side],.093,night)
   link(mast,[x+13*s,h+8,z+side],.067,night)
   const p=(i,j)=>[x+2*s+i*2.2*s,h+4+i*.9+j*1.78,z+side*1.15]
   for(let i=0;i<10;i++){
    for(let j=0;j<2;j++)link(p(i,j),p(i+1,j),.29,brass)
    link(p(i,i%2),p(i+1,(i+1)%2),.22,red)
    if(!(i%2))link(p(i,0),p(i,1),.24,brass)
   }
   link(p(10,0),[x+s*24,h-2,z],.095,night)
  }
  box(x+s*24,h-2,z,1.45,1.1,1.25,red)
  box(x-3*s,h+15,z,.7,.75,3.57,brass)
  tank(x-3*s,h+15.65,z,.57,.72,red)
  bulbs.push([x-3*s,h+16.23,z,0xff2710,4.16])
 }
 function finish(){
  crane(-33,78,1,19);crane(57,76,-1,23)
  for(const s of [-1,1]){
   const yard=67*s
   for(let i=-3;i<=3;i++){
    const X=i*17
    box(X,4.21,yard,16.99,8.84,7.81,steelBlue)
    face(8+((i+3)%4),X,6.36,yard-s*3.94,16.92,3.07,0,-s,.72)
    box(X,8.72,yard,17,.38,8.57,teal)
    if(s<0){
     const h=21+8*Math.sin(i*2)
     tank(X,h*.5+8,yard,4.61,h,steelBlue)
     for(let k=0;k<6;k++)tank(X,h+8-k*1.44,yard,4.69,.67,k%2?ivory:red)
     if(!(i%2))steam.push([X,h+8.21,yard,4.56])
    }
   }
   box(s*63.55,2.21,0,.39,2.03,7.85,steelBlue)
   face(s>0?2:1,s*63.32,2.21,0,7.48,1.92,-s,0,1)
   box(0,2.21,s*55.55,7.85,2.03,.39,steelBlue)
   face(s>0?4:3,0,2.21,s*55.32,7.48,1.92,0,-s,1)
   // Members close the roof silhouette and keep signal cables out of reach.
   for(let j=-24;j<=24;j+=4){
    const P=[j,12,s*16]
    link([j,12,s*16],[j,13,s*16],.132,ivory)
    if(j<24)link([j,13,s*16],[j+4,13,s*16],.117,brass)
    if(j<24)link([j,12,s*16],[j+4,12.86,s*16],.077,chrome)
    if(j<24&&j%8===0){
     let last=P
     for(let i=1;i<=14;i++){
      const f=i/14
      const b=[j+2*f,12+2.27*f-3.96*f*(1-f),s*(16-10*f)]
      link(last,b,.066,night);last=b
     }
    }
   }
   for(const side of [-1,1]){
    // Rim beacon towers behind the locked retaining wall.
    const x=74*s,z=side*21
    for(const j of [-1,1])for(const k of [-1,1]){
     link([x+j*2,0,z+k*2],[x+j*.82,19,z+k*.82],.35,chrome)
     for(let i=0;i<6;i++)link([x+j*(2-i*.19),i*3,z+k*(2-i*.19)],[x-j*(1.81-i*.19),i*3+3,z+k*(1.81-i*.19)],.18,steelBlue)
    }
    box(x,19,z,3,.41,6,steelBlue)
    for(let i=-2;i<=2;i++)for(let j=0;j<=1;j++){
     box(x,19.63+j, z+i*1.06,1,.89,.96,night)
     box(x-.55*s,19.63+j,z+i*1.06,.14,.74,.85,ivory,glow)
    }
    bulbs.push([x-.69*s,20.16,z,0x988f70,8])
   }
  }
  scene.add(lampGlare(bulbs,halo));sheet.finish()
 }
 return {unit,girder,finish,steam}
}
