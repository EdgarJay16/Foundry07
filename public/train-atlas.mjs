// Runtime art is painted into two atlases. All geometry and wear placement
// uses the same dimensions as the authoritative train plan.
import * as T from 'three/webgpu'
import {carLength} from './train.mjs'

const text=(c,line,x,y,size,color,width)=>{
 c.fillStyle=color
 c.font='800 '+size+'px "Microsoft YaHei", "Segoe UI", sans-serif'
 c.fillText(line,x,y,width)
}
const generator=(s)=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
const paper=(w,h)=>{
 const cvs=document.createElement('canvas')
 cvs.width=w;cvs.height=h
 const ctx=cvs.getContext('2d',{alpha:false})
 return ctx
}
function weather(c,width,height){
 const image=c.getImageData(0,0,width,height),out=image.data
 const rand=generator(42110)
 for(let y=0,j=0;y<height;y++){
  let scratch=rand()-.5
  for(let x=0;x<width;x++,j+=4){
   scratch=.84*scratch+.16*(rand()-.5)
   const grain=(rand()-.5)*11+scratch*23
   out[j]+=grain;out[j+1]+=grain;out[j+2]+=grain
  }
 }
 c.putImageData(image,0,0)
}
function texture(c,level){
 const t=new T.CanvasTexture(c.canvas)
 t.colorSpace=T.SRGBColorSpace;t.anisotropy=[2,4,8,12][level]
 return t
}
export const labels={
 // Column, row. Artwork slots are 4:1.
 A:[0,0],B:[0,1],C:[0,2],D:[0,3],E:[0,4],
 express:[0,5],climb:[0,6],risk:[0,7],
 fan:[1,0],parcel:[1,1],door:[1,2],caution:[1,3],
 pressure:[1,4],vent:[1,5],breaker:[1,6],stencil:[1,7]
}
function plates(level){
 const scale=level>0?1:.625,W=512,H=128,c=paper(W*2*scale,H*8*scale)
 c.scale(scale,scale)
 const cream='#ece7d8',navy='#142735',amber='#f7bc3b',red='#b34326'
 const board=(tag,base=navy,edge=cream)=>{
  const [x,y]=labels[tag]
  c.setTransform(scale,0,0,scale,x*W*scale,y*H*scale)
  c.fillStyle=base;c.fillRect(0,0,W,H)
  c.strokeStyle=edge;c.lineWidth=3;c.strokeRect(9,9,W-18,H-18)
 }
 for(let j=0;j<5;j++){
  const name=['东端邮运','东行李车','中枢货舱','西行李车','西端邮运'][j]
  board('ABCDE'[j],j===2?'#802b21':navy)
  text(c,'0'+(j+1),23,96,94,amber,134)
  c.fillStyle=cream;c.fillRect(156,24,4,80)
  text(c,name,189,72,54,cream,285)
  text(c,['EAST MAIL','EAST BAGGAGE','TRANSFER','WEST BAGGAGE','WEST MAIL'][j],190,103,23,cream,280)
 }
 board('express',cream,navy)
 for(let j=0;j<3;j++){
  c.fillStyle=j===1?red:navy
  const x=21+j*31
  c.beginPath();c.moveTo(x,94);c.lineTo(x+29,39);c.lineTo(x+53,39);c.lineTo(x+24,94);c.fill()
 }
 text(c,'海 峡 特 快',150,68,49,navy,324)
 text(c,'S T R A I T    E X P R E S S',155,103,25,red,327)
 board('climb',amber,navy)
 text(c,'上车顶',119,76,60,navy,237)
 text(c,'ROOF   ACCESS',121,105,25,navy,283)
 c.fillStyle=navy
 for(let i=0;i<4;i++)c.fillRect(30+i*14,88-i*14,14,14+i*14)
 text(c,'↑',373,88,100,navy,90)
 board('risk',red)
 text(c,'禁止跨越',23,83,57,cream,257)
 text(c,'OPEN',324,57,41,cream,163)
 text(c,'EDGE',324,99,41,cream,163)
 board('fan','#20282c','#888a85')
 for(let j=0;j<10;j++)for(let k=0;k<32;k++){
  c.fillStyle=k%6===0?'#536064':'#11191c';c.fillRect(17+k*15,15+j*10,12,7)
 }
 board('parcel',cream,navy)
 text(c,'海峡货运',22,58,42,navy,204)
 text(c,'FREIGHT    /    07',23,97,25,navy,216)
 c.fillStyle=navy
 for(let j=0;j<24;j++)c.fillRect(258+j*9.6,27,j%3===0?7:3,71)
 board('door',amber,navy)
 text(c,'当心坠落',25,84,57,navy,299)
 text(c,'DANGER',325,76,34,navy,151)
 board('caution',amber,navy)
 c.save();c.beginPath();c.rect(12,12,488,104);c.clip()
 for(let j=-2;j<7;j++){c.fillStyle=navy;c.beginPath();const x=91*j;c.moveTo(x,120);c.lineTo(x+82,8);c.lineTo(x+125,8);c.lineTo(x+43,120);c.fill()}
 c.restore()
 board('pressure','#263b41','#778489')
 for(let k=0;k<4;k++){
  const x=72+k*123
  c.fillStyle=cream;c.beginPath();c.arc(x,64,45,0,Math.PI*2);c.fill()
  c.strokeStyle=navy;c.lineWidth=3
  for(let j=0;j<15;j++){const a=.57+j*.143;c.beginPath();c.moveTo(x+Math.cos(a)*31,68-Math.sin(a)*31);c.lineTo(x+Math.cos(a)*39,68-Math.sin(a)*39);c.stroke()}
  c.strokeStyle=red;c.lineWidth=5;c.beginPath();c.moveTo(x,69);c.lineTo(x+11*(k-1),42);c.stroke()
 }
 board('vent','#d1d0bf',navy)
 text(c,'通风机组',28,85,54,navy,298)
 text(c,'HVAC',333,84,43,red,140)
 board('breaker',cream,red)
 text(c,'高压危险',22,82,58,red,275)
 text(c,'DC',341,57,36,navy,155)
 text(c,'750 V',341,102,41,navy,155)
 board('stencil',navy,cream)
 text(c,'海峡特快',28,83,55,cream,267)
 text(c,'SE 07',330,85,56,amber,153)
 weather(c,c.canvas.width,c.canvas.height)
 return texture(c,level)
}
function surfaces(plan,level){
 const W=level>=2?416:256,H=level>=2?1472:896,c=paper(W*5,H*2)
 const r=generator(1285),rect=(color,x,z,w,d)=>{c.fillStyle=color;c.fillRect(x,z,w,d)}
 for(let car=-2;car<=2;car++)for(const roof of [0,1]){
  const center=car*carLength
  c.save()
  c.translate((car+2.5)*W,(roof+.5)*H)
  c.scale(W/5.2,H/carLength)
  c.translate(0,-center)
  const start=center-carLength*.5
  c.beginPath();c.rect(-2.6,start,5.2,carLength);c.clip()
  rect(roof?'#788589':'#53616a',-2.6,start,5.2,carLength)
  // Galvanized panels, countersunk fixings and raised tread runs.
  for(let j=0;j<8;j++)for(let k=0;k<4;k++){
   const x=-2.6+1.3*k,z=start+j*2.3
   rect('rgba(24,31,33,'+(r()*.15)+')',x,z,1.3,2.3)
   rect('#313e413f',x,z,.031,2.3)
   rect('#d7d7c952',x+.029,z,.017,2.3)
   rect('#222a2d85',x,z,1.3,.019)
   rect('#beccce55',x,z+.02,1.3,.013)
   for(const dx of [.085,1.205])for(let a=.095;a<2.3;a+=.52){
    c.fillStyle='#273030aa';c.beginPath();c.arc(x+dx,z+a,.024,0,Math.PI*2);c.fill()
    rect('#e2e5dc8a',x+dx-.012,z+a+.006,.025,.013)
   }
  }
  for(const d of [-1,1]){
   const x=d*(roof?2.269:1.29)
   rect(roof?'#f3aa31':'#dec98f',x-.036,start,.072,carLength)
   rect('#252e304e',x+d*.085,start,.021,carLength)
   for(let dz=.1;dz<carLength;dz+=.215){
    rect('#222c3355',d*.716-.39,start+dz,.78,.025)
    rect('#d4d9dd33',d*.716-.39,start+dz+.024,.78,.016)
   }
  }
  if(Math.abs(car)===2){
   // The two loading zones use the same markings, including on an
   // unoccupied start. Only actual weapons get a dynamic pickup marker.
   const z=Math.sign(car)*41.215
   rect('#a5aa9be1',-1.39,z-.89,2.78,1.78)
   for(let i=-7;i<=7;i++)rect('#49555955',-1.39,z+.105*i,2.78,.016)
   for(const sign of [-1,1]){
    rect('#22313584',-1.39,z+sign*.89-.026,2.78,.052)
    rect('#27343584',sign*1.39-.026,z-.89,.052,1.78)
    for(const dir of [-1,1]){
     const x=dir===1?.98:-1.39
     rect('#ecad47',x,z+sign*.89-.037,.41,.074)
     rect('#ecad47',dir*1.39-.037,z+(sign>0?.59:-.89),.074,.3)
    }
   }
   rect('#35444b66',-.012,z-.86,.024,1.72)
   rect('#35444b66',-1.35,z-.012,2.7,.024)
  }
  if(roof)for(const s of plan.stairs){
   const z1=s.z-.49*s.dir,d=5.89
   c.strokeStyle='#ffb624';c.lineWidth=.095
   c.strokeRect(s.x-1.092,s.dir>0?z1-.094:z1-d-.094,2.184,d+.188)
  }
  if(!roof&&Math.abs(car)<=1)for(const s of [-1,1]){
   c.save();c.translate(s*2.15,center);c.scale(s,1)
   rect('#272c2e',-.19,-1.1,.46,2.2)
   for(let k=-1;k<1;k+=.26){
    c.fillStyle='#f8a927';c.beginPath();c.moveTo(-.18,k);c.lineTo(.26,k+.135);c.lineTo(.26,k+.246);c.lineTo(-.18,k+.111);c.fill()
   }
   c.restore()
  }
  for(let i=0;i<1600;i++){
   const x=r()*5.2-2.6,z=start+r()*carLength
   rect(r()>.67?'#c0c6c245':'#1d25274a',x,z,.005+r()*.025,.04+r()**4*.44)
  }
  // Baked contact fields align with both sides of every ventilation unit
  // and with the stair and cargo volumes on the lower level.
  for(const p of plan.parts){
   if(Math.abs(p.z-center)>12||Math.abs(p.y-p.h/2-roof*3.2)>.02||p.tag==='deck')continue
   for(let j=0;j<8;j++){
    const r=.01+j*j*.0045
    rect(p.kind==='step'?'#18171708':'#10171820',p.x-p.w*.5-r,p.z-p.d*.5-r,p.w+2*r,p.d+2*r)
   }
  }
  if(!roof){
   const edge=c.createLinearGradient(-2.6,0,2.6,0)
   edge.addColorStop(0,'#101c25ad');edge.addColorStop(.265,'#101c2500')
   edge.addColorStop(.735,'#101c2500');edge.addColorStop(1,'#101c25ad')
   rect(edge,-2.6,start,5.2,carLength)
  }
  c.restore()
 }
 weather(c,c.canvas.width,c.canvas.height)
 return texture(c,level)
}
export function trainMaterials(plan,textures,level){
 const hull=new T.MeshStandardNodeMaterial({map:textures[7],vertexColors:true,metalness:.28,roughness:.83,roughnessMap:textures[9]})
 if(level>0){
  hull.normalMap=textures[8];hull.normalScale.set(.38,.38)
 }
 const floor=new T.MeshStandardNodeMaterial({map:surfaces(plan,level),vertexColors:true,metalness:.32,roughness:.59})
 const cloth=new T.MeshStandardNodeMaterial({map:textures[13],vertexColors:true,metalness:.02,roughness:.85})
 const lamp=new T.MeshBasicNodeMaterial({vertexColors:true})
 const paint=new T.MeshStandardNodeMaterial({map:plates(level),vertexColors:true,roughness:.67,metalness:.11})
 const pane=new T.MeshStandardNodeMaterial({map:textures[7],vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.155,roughness:.25,metalness:.64,depthWrite:false})
 const far=new T.MeshBasicNodeMaterial({vertexColors:true,map:textures[4]})
 return {hull,floor,cloth,lamp,paint,pane,far}
}

// The original sky is graded for a walled freight yard. Bring only its
// visible lower hemisphere into a continuous marine haze on the bridge.
const coastalSkies=new WeakMap()
export function estuarySky(scene){
 const image=scene.background.image
 if(coastalSkies.has(image)){scene.background=coastalSkies.get(image);return}
 const w=image.width,h=image.height,c=paper(w,h)
 c.drawImage(image,0,0,w,h)
 const fog=c.createLinearGradient(0,h*.475,0,h*.57)
 fog.addColorStop(0,'rgba(240,215,184,0)')
 fog.addColorStop(.26,'#e5d1b9')
 fog.addColorStop(.46,'#c2cacc')
 fog.addColorStop(1,'#8497a5')
 c.fillStyle=fog;c.fillRect(0,h*.475,w,h*.53)
 const t=texture(c,0)
 t.mapping=T.EquirectangularReflectionMapping
 coastalSkies.set(image,t)
 scene.background=t
}
// Periodic multi-octave normal field. Mesh panel seams must never be
// sampled as ripples. The same water texture repeats on both boundaries.
let waveNormals
export function swell(){
 if(waveNormals)return waveNormals
 const size=256,N=size*size,heights=new Float32Array(N),r=generator(2237151)
 const pixels=new Uint8Array(N*4)
 for(const freq of [8,16,32,64,128]){
  const noise=Float32Array.from({length:freq*freq},()=>r()-.5),mask=freq-1
  const at=(x,z)=>noise[(z&mask)*freq+(x&mask)]
  const cubic=x=>x*x*(3-2*x)
  for(let j=0;j<size;j++){
   const v=j*freq/size,v0=v|0,t=cubic(v-v0)
   for(let i=0;i<size;i++){
    const u=i*freq/size,u0=u|0,s=cubic(u-u0)
    heights[j*size+i]+=((at(u0,v0)*(1-s)+at(u0+1,v0)*s)*(1-t)+(at(u0,v0+1)*(1-s)+at(u0+1,v0+1)*s)*t)/freq
   }
  }
 }
 const h=(i,j)=>heights[(i&255)+(j&255)*size]
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const k=(i+j*size)*4
  pixels[k]=Math.max(0,Math.min(255,128+4500*(h(i+1,j)-h(i-1,j))))
  pixels[k+1]=Math.max(0,Math.min(255,128+4500*(h(i,j+1)-h(i,j-1))))
  pixels[k+3]=255
 }
 const t=new T.DataTexture(pixels,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return waveNormals=t
}
