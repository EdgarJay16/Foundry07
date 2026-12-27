// Graphic language of the four corners of the midway. The art is drawn once
// into an atlas so doors, ticket windows and neon signs share a material.
import {panelSheet,lettering} from './panels.mjs'
import {rng} from './world.mjs'
const tau=2*Math.PI
const sectors=[
 ['旋木广场','C A R O U S E L','#581e35','#fc6756'],
 ['飞车站','S P E E D W A Y','#0a3d46','#54e1dc'],
 ['星光剧场','S T A R L I G H T','#21205a','#85a6ff'],
 ['糖果街','C A N D Y   L A N E','#7d213f','#ff93bf'],
 ['星湾乐园','S T A R B A Y','#182c56','#ffb44e'],
 ['售票处','T I C K E T S','#194047','#edb75b']
]
function icon(g,i,x,y,r){
 g.save();g.translate(x,y);g.lineWidth=3;g.lineJoin='round';g.strokeStyle=g.fillStyle='#ffedaa'
 const ray=(a,d)=>[Math.sin(a)*d,-Math.cos(a)*d]
 g.beginPath()
 if(i===0){
  g.moveTo(-r,-4);g.lineTo(0,-r);g.lineTo(r,-4);g.closePath();g.stroke()
  for(const a of [-.66,0,.66])g.fillRect(a*r-1.5,-4,3,r*.86)
  g.fillRect(-r*.94,r*.68,r*1.88,4)
 }else if(i===1){
  for(const j of [-1,0,1]){
   g.beginPath();g.moveTo(j*r*.6-r*.24,-r*.67);g.lineTo(j*r*.6+r*.24,0);g.lineTo(j*r*.6-r*.24,r*.67);g.stroke()
  }
 }else if(i===3){
  g.rotate(-.34)
  for(let k=0;k<=75;k++)g.lineTo(...ray(k*.232,k*r*.01))
  g.stroke();g.fillRect(-1.8,r*.7,3.6,r*.56)
 }else if(i===5){
  g.rotate(-.41);g.strokeRect(-r,-r*.63,r*2,r*1.26)
  for(let k=-1;k<=1;k++)g.fillRect(r*.44,k*r*.4-2,3,5)
 }else{
  for(let j=0;j<10;j++)g.lineTo(...ray(j*tau/10,j%2?r*.46:r))
  g.closePath();g.stroke()
 }
 g.restore()
}
function frontage(g,i){
 const [cn,en,bg,neon]=sectors[i]
 g.fillStyle=bg;g.fillRect(0,0,512,128)
 g.lineWidth=2;g.strokeStyle=neon
 g.shadowColor=neon;g.shadowBlur=9
 g.strokeRect(12,9,488,110)
 for(const side of [-1,1]){
  icon(g,i,256+side*184,62,32)
  for(let j=-1;j<=1;j++)g.fillRect(254+side*224,j*16+61,4,4)
 }
 lettering(g,cn.split('').join(' '),256,47,52,'#fff3cc',265)
 g.shadowBlur=0
 lettering(g,en,256,94,18,neon,250)
 for(let j=0;j<26;j++){
  g.fillStyle='#fff3cc';g.fillRect(j*19+17,8,3,3);g.fillRect(j*19+17,117,3,3)
 }
}
function shopWindow(g,i,rand){
 const [,,bg,tone]=sectors[i]
 const gold='#ffc275',bright=i===1?'#82f6fd':i===2?'#bdb5ff':gold
 const flood=g.createLinearGradient(0,0,0,128)
 flood.addColorStop(0,bright);flood.addColorStop(.32,bg);flood.addColorStop(.88,'#17152c');flood.addColorStop(1,tone)
 g.fillStyle=flood;g.fillRect(0,0,512,128)
 // Back wall, stacked shelves and reflected tube lights.
 for(let x=2;x<512;x+=17){
  g.fillStyle='rgba(0,0,0,.28)';g.fillRect(x,0,2,128)
 }
 for(let x=20;x<512;x+=80){
  g.fillStyle='#1a1722';g.fillRect(x,8,65,13)
  g.fillStyle=bright;g.fillRect(x+5,20,55,3)
  const pool=g.createRadialGradient(x+32,23,0,x+32,23,57)
  pool.addColorStop(0,bright+'bb');pool.addColorStop(1,bright+'00')
  g.fillStyle=pool;g.fillRect(x-28,22,115,70)
 }
 for(const y of [63,105]){
  for(let k=0;k<23;k++){
   const x=12+k*22,w=9+8*rand(),h=10+rand()*23
   const shade=[tone,'#f79042',bright,'#6d3760','#398696'][Math.floor(rand()*5)]
   g.fillStyle=shade
   if(i===3||i===0){
    g.fillRect(x,y-h,2,h)
    g.beginPath();g.arc(x+1,y-h,w*.6,0,tau);g.fill()
    g.fillStyle='#fff3d588';g.beginPath();g.arc(x-w*.18,y-h-w*.2,w*.15,0,tau);g.fill()
   }else{
    g.fillRect(x-w/2,y-h,w,h);g.fillStyle=bright;g.fillRect(x-w/2,y-h,w,2)
    g.fillStyle=bg;g.fillRect(x-w/2,y-h*.62,w,h*.43)
   }
  }
  g.fillStyle='#1b1e29';g.fillRect(0,y,512,7)
  g.fillStyle=bright;g.fillRect(0,y,512,1.8)
 }
 for(let j=0;j<19;j++){
  const x=rand()*512
  g.fillStyle='rgba(204,222,255,.09)'
  g.beginPath();g.moveTo(x,0);g.lineTo(x+18,0);g.lineTo(x-52,128);g.lineTo(x-70,128);g.fill()
 }
 for(let j=0;j<1400;j++){
  g.fillStyle=rand()>.4?'#0001':'#ffe2ac20';g.fillRect(rand()*512,rand()*128,1,rand()*5)
 }
}
function velvet(g){
 const shade=g.createRadialGradient(256,48,4,256,48,245)
 shade.addColorStop(0,'#cd6840');shade.addColorStop(1,'#310c29')
 g.fillStyle=shade;g.fillRect(0,0,512,128)
 for(let i=0;i<40;i++){
  const x=13*i
  g.fillStyle=i%2?'#9c253877':'#3f092f66'
  g.fillRect(x,0,13,128)
 }
 for(let j=0;j<6;j++){
  g.fillStyle='#ffc287'
  g.beginPath();g.ellipse(42+85*j,0,46,26,0,0,tau);g.fill()
  g.fillStyle='#731327'
  g.beginPath();g.ellipse(42+85*j,-3,46,26,0,0,tau);g.fill()
 }
 for(let j=0;j<3;j++){
  icon(g,2,86+170*j,74,27)
  g.fillStyle='#ffc487';g.fillRect(19+170*j,109,126,2)
 }
}
function pits(g){
 const metal=g.createLinearGradient(0,0,0,128)
 for(const [y,c] of [[0,'#20425a'],[.32,'#327a79'],[.8,'#0a1926'],[1,'#dd7f28']])metal.addColorStop(y,c)
 g.fillStyle=metal;g.fillRect(0,0,512,128)
 for(let j=0;j<8;j++){
  const x=4+64*j
  g.fillStyle='#111c29';g.fillRect(x,14,61,81)
  g.fillStyle='#c3fbf6';g.fillRect(x+5,18,51,6)
  g.fillStyle='#265c60';g.fillRect(x+5,28,51,61)
  g.fillStyle='#f6d165';g.fillRect(x+5,77,51,7)
  lettering(g,String(j+1).padStart(2,'0'),x+30,52,32,'#e2ffff',48)
 }
 for(let j=0;j<16;j++){
  g.fillStyle=j%2?'#4ee2de':'#da7634';g.fillRect(10+31*j,104,22,5)
 }
}
export function midway(scene,lite){
 const {paint,face,finish}=panelSheet(scene,lite,4,6),rand=rng(8104)
 for(let i=0;i<4;i++)paint(20+i,g=>{
  // Motifs carry the area colour and identity at ground level. Reserve
  // written names for the landmark above the ticket arcade.
  const [,,bg,tone]=sectors[i]
  g.fillStyle=bg;g.fillRect(0,0,512,128)
  g.strokeStyle=tone;g.lineWidth=3;g.strokeRect(8,8,496,112)
  for(let j=0;j<12;j++){
   const x=j*43
   g.fillStyle=tone+'51'
   if(i===3){
    g.beginPath();g.moveTo(x,0);g.lineTo(x+18,0);g.lineTo(x-38,128);g.lineTo(x-56,128);g.fill()
   }else for(const s of [-1,1])g.fillRect(x+4,62+s*44,24,3)
  }
  for(const x of [81,256,431]){
   g.beginPath();g.arc(x,64,42,0,tau);g.fillStyle=bg;g.fill()
   icon(g,i,x,64,x===256?35:22)
  }
  for(const x of [129,306]){
   g.fillStyle=tone
   for(const y of [58,68])g.fillRect(x,y,76,3)
  }
 })
 const upper=[['北 望 台','N O R T H   D E C K'],['南 观 景 廊','S O U T H   D E C K'],
  ['摩 天 轮','S K Y   W H E E L'],['游 园 指 南','P A R K   G U I D E']]
 upper.forEach(([zh,en],i)=>paint(16+i,g=>{
  g.fillStyle=['#5e203b','#104452','#162c50','#4d325a'][i];g.fillRect(0,0,512,128)
  for(const x of [63,449])icon(g,i===3?1:4,x,65,34)
  lettering(g,zh,256,48,49,'#ffedcb',308)
  lettering(g,en,256,96,19,'#ffbf60',304)
  g.strokeStyle='#ffd377';g.lineWidth=3;g.strokeRect(12,10,488,108)
 }))
 sectors.forEach((_,i)=>{
  paint(i,g=>frontage(g,i))
  paint(6+i,g=>shopWindow(g,i,rand))
 })
 paint(12,velvet)
 paint(13,pits)
 paint(14,g=>{
  for(let y=0;y<3;y++)for(let x=0;x<14;x++){
   g.fillStyle=(x+y)%2?'#d9dbd9':'#101721';g.fillRect(x*37,y*43,38,44)
  }
 })
 paint(15,g=>{
  g.fillStyle='#182b3a';g.fillRect(0,0,512,128)
  for(let k=0;k<26;k++){
   g.fillStyle='#4b5d68';g.fillRect(0,4+k*5,512,1.5)
  }
  g.lineWidth=5;g.strokeStyle='#172133';g.strokeRect(126,4,260,120)
  g.fillStyle='#101927';g.fillRect(228,77,56,18)
 })
 function front(b,i,nx,nz,w,display){
  const x=b.x+nx*(b.w/2+.075),z=b.z+nz*(b.d/2+.075)
  const id=b.tag==='cargo'?11:!display&&b.tag!=='pavilion'?15:i===2?12:i===1?13:i+6
  const count=1+(w>7.7&&id!==15&&id!==13?1:0)
  for(let j=0;j<count;j++){
   const a=w*((j+.5)/count-.5)
   face(id,x+nz*a,1.8,z-nx*a,w/count,1.26,nx,nz,id===15?.39:display?.96:.67)
  }
 }
 function checks(x,y,z,w,h,nx,nz){
  const count=Math.ceil(w/1.87)
  for(let j=0;j<count;j++){
   const a=w*((j+.5)/count-.5)
   face(14,x+nz*a,y,z-nx*a,w/count,h,nx,nz,.84)
  }
 }
 function sign(b,i,x,y,z,w,h,nx,nz,display){
  const name=b.tag==='pavilion'&&nx?i:20+(i&3)
  face(name,x,y,z,w,h,nx,nz,display?1.16:.85)
 }
 function side(i,x,y,z,w,h,nx){
  face([6,13,12,9][i],x,y,z,w,h,nx,0,.74)
 }
 function interior(i,x,y,z,w,h,nz,j){
  face(j===0?20+i:j%2===0?15:[6,13,12,9][i],x,y,z,w,h,0,nz,j===0?1:.66)
 }
 return {front,checks,sign,side,interior,finish,face}
}
