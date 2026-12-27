// Starbay. All dimensions are in metres, the midway is built on the
// collision layout. The moving wheel and train stay above playable space.
import * as T from 'three/webgpu'
import {coasterPoint} from './district.mjs'
import {architecture} from './midway-kit.mjs'
import {midway} from './midway.mjs'
import {lampGlare} from './optics.mjs'

export function amusementPark(scene,{box,link,instance,tank,steel,concrete,glow,drum,V,lite,halo}){
 const stalls=midway(scene,lite),bulbs=[],rimLights=[],fixtures=[]
 const scarlet=0xcc3029,cream=0xffedc1,aqua=0x12898c,gold=0xffac1f,plum=0x99405b,navy=0x1a3b50,night=0x162e39,lit=0xffc76a
 const colors=[scarlet,aqua,gold,plum],tau=Math.PI*2
 const palette=(x,z)=>x<0?(z<0?scarlet:aqua):(z<0?navy:plum)
 const sphere=new T.SphereGeometry(.5,lite?6:9,lite?4:6),bar=new T.BoxGeometry()
 const ball=(x,y,z,w,h,d,c,m=steel)=>instance(sphere,m,x,y,z,w,h,d,c)
 const spikes=Array.from({length:10},(_,i)=>{const a=i*tau/10,r=i%2?.43:1;return new T.Vector2(Math.sin(a)*r,Math.cos(a)*r)})
 const star=new T.ExtrudeGeometry(new T.Shape(spikes),{depth:.11,bevelEnabled:false})
 const badge=(x,y,z,r)=>instance(star,glow,x,y,z,r,r,r,lit)
 const stripe=new T.CylinderGeometry(.055,1,1,4,1,true,0,tau/16)
 const bunting=new T.ConeGeometry(.22,.47,4)
 const roof=steel.clone();roof.side=T.DoubleSide
 const turn=a=>new T.Quaternion().setFromAxisAngle(V(0,1,0),a)
 // A few nearby bulbs light moving actors and hard-edged trim. The baked
 // pools below every lamp remain in place as the two active slots change.
 const pools=Array.from({length:lite?0:2},()=>{
  const lamp=new T.PointLight(0xffc481,0,7.5,1.89)
  scene.add(lamp);return {lamp,site:null}
 })
 function localLights(view,now){
  if(!view||!pools.length)return
  const dt=Math.min(.1,Math.max(0,now-(localLights.last??now)))
  localLights.last=now
  let last=null
  for(const slot of pools){
   const L=slot.lamp
   let best=9.5*9.5,site=null
   for(const light of fixtures){
    if(light===last)continue
    const d=view.distanceToSquared(light.p)*(light===slot.site?.77:1)
    if(d<best){best=d;site=light}
   }
   last=site
   if(site!==slot.site&&L.intensity<.28){
    slot.site=site
    if(site){L.position.copy(site.p);L.color.setHex(site.c)}
   }
   const strength=site&&site===slot.site?site.power*Math.min(1,(90.25-best)*.024):0
   L.intensity+=(strength-L.intensity)*(1-Math.exp(-dt*15))
  }
 }
 function canopy(x,y,z,r,h,tone){
  for(let i=0;i<16;i++){
   const a=i*tau/16,dx=Math.sin(a),dz=Math.cos(a)
   instance(stripe,roof,x,y+h*.5,z,r,h,r,i%2?tone:cream,turn(a))
   const beta=a+tau/32
   instance(bar,steel,x+Math.sin(beta)*r*.98,y-.19,z+Math.cos(beta)*r*.98,r*.403,.41,.19,i%2?cream:tone,turn(beta))
   ball(x+dx*r,y-.37,z+dz*r,.18,.18,.18,lit,glow)
   bulbs.push([x+dx*(r+.116),y-.39,z+dz*(r+.116),0xa45021,1.81])
  }
  tank(x,y+h+.7,z,.128,1.7,gold)
  ball(x,y+h+1.65,z,.43,.43,.43,gold)
  box(x+.67,y+h+1.02,z,1.4,.72,.056,tone)
 }
 function pavilion(x,z,tone){
  // A raised carousel on the north plaza. Alternating horses facing
  // tangent to the platform, with individual poles, saddle and mane.
  tank(x,6.28,z,11,.58,tone)
  tank(x,6.58,z,10.9,.09,cream)
  tank(x,8.48,z,2.6,3.8,cream)
  for(const y of [6.71,7.01,9.9,10.29]){
   tank(x,y,z,2.84,.12,gold)
   for(let i=0;i<8;i++)bulbs.push([x+1.51*Math.cos(i*tau/8),y,z+1.51*Math.sin(i*tau/8),0x8d4615,2])
  }
  for(let k=0;k<40;k++){
   const a=k*tau/40,b=(k+1)*tau/40
   const at=(t,h)=>[x+5.36*Math.cos(t),h,z+5.36*Math.sin(t)]
   link(at(a,7.39),at(b,7.39),.06,gold)
   link(at(a,6.54),at(a,7.4),.048,cream)
   if(!(k%2))ball(...at(a,6.32),.155,.155,.155,lit,glow)
  }
  canopy(x,10.73,z,5.95,3.5,tone)
  for(let i=0;i<12;i++){
   const a=i*tau/12,X=x+4.21*Math.cos(a),Z=z+4.21*Math.sin(a)
   const h=i%2?7.88:8.34,t=turn(-a-Math.PI/2)
   tank(X,8.95,Z,.079,4.86,gold)
   tank(X,6.67,Z,.4,.19,gold)
   tank(X,10.34,Z,.26,.28,cream)
   const shape=(ax,ay,w,d,c)=>instance(sphere,steel,X-ax*Math.sin(a),h+ay,Z+ax*Math.cos(a),w,d,.45,c,t)
   shape(0,0,1.56,.66,cream);shape(0,.18,.75,.52,scarlet)
   shape(.51,.28,.46,.92,cream);shape(.72,.68,.65,.39,cream)
   shape(.39,.63,.29,.48,navy);shape(-.75,-.17,.22,.9,navy)
   for(const s of [-1,1])for(const side of [-1,1]){
    const leg=(d,y)=>[X-d*Math.sin(a)+side*.13*Math.cos(a),h+y,Z+d*Math.cos(a)+side*.13*Math.sin(a)]
    link(leg(s*.43,-.18),leg(s*.57,-.46),.164,cream)
    link(leg(s*.57,-.46),leg(s*.49,-.74),.125,cream)
    ball(...leg(s*.49,-.76),.199,.156,.206,navy)
   }
   shape(.62,.907,.118,.246,cream)
   shape(.48,.84,.13,.22,cream)
   for(const s of [-1,1])ball(X-.76*Math.sin(a)+s*.198*Math.cos(a),h+.72,Z+.76*Math.cos(a)+s*.198*Math.sin(a),.074,.074,.074,night)
  }
 }
 // Select distinct rooftop landmarks over the four covered arcades.
 function attraction(x,z,tone){
  if(x<0&&z<0){pavilion(x,z,tone);return}
  if(x>0&&z>0){
   for(let i=0;i<5;i++){
    const X=x+(i-2)*1.73,Z=z+(i%2?1.3:-.61),Y=i%2?10:8.79
    tank(X,7.42,Z,.18,Y-5.3,cream)
    const angle=new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2)
    for(let j=0;j<6;j++)instance(drum,steel,X,Y,Z,3.4-j*.54,.53+j*.037,3.4-j*.54,j%2?cream:colors[i%4],angle)
   }
   return
  }
  if(x>0){
   for(let i=-3;i<=3;i++)box(x+i*1.31,7.35,z,1.24,5.2-.86*Math.abs(i),.94,i%2?cream:scarlet)
   badge(x,10.1,z+.66,3.48)
   // The marquee faces both the central wheel and the north approach.
   const q=turn(-Math.PI/2)
   instance(star,glow,x-3.42,10.08,z,2.45,2.45,2.45,q)
   box(x-3.02,8.57,z,.62,3.47,.58,gold)
   for(const side of [-1,1])for(let j=0;j<3;j++){
    const h=5.1-j*.78
    box(x-2.98,6+h*.5,z+side*(1.02+j*.86),.6,h,.76,j%2?plum:navy)
    box(x-3.29,6+h*.5,z+side*(1.02+j*.86),.062,h-.36,.127,lit,glow)
   }
   for(const s of [-1,1])tank(x+s*4.5,8.03,z,.46,4.4,gold)
   return
  }
 }
 const {shop,cover,perimeter}=architecture({box,link,tank,ball,instance,glow,steel,V,bulbs,lite,stalls,canopy,attraction})
 function building(b){
  const {x,y,z,w,h,d,lo,hi,tag}=b
  if(tag==='seawall'){perimeter(b);return true}
  if(tag==='stall')return true
  if(tag==='pavilion'||tag==='relay'||tag==='cargo'){
   shop(b)
   for(const side of [-1,1]){
    const p=V(x,2.29,z+side*(d*.5+.72))
    fixtures.push({p,c:x<0&&z>0?0x74ddff:x>0&&z>0?0xff8aa1:0xffba69,power:15.5})
   }
   return true
  }
  if(tag==='strut'){
   box(x,y,z,w,h,d,navy)
   for(const j of [-1,1]){
    box(x,y+j*.95,z,w+.071,.25,d+.071,gold)
    box(x,y,z+j*d*.5,.13,h*.48,.093,lit,glow)
   }
   return true
  }
  if(tag==='lookout'||tag==='routeBoard'){
   // Neon ticket cabinets and the two observation kiosks share corner
   // extrusions. Keep their signs flush so players can peek around them.
   const tower=tag==='lookout',under=Math.abs(x)===7&&!tower
   const color=(tower||under)?z<0?scarlet:aqua:palette(x,z)
   const band=(x>0?2:0)+(z>0?1:0)
   box(x,y,z,w,h,d,color)
   for(const [v,c,t] of [[lo+.16,night,.32],[lo+.38,gold,.089],[hi-.24,navy,.29]]){
    box(x,v,z,w+.062,t,d+.062,c)
   }
   for(const s of [-1,1]){
    for(const j of [-1,1])box(x+s*(w*.5-.056),y,z+j*(d*.5-.056),.134,h,.134,cream)
    for(const axis of [0,1]){
     const nx=s*axis,nz=s*(1-axis),len=(nx?d:w)-.29
     const X=x+nx*(w/2+.04),Z=z+nz*(d/2+.04)
     box(X,hi-.18,Z,nx?.07:len,.076,nx?len:.07,lit,glow)
     if(len<1.48)continue
     const width=Math.min(len,4.44)
     const display=nx?nx*x<0:nz*z<0
     if(tower&&nz&&Math.sign(z)===nz*Math.sign(x)){
      stalls.face(z<0?16:17,X,y+.21,Z,width,.68,nx,nz,1.14)
     }else if(display&&len>=2.52){
      // Deep prize bays belong to the midway; plainer backs face the
      // service lanes. Cabinet fronts are a graphic, not another sign.
      const design=under?20+band:band===2?12:band===1?13:6+band
      stalls.face(design,X,y+.067,Z,width,Math.min(1.36,h-.87),nx,nz,.93)
      for(const j of [-1,1])box(X+nz*j*width*.31,y+.04,Z-nx*j*width*.31,.066,h-.72,.066,navy)
     }else{
      for(let j=-1;j<=1;j++){
       const v=lo+.647+(h-1.16)*(j+1)*.5
       box(X,v,Z,nx?.056:width*.85,.066,nx?width*.85:.056,j===0?gold:navy)
      }
      if(len>2.08)stalls.face(20+band,X+nx*.038,y+.13,Z+nz*.038,width*.74,.467,nx,nz,.85)
     }
     if(tower||len>3)bulbs.push([X+nx*.12,hi-.18,Z+nz*.12,0x974f21,2.43])
     if(len>2.13)box(X,lo+.52,Z,nx?.076:width,.073,nx?width:.076,gold)
    }
   }
   if(tower){
    canopy(x,hi+.41,z,1.87,1.48,color)
    tank(x,hi+.21,z,1,.42,navy)
   }else if(!under&&Math.abs(x)>20&&Math.abs(z)>7){
    // Bolted lamps stand above the outer service cabinets. Avoid poles
    // in the route around them and give the long flanks their own key.
    const c=band===1?0x68cce5:band===3?0xff9586:0xffbc5b
    tank(x,hi+.88,z,.144,1.77,night)
    for(const j of [-1,1]){
     const P=[x+j*1.19,hi+1.73,z]
     link([x,hi+1,z],P,.106,night);link([x,hi+1.73,z],P,.126,gold)
     tank(P[0],P[1],z,.64,.118,navy)
     ball(P[0],P[1]-.181,z,.41,.32,.41,c,glow)
     bulbs.push([P[0],P[1]-.29,z,band===1?0x367391:0xa65325,3.89])
    }
    fixtures.push({p:V(x,hi+1.33,z),c,power:36})
   }
   return true
  }
  if(tag==='mast'){
   box(x,y,z,w,h,d,scarlet)
   for(const s of [-1,1])box(x,y+s*1.16,z,w+.043,.52,d+.043,cream)
   box(x,.48,z,w+.18,.96,d+.18,navy)
   for(const s of [-1,1]){
    box(x,3.17,z+s*(d*.5+.022),.085,2.2,.053,lit,glow)
    bulbs.push([x,3.31,z+s*(d*.5+.113),0xc9692e,2.8])
   }
   return true
  }
  if(tag!=='crate')return false
  if(cover(b))return true
  // Crash barriers and closed merchandise chests.
  const tint=palette(x,z)
  box(x,y,z,w,h,d,tint)
  for(const s of [-1,1]){
   box(x,y+s*(y-.1),z,w+.065,.14,d+.065,cream)
   box(x,y,z+s*d/2,w,.14,.065,gold)
   box(x+s*w/2,y,z,.07,.14,d,gold)
   for(const j of [-1,1])box(x+s*(w/2-.18),y,z+j*d/2,.125,h,.085,navy)
   badge(x,y,z+s*(d/2+.06),.32)
  }
  return true
 }

 // Wheel, rim lamps and suspended cabins share two moving batches. Offsets
 // in a cabin stay vertical, while spoke orientation follows the axle.
 const rim=[],lamps=[],Z=V(0,0,1),hub=V(0,23.6,0),rot=new T.Quaternion(),matrix=new T.Matrix4()
 const r=17.4
 function spoke(a,b,size,c,light=false){
  const v=b.clone().sub(a)
  ;(light?lamps:rim).push({p:a.clone().lerp(b,.5),q:new T.Quaternion().setFromUnitVectors(V(0,1,0),v.clone().normalize()),size:V(size,v.length(),size),c})
 }
 function wheel(){
  for(const s of [-1,1]){
   for(const d of [-1,1]){
    link([4.8*s,4.4,4.8*d],[0,23.6,2.64*d],.81,scarlet,steel,drum)
    link([4.8*s,4.4,4.8*d],[0,23.6,3.8*d],.21,cream)
   }
   link([-3.44,10,s*4.17],[3.44,10,s*4.17],.49,scarlet)
   link([0,23.6,0],[0,23.6,4.1*s],3.19,navy,steel,drum)
   badge(0,23.6,s*4.2,1.4)
  }
  for(let i=0;i<72;i++){
   const a=i*tau/72,b=a+tau/72
   const p=(a,r,z)=>V(Math.sin(a)*r,Math.cos(a)*r,z)
   for(const s of [-1,1]){
    const z=s*1.2
    spoke(p(a,r,z),p(b,r,z),.24,scarlet)
    spoke(p(a,r-1,z),p(b,r-1,z),.18,cream)
    spoke(p(a,r,z),p(b,r-1,z),.106,cream)
    spoke(p(a,r,z+s*.143),p(b,r,z+s*.143),.112,i%12<6?lit:0xff5941,true)
    if(i%2===0)rimLights.push([...p(a,r,z+s*.24).toArray(),0xcb6925,2.74])
    if(!(i%3)){
     spoke(p(a,3.7,z+s*.12),p(a,14.8,z+s*.12),.084,i%6?0x50f2ff:0xffa057,true)
     for(const l of [3.71,14.83])rimLights.push([...p(a,l,z+s*.21).toArray(),i%6?0x3383af:0xab4220,2])
    }
    if(i%3===0){
     spoke(p(a,1,z),p(a,r,z),.14,cream)
     spoke(p(a,1,z),p(a+.24,r-1,z),.083,aqua)
     spoke(p(a,1,z),p(a-.24,r-1,z),.083,aqua)
    }
   }
   if(i%4!==0)continue
   spoke(p(a,r,1.35),p(a,r,-1.35),.19,ironBlue)
   const c=colors[i/4%4]
   function cabin(x,y,z,w,h,d,color,light=false){
    ;(light?lamps:rim).push({p:p(a,r,0),offset:V(x,y,z),size:V(w,h,d),c:color})
   }
   cabin(0,-1.62,0,2.16,1.18,1.89,night)
   cabin(0,-.82,0,2.48,.28,2.13,c)
   cabin(0,-.97,0,2.38,.098,2,lit,true)
   cabin(0,-2.25,0,2.25,.73,2,c)
   cabin(0,-2.48,0,2.28,.15,2.04,cream)
   for(const s of [-1,1]){
    cabin(0,-.4,s*.86,.16,.81,.16,ironBlue)
    for(const j of [-1,1])cabin(j*1.09,-1.45,s*.94,.12,1.13,.11,cream)
   }
  }
 }
 const ironBlue=0x386078
 wheel()
 const circuit=glow.clone(),live=circuit.color.clone()
 const moving=[rim,lamps].map((parts,i)=>{
  // The rim is a rigid wheel. Upload it once and rotate the parent,
  // only suspended gondolas need per-frame transforms.
  const rigid=parts.filter(p=>!p.offset)
  parts=parts.filter(p=>p.offset)
  const frame=new T.InstancedMesh(bar,i?circuit:steel,rigid.length)
  frame.position.copy(hub)
  frame.castShadow=!i&&!lite
  rigid.forEach(({p,q,size,c},index)=>{
   frame.setMatrixAt(index,matrix.compose(p,q,size))
   frame.setColorAt(index,new T.Color(c))
  })
  scene.add(frame)
  const mesh=new T.InstancedMesh(bar,i?circuit:steel,parts.length)
  mesh.frustumCulled=false
  mesh.castShadow=!i&&!lite
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const color=new T.Color()
  parts.forEach(({c},j)=>mesh.setColorAt(j,color.set(c)))
  scene.add(mesh)
  return {mesh,parts,frame}
 })
 const neon=lampGlare(rimLights,halo)
 neon.position.copy(hub);scene.add(neon)
 const center=V(0,0,0),identity=new T.Quaternion(),q=new T.Quaternion()
 function track(t,offset=0){
  const {x,y,z}=coasterPoint(t,offset)
  return V(x,y,z)
 }
 function rides(){
  // Track follows an ellipse outside the retaining wall.
  const N=lite?160:288
  for(let k=0;k<N;k++){
   const a=k*tau/N,b=a+tau/N
   const rail=(a,s)=>track(a,s).toArray()
   for(const s of [-1,1])link(rail(a,s),rail(b,s),.32,scarlet)
   link(rail(a,-1.35),rail(a,1.35),.29,gold)
   const [x,y,z]=rail(a,0)
   if(!(k%5)){
    link([x,0,z],[x,y,z],.61,navy)
    link([x,0,z],rail((k+5)*tau/N,0),.26,navy)
   }
  }
  // Festoon lights over the two flanking lanes.
  for(const s of [-1,1])for(const j of [-1,1]){
   const begin=V(s*18,4.75,j*18),end=V(s*46,6.28,j*28)
   let old=begin
   for(let i=1;i<=32;i++){
    const p=begin.clone().lerp(end,i/32);p.y-=1.16*Math.sin(i*Math.PI/32)
    link(old.toArray(),p.toArray(),.048,night)
    if(i%2)instance(bunting,steel,p.x,p.y-.21,p.z,1,1,1,colors[(i-1)/2%4],new T.Quaternion(1,0,0,0))
    else{
     ball(p.x,p.y-.1,p.z,.17,.21,.17,lit,glow)
     if(!lite)bulbs.push([p.x,p.y-.22,p.z,0x974f21,1.64])
    }
    old=p
   }
  }
  for(const s of [-1,1]){
   // Pair of scalloped light chains over the two decks. Leave sufficient
   // clearance for jumping at the exact centre of the capture pad.
   for(const j of [-1,1]){
    const Z=s*27+j*.83
    for(let i=0;i<24;i++){
     const point=t=>[-6.52+13.04*t,6.19-.61*Math.sin(Math.PI*t),Z]
     const a=point(i/24)
     link(a,point((i+1)/24),.032,night)
     ball(a[0],a[1]-.113,Z,.172,.215,.172,i%4?lit:0x87dbef,glow)
     if(i%4===1)bulbs.push([a[0],a[1]-.16,Z,0xaf5b1b,2.53])
    }
   }
  }
 }
 function lightUp(){
  stalls.finish()
  scene.add(lampGlare(bulbs,halo))
 }
 const train=new T.InstancedMesh(bar,steel,12),ahead=V(0,0,1),size=V(1.83,1.2,2.39),windowSize=V(1.71,.59,1.81)
 train.frustumCulled=false
 for(let j=0;j<12;j++)train.setColorAt(j,new T.Color(j%2?night:gold))
 scene.add(train)
 let powered=1,lastUpdate=0
 function animate(t,view,operation){
  localLights(view,t)
  // The rim is on emergency power until the team delivers each core.
  // Keep walkways readable, even when every objective is still offline.
  const goal=operation?Math.min(1,.19+.37*operation.legs+(operation.step?.078:0)):1
  powered+=(goal-powered)*(1-Math.exp(-Math.max(0,t-lastUpdate)*2.32))
  lastUpdate=t
  circuit.color.copy(live).multiplyScalar(powered)
  neon.material.opacity=powered
  rot.setFromAxisAngle(Z,t*.051)
  neon.quaternion.copy(rot)
  for(const {mesh,parts,frame} of moving){
   frame.quaternion.copy(rot)
   for(let j=0;j<parts.length;j++){
    const a=parts[j]
    center.copy(a.p).applyQuaternion(rot).add(hub)
    center.add(a.offset)
    matrix.compose(center,identity,a.size)
    mesh.setMatrixAt(j,matrix)
   }
   mesh.instanceMatrix.needsUpdate=true
  }
  for(let j=0;j<6;j++){
   const k=t*.157-j*.029,P=track(k)
   q.setFromUnitVectors(ahead,track(k+.01).sub(P).normalize())
   P.y+=.83
   train.setMatrixAt(j*2,matrix.compose(P,q,size))
   P.y+=.83
   train.setMatrixAt(j*2+1,matrix.compose(P,q,windowSize))
  }
  train.instanceMatrix.needsUpdate=true
 }
 animate(0)
 return {building,rides,animate,lightUp}
}
