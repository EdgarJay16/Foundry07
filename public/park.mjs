// Starbay. All dimensions are in metres, the midway is built on the
// collision layout. The moving wheel and train stay above playable space.
import * as T from 'three/webgpu'

export function amusementPark(scene,{box,link,instance,tank,steel,concrete,glow,drum,V,lite}){
 const scarlet=0xcc3029,cream=0xffedc1,aqua=0x12898c,gold=0xffac1f,plum=0x99405b,navy=0x1a3b50,night=0x162e39,lit=0xffc76a
 const colors=[scarlet,aqua,gold,plum],tau=Math.PI*2
 const palette=(x,z)=>x<0?(z<0?scarlet:aqua):(z<0?navy:plum)
 const sphere=new T.SphereGeometry(.5,12,8),bar=new T.BoxGeometry()
 const ball=(x,y,z,w,h,d,c,m=steel)=>instance(sphere,m,x,y,z,w,h,d,c)
 const spikes=Array.from({length:10},(_,i)=>{const a=i*tau/10,r=i%2?.43:1;return new T.Vector2(Math.sin(a)*r,Math.cos(a)*r)})
 const star=new T.ExtrudeGeometry(new T.Shape(spikes),{depth:.11,bevelEnabled:false})
 const badge=(x,y,z,r)=>instance(star,glow,x,y,z,r,r,r,lit)
 const stripe=new T.CylinderGeometry(.055,1,1,4,1,true,0,tau/16)
 const bunting=new T.ConeGeometry(.22,.47,4)
 const roof=steel.clone();roof.side=T.DoubleSide
 const turn=a=>new T.Quaternion().setFromAxisAngle(V(0,1,0),a)
 function canopy(x,y,z,r,h,tone){
  for(let i=0;i<16;i++){
   const a=i*tau/16,dx=Math.sin(a),dz=Math.cos(a)
   instance(stripe,roof,x,y+h*.5,z,r,h,r,i%2?tone:cream,turn(a))
   const beta=a+tau/32
   instance(bar,steel,x+Math.sin(beta)*r*.98,y-.19,z+Math.cos(beta)*r*.98,r*.403,.41,.19,i%2?cream:tone,turn(beta))
   ball(x+dx*r,y-.37,z+dz*r,.18,.18,.18,lit,glow)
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
  canopy(x,10.73,z,5.95,3.5,tone)
  for(let i=0;i<12;i++){
   const a=i*tau/12,X=x+4.21*Math.cos(a),Z=z+4.21*Math.sin(a)
   const h=i%2?7.88:8.34,t=turn(-a-Math.PI/2)
   tank(X,8.62,Z,.079,4.3,gold)
   const shape=(ax,ay,w,d,c)=>instance(sphere,steel,X-ax*Math.sin(a),h+ay,Z+ax*Math.cos(a),w,d,.45,c,t)
   shape(0,0,1.56,.66,cream);shape(0,.18,.75,.52,scarlet)
   shape(.51,.28,.46,.92,cream);shape(.72,.68,.65,.39,cream)
   shape(.39,.63,.29,.48,navy);shape(-.75,-.17,.22,.9,navy)
   for(const s of [-1,1])shape(s*.44,-.36,.27,.75,cream)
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
   for(const s of [-1,1])tank(x+s*4.5,8.03,z,.46,4.4,gold)
   return
  }
  canopy(x,7.8,z,6.5,2.5,tone)
  for(const s of [-1,1])for(const j of [-1,1])tank(x+s*3.25,6.84,z+3.25*j,.24,1.68,cream)
 }
 function shop(b,palace){
  const {x,y,z,w,h,d,hi}=b,tone=palette(x,z)
  box(x,y,z,w,h,d,tone)
  for(const s of [-1,1]){
   const Z=z+s*d*.5,X=x+s*w*.5
   box(x,1.82,Z,w*.85,1.41,.1,night)
   box(x,1.12,Z,w*.92,.14,.29,cream)
   box(x,1.28,Z,w*.82,.072,.15,gold,glow)
   box(X,1.82,z,.12,1.41,d*.81,night)
   box(X,1.1,z,.22,.17,d*.85,cream)
   for(let dx=.5;dx<w-.1;dx+=1.15){
    box(b.l+dx,1.87,Z,.088,1.56,.18,cream)
    box(b.l+dx,hi-.34,Z,.145,.145,.15,lit,glow)
   }
   for(let dz=.54;dz<d-.25;dz+=1.14){
    box(X,1.8,b.n+dz,.2,1.48,.092,cream)
    box(X,hi-.34,b.n+dz,.14,.14,.14,lit,glow)
   }
   for(const j of [-1,1]){
    box(X,y,z+j*d/2,.19,h+.12,.2,cream)
    box(x,y+j*(h/2-.14),Z,w,.14,.13,gold)
    box(X,y+j*(h/2-.14),z,.14,.14,d,gold)
   }
   if(h>3.9){
    box(x,3.89,Z,w-.52,1.43,.17,cream)
    box(x,3.89,Z,w-.73,1.19,.23,navy)
    for(const k of [-1,0,1])badge(x+k*w*.28,3.9,Z+s*.14,.48)
   }
  }
  box(x,hi,z,w+.54,.17,d+.54,cream)
  const n=Math.ceil(w/.63)
  for(let i=0;i<n;i++)for(const s of [-1,1]){
   box(b.l+w*(i+.5)/n,Math.min(h-.09,2.64),z+s*(d/2+.13),w/n,.36,.53,i%2?cream:scarlet)
  }
  if(palace)attraction(x,z,tone)
 }
 function building(b){
  const {x,y,z,w,h,d,hi,tag}=b
  if(tag==='pavilion'||tag==='relay'||tag==='cargo'){shop(b,tag==='pavilion');return true}
  if(tag==='mast'){
   box(x,y,z,w,h,d,scarlet)
   for(const s of [-1,1])box(x,y+s*1.16,z,w+.043,.52,d+.043,cream)
   box(x,.48,z,w+.18,.96,d+.18,navy)
   return true
  }
  if(tag!=='crate')return false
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
    spoke(p(a,r,z+s*.143),p(b,r,z+s*.143),.077,lit,true)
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
 const moving=[rim,lamps].map((parts,i)=>{
  const mesh=new T.InstancedMesh(bar,i?glow:steel,parts.length)
  mesh.frustumCulled=false
  mesh.castShadow=!i&&!lite
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const color=new T.Color()
  parts.forEach(({c},j)=>mesh.setColorAt(j,color.set(c)))
  scene.add(mesh)
  return {mesh,parts}
 })
 const center=V(0,0,0),identity=new T.Quaternion(),q=new T.Quaternion()
 function track(t,offset=0){
  const radius=1+.031*Math.sin(7*t)
  return V((99*radius+offset)*Math.sin(t),14+6*Math.cos(7*t)+4*Math.sin(11*t),(84*radius+offset)*Math.cos(t))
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
    else ball(p.x,p.y-.1,p.z,.17,.21,.17,lit,glow)
    old=p
   }
  }
 }
 const train=new T.InstancedMesh(bar,steel,12),ahead=V(0,0,1),size=V(1.83,1.2,2.39),windowSize=V(1.71,.59,1.81)
 train.frustumCulled=false
 for(let j=0;j<12;j++)train.setColorAt(j,new T.Color(j%2?night:gold))
 scene.add(train)
 function animate(t){
  rot.setFromAxisAngle(Z,t*.051)
  for(const {mesh,parts} of moving){
   for(let j=0;j<parts.length;j++){
    const a=parts[j]
    center.copy(a.p).applyQuaternion(rot).add(hub)
    if(a.offset)center.add(a.offset)
    matrix.compose(center,a.offset?identity:q.multiplyQuaternions(rot,a.q),a.size)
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
 return {building,rides,animate}
}
