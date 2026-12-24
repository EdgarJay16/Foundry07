// Authoritative contact geometry only. No local hit prediction, damage or
// collision changes. Draw all active droplets/chips and sparks in two batches.
import * as T from 'three/webgpu'
import {guns,rng,clamp,trace} from './world.mjs'
import {ease} from './recoil.mjs'

const V=(...xyz)=>new T.Vector3(...xyz)
const up=V(0,1,0),right=V(1,0,0),axis=V(0,0,1)
const palettes={
 metal:[0xffac44,0xffdb77,0xff7433],armor:[0x56bcff,0xd1f6ff,0x67efff],
 body:[0x901221,0xac1820,0x600916,0xcf2525],stone:[0xc2aa8e,0x715949,0xa58263]
}
export function contactEffects(scene,vapor){
 const limit=384
 const shape=new T.IcosahedronGeometry(1,0)
 function batch(bright){
  const material=new T.MeshBasicMaterial(bright?{blending:T.AdditiveBlending,transparent:true,depthWrite:false}:{})
  const mesh=new T.InstancedMesh(shape,material,limit)
  mesh.name=bright?'Impact glints':'Impact fragments'
  mesh.setColorAt(0,new T.Color())
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh)
  return mesh
 }
 const glints=batch(true),chips=batch(false)
 const particles=Array.from({length:limit},()=>({at:V(),v:V(),color:new T.Color(),life:0}))
 const haze=Array.from({length:12},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({alphaMap:vapor,transparent:true,depthWrite:false}))
  sprite.visible=false;scene.add(sprite)
  return {sprite,at:V(),v:V(),life:0}
 })
 // One short-lived stain per burst on a traced solid behind or below the
 // target. A single fixed batch bounds their cost during long belt bursts.
 const marks=new T.InstancedMesh(new T.CircleGeometry(1,9),new T.MeshBasicMaterial({
  color:0x650c13,transparent:true,opacity:.74,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
 }),64)
 marks.name='Contact stains';marks.count=0;marks.visible=false;marks.frustumCulled=false;scene.add(marks)
 const stains=Array.from({length:16},()=>({age:20,at:V(),normal:V(),side:V(),size:0}))
 let cursor=0,cloud=0,mark=0,live=false
 const part=new T.Object3D(),dir=V()
 function stain(pos,ray,scale,random){
  const normal={},v=ray.clone()
  v.y-=.58+random()*.77;v.normalize()
  const distance=trace(...pos.toArray(),...v.toArray(),2.85,normal)
  if(!normal.normal||distance<.01)return
  const a=stains[mark++%stains.length]
  a.age=0;a.normal.fromArray(normal.normal).normalize()
  a.at.copy(pos).addScaledVector(v,distance).addScaledVector(a.normal,.005)
  a.side.crossVectors(a.normal,v).normalize()
  a.size=(.039+random()*.047)*scale
 }
 function emit(m,hit,index=0){
  if(!hit.body&&!hit.normal||m.i===3&&!hit.body)return
  const to=V(...hit.to),ray=to.clone().sub(V(...m.from))
  if(ray.lengthSq()<.0001)return
  ray.normalize()
  const normal=hit.body?ray.clone().negate():V(...hit.normal).normalize()
  const side=V().crossVectors(normal,Math.abs(normal.y)>.93?right:up).normalize()
  const top=V().crossVectors(side,normal)
  const origin=to.clone().addScaledVector(normal,.014)
  const random=rng(((m.serial||1)*7477+(m.id||0)*53+index*97+Math.floor(to.x*87+to.z*61))>>>0)
  const pellet=!!guns[m.i].pellets,shield=hit.shield,critical=hit.head
  const power=pellet?Math.sqrt(.5+.5*(hit.count||1)/guns[m.i].pellets):clamp(Math.sqrt(guns[m.i].damage/28),.8,1.35)
  const scale=power*(critical?1.23:1)*(hit.kill?1.24:1)
  const count=hit.body?Math.round((critical?24:16)*scale)+(shield?8:0):pellet?5:hit.hard?17:11
  live=true
  // A back cone at the entry, heavier drops continuing through the target.
  // Orient solid fragments along the face and retain the glancing direction.
  for(let n=0;n<count;n++){
   const a=particles[cursor++%limit],armor=shield&&n<8
   const bright=armor||!hit.body&&hit.hard&&n%4!==0
   const shade=armor?palettes.armor:hit.body?palettes.body:bright?palettes.metal:palettes.stone
   const theta=random()*Math.PI*2,radius=(.47+random()*1.58)*scale
   const forward=hit.body&&!armor&&n%3===0
   const along=(.68+random()*2.2)*(forward?-1:1)
   a.age=0;a.at.copy(origin)
   a.v.copy(normal).multiplyScalar(along).addScaledVector(side,Math.cos(theta)*radius)
    .addScaledVector(top,Math.sin(theta)*radius)
   if(!hit.body)a.v.addScaledVector(ray,1.5).addScaledVector(normal,-1.5*ray.dot(normal))
   a.v.y+=(critical?.94:.35)+random()*(hit.kill?1.55:.75)
   if(bright)a.v.multiplyScalar(1.67)
   a.color.setHex(shade[Math.floor(random()*shade.length)]).multiplyScalar(bright?3.65:1)
   a.life=(bright?.10+random()*.095:hit.body?.24+random()*.19:.16+random()*.14)*(hit.kill?1.17:1)
   a.size=(bright?.004+random()*.006:.007+random()*.011)*scale
   a.elongation=bright?9+random()*8:hit.body?1.65+random()*2.2:.8+random()*1.2
   a.mesh=bright?glints:chips
  }
  if(hit.body||!hit.hard&&(!pellet||index<2)){
   const a=haze[cloud++%haze.length]
   a.age=0;a.life=hit.body?.26+(critical?.076:0)+(hit.kill?.065:0):.31
   a.size=(hit.body?.76:.58)*scale
   a.at.copy(origin);a.v.copy(normal).multiplyScalar(.48);a.v.y+=.25
   a.sprite.material.rotation=random()*Math.PI*2
   a.sprite.material.color.setHex(hit.body?0x9c1019:0xd2bba2)
   if(hit.body)stain(to,ray,scale,random)
  }
 }
 function draw(dt){
  if(!live)return
  live=false;glints.count=chips.count=marks.count=0
  for(const a of particles){
   if(!a.life||a.age>=a.life)continue
   live=true
   const t=a.age,u=t/a.life,drag=a.mesh===glints?2:3.6
   const travel=(1-Math.exp(-drag*t))/drag
   part.position.copy(a.at).addScaledVector(a.v,travel);part.position.y-=4.905*t*t
   dir.copy(a.v).multiplyScalar(Math.exp(-drag*t));dir.y-=9.81*t
   part.quaternion.setFromUnitVectors(axis,dir.normalize())
   const size=a.size*(1-ease(.36,1,u))
   part.scale.set(size,size,size*a.elongation*(1-u*.77))
   part.updateMatrix()
   const b=a.mesh
   b.setColorAt(b.count,a.color);b.setMatrixAt(b.count++,part.matrix)
   a.age+=dt
  }
  for(const a of haze){
   const o=a.sprite
   o.visible=a.life>0&&a.age<a.life
   if(!o.visible)continue
   live=true
   const u=a.age/a.life
   o.position.copy(a.at).addScaledVector(a.v,a.age)
   o.scale.setScalar((.21+.93*Math.sqrt(u))*a.size)
   o.material.opacity=.48*(1-u)**2
   a.age+=dt
  }
  for(const a of stains){
   if(a.age>=8)continue
   live=true
   const size=a.size*(1-ease(6,8,a.age))
   for(let j=0;j<4;j++){
    const r=size*[1,.41,.23,.17][j]
    part.position.copy(a.at).addScaledVector(a.side,size*[0,1.24,-1.68,2.13][j])
    part.quaternion.setFromUnitVectors(axis,a.normal);part.rotateZ(j*1.97+a.at.x)
    part.scale.set(r,.59*r,1);part.updateMatrix()
    marks.setMatrixAt(marks.count++,part.matrix)
   }
   a.age+=dt
  }
  for(const b of [glints,chips,marks]){
   b.visible=b.count>0
   if(!b.visible)continue
   b.instanceMatrix.needsUpdate=true
   if(b.instanceColor)b.instanceColor.needsUpdate=true
  }
 }
 function prime(active){
  for(const b of [glints,chips,marks]){b.visible=active;b.count=active?1:0}
  haze[0].sprite.visible=active;haze[0].sprite.frustumCulled=!active
 }
 function clear(){
  live=false
  for(const a of particles)a.life=0
  for(const a of haze){a.sprite.visible=false;a.life=0}
  for(const a of stains)a.age=20
  prime(false)
 }
 return {emit,draw,prime,clear}
}
