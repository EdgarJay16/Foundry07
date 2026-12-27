import {pumpRelease,twinRelease,twinBore,shellBatch,launchShell,flyShell} from './shot-shell.mjs'
import {contactEffects} from './contacts.mjs'
import {guns} from './world.mjs'
import {arrowEffects} from './bow.mjs'
import {muzzleZ} from './furniture.mjs'
import * as T from 'three/webgpu'
import {Fn,instanceIndex,instancedArray,attribute,hash,float,positionLocal,vec2,vec3,vec4,sin,cos,uv,texture,normalView,positionView,dot,smoothstep,abs,cameraWorldMatrix,varying,fract} from 'three/tsl'
const V=(...xyz)=>new T.Vector3(...xyz)
// Static billboard vertices, lifetime and drift evaluated on the GPU. Keep
// stack soot separate from the pale steam so their colours don't interleave.
export function vaporTrails(scene,sources,vapor,clock,lite,random){
 const clouds=[[],[]]
 for(const [x,y,z,width] of sources){
  const count=width>3?(lite?4:11):(lite?1:4)
  for(let j=0;j<count;j++)clouds[+(width===5)].push([x,y,z,width,random()])
 }
 clouds.forEach((group,soot)=>{
  if(!group.length)return
  const xyz=[],seeds=[],coords=[],idx=[]
  for(const [x,y,z,w,seed] of group){
   const n=xyz.length/3
   for(let k=0;k<4;k++){
    xyz.push(x,y,z);coords.push(k===1||k===2?1:0,k>1?1:0)
    seeds.push(w,seed,w>3?.051:.23)
   }
   idx.push(n,n+1,n+2,n,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  const normals=new Float32Array(xyz.length)
  for(let i=2;i<normals.length;i+=3)normals[i]=1
  g.setAttribute('normal',new T.BufferAttribute(normals,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  g.setAttribute('smokeSeed',new T.Float32BufferAttribute(seeds,3))
  g.setIndex(idx);g.computeBoundingSphere();g.boundingSphere.radius+=soot?22:86
  const seed=attribute('smokeSeed','vec3'),w=seed.x
  const age=fract(seed.y.add(clock.mul(seed.z))),angle=seed.y.mul(7).add(clock.mul(.041))
  const v=uv().sub(.5).mul(w.mul(age.mul(2.07).add(.58)))
  const c=cos(angle),s=sin(angle)
  const corner=vec2(c.mul(v.x).sub(s.mul(v.y)),s.mul(v.x).add(c.mul(v.y)))
  const drift=vec3(age.mul(age).mul(2),age.mul(1.9),sin(age.mul(5)).mul(.3)).mul(w)
  const mat=new T.MeshBasicNodeMaterial({color:soot?0x7e716b:0xffedda,transparent:true,depthWrite:false})
  mat.positionNode=positionLocal.add(drift).add(cameraWorldMatrix.mul(vec4(corner,0,0)).xyz)
  mat.opacityNode=texture(vapor,uv()).g.mul(varying(sin(age.mul(Math.PI)).mul(.39)))
  scene.add(new T.Mesh(g,mat))
 })
}
// Compute in world space and fall back to the same equation in the vertex shader.
export function driftingDust(renderer,scene,center,clock,count){
 const index=float(instanceIndex)
 const origin=vec3(hash(instanceIndex),hash(instanceIndex.add(1011)),hash(instanceIndex.add(2123))).mul(28)
 const drift=vec3(clock.mul(.43).add(cos(clock.mul(.6).add(index))),sin(index.add(clock)),clock.mul(.08))
 const path=origin.add(drift).sub(center).mod(28).add(28).mod(28).sub(14).add(center)
 const mat=new T.MeshBasicNodeMaterial({color:0xffddac,transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide})
 let update
 if(renderer.backend.isWebGPUBackend){
  const positions=instancedArray(count,'vec3')
  const kernel=Fn(()=>{positions.element(instanceIndex).assign(path)})().compute(count)
  kernel.name='Foundry dust transport'
  mat.positionNode=positionLocal.add(positions.toAttribute())
  update=()=>renderer.compute(kernel)
  update.dispose=()=>kernel.dispose()
 }else mat.positionNode=positionLocal.add(path)
 const motes=new T.InstancedMesh(new T.PlaneGeometry(.011,.022),mat,count)
 motes.frustumCulled=false;scene.add(motes)
 return update
}
export function effects(scene,arms,textures){
 const vapor=textures[1],halo=textures[2],brass=new T.MeshStandardMaterial({color:0xf6bd5c,map:textures[7],roughness:.35,metalness:.7})
 // Turned case with recessed primer, extractor groove, open mouth and inner wall.
 const lathe=section=>new T.LatheGeometry(section.map(([r,h])=>new T.Vector2(.001*r,.001*h)),16)
 const heel=[[0,-9.4],[1.83,-9.4],[1.94,-9.16],[2.17,-9.5],[4.7,-9.5],[4.97,-9.2],[4.97,-8.37],[4.28,-8.24],[4.21,-7.89],[4.94,-7.42]]
 const shell=lathe([...heel,[4.76,9.28],[4.68,9.5],[4.31,9.5],[4.34,9.26],[4.47,-6],[0,-6]])
 const longCase=lathe([...heel,[4.45,25.3],[3.25,28.76],[3.22,33],[2.91,33],[2.91,28.72],[4.13,25],[4.46,-6],[0,-6]])
 // Bound the transient geometry and material count even under sustained fire.
 const puffs=Array.from({length:12},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({alphaMap:vapor,color:0xe6d3bd,transparent:true,opacity:.08,depthWrite:false}))
  puff.visible=false;arms.add(puff)
  return {puff,life:0}
 })
 let puffNext=0,markNext=0,hitNext=0,lineNext=0
 const hitMat=new T.SpriteMaterial({alphaMap:halo,color:0xffb67f,blending:T.AdditiveBlending,depthWrite:false,transparent:true})
 hitMat.color.multiplyScalar(1.32)
 const lineMat=new T.LineBasicMaterial({color:0xffd18a,transparent:true,opacity:.37,depthWrite:false})
 const axis=V(0,0,1),lineGeo=new T.BufferGeometry().setFromPoints([V(),V(0,0,1.48)])
 const pool=make=>Array.from({length:10},()=>{
  const obj=make();obj.visible=false;scene.add(obj);return {obj,life:0}
 })
 const sparks=pool(()=>new T.Sprite(hitMat)),trails=pool(()=>new T.Line(lineGeo,lineMat))
 const brief=[...sparks,...trails]
 // A grayscale map has opaque alpha everywhere. Put the burn envelope in alpha,
 // too, so the intermediate weapon target cannot hide the world behind a quad.
 const pixels=new Uint8Array(96*96*4)
 for(let y=0;y<96;y++)for(let x=0;x<96;x++){
  const u=(x-47.5)/48,v=(y-47.5)/48,a=Math.atan2(v,u),r=Math.hypot(u,v)
  let tips=.38+.35*Math.pow(Math.abs(Math.cos(a*3)),12)+.12*Math.sin(a*7)+.07*Math.sin(a*21)
  let value=Math.max(0,1-r/tips)**1.52*Math.max(0,1-r*r)
  pixels.set([255,Math.round(136+value*107),Math.round(26+value*182),Math.round(255*value)],(x+y*96)*4)
 }
 const burn=new T.DataTexture(pixels,96,96,T.RGBAFormat)
 burn.magFilter=T.LinearFilter;burn.minFilter=T.LinearFilter;burn.needsUpdate=true
 const spike=new T.SpriteMaterial({map:burn,color:0xffd890,transparent:true,depthWrite:false})
 spike.color.multiplyScalar(3.2)
 const flare=new T.Sprite(spike);arms.add(flare);flare.visible=false
 let flash=0,spent=0,lastReload=0
 const cases=[shell,longCase].map(shape=>{
  const batch=new T.InstancedMesh(shape,brass,10)
  batch.frustumCulled=false;arms.add(batch);batch.count=0
  return batch
 })
 const hulls=shellBatch(arms)
 cases.push(hulls)
 const casing=new T.Object3D(),casings=[]
 const contacts=contactEffects(scene,vapor),arrows=arrowEffects(scene,guns[12])
 let masks=new T.MeshBasicMaterial({map:textures[7],color:0x251b11,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-2})
 const dent=new T.CircleGeometry(.017,11)
 const scars=Array.from({length:45},()=>{
  const mark=new T.Mesh(dent,masks);mark.visible=false;scene.add(mark);return mark
 })
 function transient(m,local){
  if(m.i===3||m.i===12)return
  const a=V(...m.from),b=V(...m.to),d=a.distanceTo(b)
  if(m.hard&&m.normal&&d<guns[m.i].range-.008&&d>1.6){
   const e=sparks[hitNext++%sparks.length]
   e.obj.position.copy(b);e.obj.scale.setScalar(.11);e.obj.visible=true;e.life=.038
  }
  if(!local&&d>5){
   const e=trails[lineNext++%trails.length]
   e.obj.position.lerpVectors(a,b,.61);e.obj.quaternion.setFromUnitVectors(axis,b.sub(a).normalize())
   e.obj.visible=true;e.life=.041
  }
 }
 // Compile the actual, normally hidden, effects into offscreen targets while
 // the loader is still up. No synthetic gunshot, audio event or network input.
 function prime(active){
  for(const obj of [puffs[0].puff,sparks[0].obj,trails[0].obj,scars[0],flare]){
   obj.frustumCulled=!active;obj.visible=active
  }
  contacts.prime(active)
  arrows.prime(active)
  for(const batch of cases)batch.count=active?1:0
 }
 function clear(){
  for(const e of brief){e.obj.visible=false;e.life=0}
  for(const e of puffs){e.puff.visible=false;e.life=0}
  for(const mark of scars)mark.visible=false
  contacts.clear();arrows.clear()
  for(const batch of cases)batch.count=0
  casings.length=0;flash=spent=lastReload=0;flare.visible=false
 }
 function eject(i,delay=0,chamber=0){
  if(casings.length>=10)casings.shift()
  const hull=i===5||i===10
  const v=hull?V():V(1.62+Math.random()*.82,.94+Math.random()*.49,.13+Math.random()*.17)
  casings.push({t:-delay,i,hull,chamber,spin:hull?18+Math.random()*4:Math.random()*13+15,v})
 }
 function muzzle(i){
  if(i!==3&&i!==12){
   flash=.029;spike.rotation=Math.random()*6.28
   // The pump and manual bolt extract after the initial impulse. Both
   // barrels of a break action retain their shells until the hinge opens.
   if(i===10)spent=Math.min(2,spent+1)
   else if(i!==11)eject(i,i===5?pumpRelease:i===6?.37:0)
   const e=puffs[puffNext++%puffs.length]
   e.puff.visible=true;e.life=.57
  }
 }
 function onShot(m,local){
  if(m.event==='arrowImpact'){
   arrows.land(m)
   if(m.body)contacts.emit(m,m,0)
   return
  }
  if(m.flight){arrows.launch(m,local);return}
  function impact(hit,index){
   contacts.emit(m,hit,index)
   if(hit.body||!hit.normal||m.i===3)return
   const to=V(...hit.to),n=V(...hit.normal)
   const mark=scars[markNext++%scars.length]
   mark.visible=true;mark.scale.setScalar(guns[m.i].pellets?.62:1)
   mark.position.copy(to).addScaledVector(n,.002)
   mark.lookAt(to.add(n))
  }
  impact(m,0)
  m.extra?.forEach((hit,i)=>impact(hit,i+1))
 }
 function draw(dt,hand,weapon,ads,bits,reload=0,age,rounds){
  // Spectator swaps and reconnects can start during the insertion stroke.
  // Never re-eject the spent cases when the replacement is already seated.
  if(weapon===10&&reload>=twinRelease&&reload<.47&&lastReload<twinRelease){
   const shells=Number.isInteger(rounds)?Math.max(0,Math.min(2,2-rounds)):spent
   for(let n=0;n<shells;n++)eject(weapon,dt,n)
   spent=0
  }
  // Only the extractor throws revolver cases, at the open yoke's
  // position. Leave the firing stroke itself free of slide ejecta.
  if(weapon===11&&reload>=.326&&reload<.47&&lastReload<.326){
   for(let n=0;n<6;n++)eject(weapon,dt,n)
  }
  lastReload=weapon===10||weapon===11?reload:0
  flare.visible=flash>0
  const barrel=weapon===10?twinBore(rounds===0||spent>1?1:0):0
  flare.position.set(barrel,.009,muzzleZ[weapon]-(bits&32?(weapon===2?.139:.19):bits&4?.073:.012)).applyQuaternion(hand.quaternion).add(hand.position)
  flare.scale.setScalar([.132,.091,.062,0,.098,.165,.174,.131,.079,.145,.181,.119,0][weapon]*(1-ads*.78)*(bits&32?.24:1))
  spike.opacity=Math.min(1,flash*40)*(.84-.49*ads)
  flash=Math.max(0,flash-dt)
  for(const e of brief)if(e.obj.visible&&(e.life-=dt)<=0)e.obj.visible=false
  for(const a of puffs)if(a.life>0){
   if(a.life===.57)a.puff.position.copy(flare.position)
   const t=.57-(a.life-=dt)
   a.puff.scale.setScalar(.035+t*.37);a.puff.position.y+=dt*.167;a.puff.position.x+=dt*.281
   a.puff.material.opacity=.16*(1-ads*.74)*Math.max(0,a.life/.57)**2
   if(a.life<=0)a.puff.visible=false
  }
  contacts.draw(dt);arrows.draw(dt)
  for(const b of cases)b.count=0
  for(let j=casings.length-1;j>=0;j--){
   const e=casings[j]
   // Use the pump's shot clock up to release. A partial frame after the
   // report must not count as a whole frame of pump travel.
   e.t=e.i===5&&!e.origin&&Number.isFinite(age)?age-pumpRelease:e.t+dt
   const t=e.t
   if(t>.34||!e.origin&&weapon!==e.i){casings.splice(j,1);continue}
   if(t<0)continue
   const b=e.hull?hulls:cases[e.i===0||e.i>=4&&e.i!==11?1:0]
   if(e.hull){
    if(!e.origin)launchShell(e,hand)
    flyShell(casing,e,t)
   }else if(e.i===11){
    if(!e.origin){
     const a=e.chamber*Math.PI/3
     const x=Math.cos(a),y=Math.sin(a)
     e.origin=V(-.0574+x*.021,-.0356+y*.021,.074).applyQuaternion(hand.quaternion).add(hand.position)
     e.v.set(-.54+x*.178,-.32+y*.18,.247+.116*Math.random()).applyQuaternion(hand.quaternion)
     e.orientation=hand.quaternion.clone()
    }
    casing.position.copy(e.origin).addScaledVector(e.v,t)
    casing.position.y-=4.905*t*t
    casing.quaternion.copy(e.orientation)
    casing.rotateX(Math.PI*.5+e.spin*t);casing.rotateY(-8*t);casing.rotateZ(11*t)
    casing.scale.set(1.46,2.35,1.46)
   }else{
    if(!e.origin)e.origin=V(.041,e.i===2?.024:.008,-.042).applyQuaternion(hand.quaternion).add(hand.position)
    casing.scale.setScalar(1)
    casing.position.copy(e.origin).addScaledVector(e.v,t)
    casing.position.y-=4.905*t*t
    casing.rotation.set(Math.PI*.5+e.spin*t,16*t,e.spin*t*.61)
   }
   casing.updateMatrix();b.setMatrixAt(b.count++,casing.matrix)
  }
  for(const b of cases)if(b.count)b.instanceMatrix.needsUpdate=true
 }
 return {onShot,muzzle,draw,prime,clear,transient,tip:flare.position}
}
export function lightShafts(scene,lamps,vapor){
 const mat=new T.MeshBasicNodeMaterial({color:0xffbf71,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 const facing=abs(dot(normalView,positionView.normalize()))
 mat.opacityNode=smoothstep(0,.69,uv().y).mul(smoothstep(.93,1,uv().y).oneMinus()).mul(facing).mul(.068)
 const cone=new T.CylinderGeometry(.38,3.6,7,24,1,true)
 const list=lamps.filter(k=>k.pole&&!k.cyan&&k.y===0)
 const cones=new T.InstancedMesh(cone,mat,list.length)
 list.forEach(({x,h,z},i)=>cones.setMatrixAt(i,new T.Matrix4().makeTranslation(x+.85,h-3.75,z)))
 scene.add(cones)
 const shaft=new T.MeshBasicNodeMaterial({color:0xffce8b,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide})
 shaft.opacityNode=texture(vapor,uv()).r.mul(.19)
 const streak=new T.PlaneGeometry(7,22)
 for(let x of [-44,-22,2,27,42]){
  let a=new T.Mesh(streak,shaft);a.position.set(x,8,-11);a.rotation.set(.97,0,-.55);scene.add(a)
 }
}
