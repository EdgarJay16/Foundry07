// Node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/armory-motion.mjs
// The real hand solver, weapon rigs and sight offsets at several render rates.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {firstPerson} from '../public/rig.mjs'
import {install} from '../public/furniture.mjs'
import {guns} from '../public/world.mjs'
import {attachments,reloadTime} from '../public/loadout.mjs'
import {Inspection,levelWeapon} from '../public/weapon-actions.mjs'
import {bowRoll} from '../public/bow-feedback.mjs'
import {actionSample,meleeId,selectMelee,palmSeat} from '../public/melee.mjs'
import {separateLiveRound} from '../public/shot-shell.mjs'

const loader=new GLTFLoader()
const load=async name=>{
 const data=await readFile('public/assets/'+name+'.glb')
 return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
}
const V=(...v)=>new T.Vector3(...v)
import {compoundBow} from '../public/bow.mjs'
const guns3=await Promise.all(guns.map(async(_,i)=>i===12?compoundBow():(await load(i<6?i:'w'+i)).scene))
install(guns3,(await load(6)).scene)
const scene=new T.Scene(),sleeves=await load('sleeves'),fp=firstPerson(scene,sleeves,guns3)
const palms=['PalmL','PalmR'].map(n=>scene.getObjectByName(n))
const elbows=['RadiusL','RadiusR'].map(n=>scene.getObjectByName(n))
const knuckles=['MiddleL0','MiddleR0'].map(n=>scene.getObjectByName(n))
const pinch=['IndexL2','MiddleL2','RingL2'].map(n=>scene.getObjectByName(n))
// Validate the exported skin too: glTF splits vertices at hard normals
// and UV edges. Weld those duplicates before counting shells and seams.
function gloveShells(){
 let source,live
 sleeves.scene.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Ripstop')source=o})
 scene.traverse(o=>{if(o.isSkinnedMesh&&o.material.name==='Ripstop')live=o})
 const {index,attributes:{position,_gear:regions,skinIndex,skinWeight}}=source.geometry
 const unique=new Map(),weld=[],vertices=[],points=[],bones=[]
 for(let i=0;i<position.count;i++){
  if(regions.getX(i)!==1)continue
  const p=V().fromBufferAttribute(position,i),key=p.toArray().join()
  if(!unique.has(key)){
   unique.set(key,points.length)
   points.push(p);vertices.push(i)
   bones.push(source.skeleton.bones[skinIndex.getX(i)].name)
  }
  weld[i]=unique.get(key)
 }
 const faces=[],edges=points.map(()=>new Set()),sizes=[]
 const ab=V(),ac=V()
 const area=(q,a,b,c)=>ab.subVectors(q[b],q[a]).cross(ac.subVectors(q[c],q[a])).length()
 for(let i=0;i<index.count;i+=3){
  const f=[0,1,2].map(k=>weld[index.getX(i+k)])
  if(f[0]==null)continue
  for(let j=0;j<3;j++){
   const a=f[j],b=f[(j+1)%3]
   assert.notEqual(a,b)
   assert(!edges[a].has(b),'Duplicate edge on glove')
   edges[a].add(b)
  }
  faces.push(f);sizes.push(area(points,...f))
 }
 assert.equal(points.length-faces.length/2,4,'Two closed surfaces are required')
 const visited=new Set(),hands=[]
 for(const start of points.keys()){
  if(visited.has(start))continue
  const todo=[start],joints=new Set()
  while(todo.length){
   const v=todo.pop()
   if(visited.has(v))continue
   visited.add(v)
   for(let k=0;k<4;k++)if(skinWeight.getComponent(vertices[v],k)>.05){
    joints.add(source.skeleton.bones[skinIndex.getComponent(vertices[v],k)].name)
   }
   for(const u of edges[v]){
    assert(edges[u].has(v),'Open seam on '+bones[v])
    todo.push(u)
   }
  }
  const side=joints.has('PalmL')?'L':'R'
  assert(joints.has('Palm'+side))
  for(const digit of ['Thumb','Index','Middle','Ring','Little'])for(let i=0;i<3;i++){
   assert(joints.has(digit+side+i),'Detached phalanx '+digit+side+i)
  }
  hands.push(side)
 }
 assert.deepEqual(hands.sort(),['L','R'])
 const moving=points.map(()=>V())
 const measure=q=>{
  const volumes=[0,0]
  for(let j=0;j<faces.length;j++){
   const [a,b,c]=faces[j],ratio=area(q,a,b,c)/sizes[j]
   assert(ratio>.29&&ratio<2.2,'Fold collapsed at '+bones[a]+' '+ratio)
   volumes[+/R\d?$/.test(bones[a])]+=ab.crossVectors(q[a],q[b]).dot(q[c])
  }
  return volumes
 }
 const volumes=measure(points)
 assert(volumes.every(v=>v>0),'Inside-out hand')
 return carrier=>{
  scene.updateMatrixWorld(true)
  live.skeleton.update()
  for(let i=0;i<points.length;i++)live.applyBoneTransform(vertices[i],moving[i].copy(points[i]))
  measure(moving).forEach((v,i)=>assert(Math.abs(v/volumes[i]-1)<.025,'Glove lost volume'))
  if(!carrier)return
  // Use the posed vertices, not a palm anchor. Check that the fingertips
  // still contact the cases, allowing a few millimetres for compressible
  // pads and the curved rims. A partial reload only carries the left case.
  const transform=carrier.matrixWorld.clone().invert().multiply(live.matrixWorld)
  const sides=state.weapon===11?[0]:state.rounds?[-1]:[-1,1]
  for(const side of sides){
   let gap=Infinity
   for(let i=0;i<moving.length;i++){
    if(!/L\d?$/.test(bones[i]))continue
    const {x,y,z}=ab.copy(moving[i]).applyMatrix4(transform).multiplyScalar(1000)
    const distance=side?Math.max(Math.hypot(x-side*23,y-8)-(z>-150?18:16),-222-z,z+145)
                       :Math.max(Math.hypot(x,y)-30,-17-z,z-42)
    gap=Math.min(gap,distance)
   }
   peak('caseMM',Math.abs(gap),guns[state.weapon].name+' '+state.reload)
  }
 }
}
const verifyGloves=gloveShells()
const clearance=[]
function reticle(gun,skin){
 let ratio=Infinity
 const p=V()
 gun.traverseVisible(o=>{
  if(!o.isMesh)return
  const points=o.geometry.attributes.position
  for(let j=0;j<points.count;j++){
   p.fromBufferAttribute(points,j).applyMatrix4(o.matrixWorld)
   if(p.z<-.015)ratio=Math.min(ratio,Math.hypot(p.x,p.y)/-p.z)
  }
 })
 return clearance[skin]=Math.round(ratio*384/Math.tan(57*Math.PI/360))
}
const stock=V(.065,-.102,.16),melee=palmSeat
const state={id:0,play:true,ads:0,swap:0,yaw:0,pitch:0,sway:0,pace:0,
 loc:{x:-99,y:0,z:92.5,vx:0,vy:0,vz:0}}
const slots=Array.from({length:guns.length},(_,i)=>{
 let parts=0
 for(let slot=0;slot<4;slot++){
  const best=attachments.filter(a=>a.slot===slot&&a.allow.includes(i)).at(-1)
  if(best)parts|=best.bit
 }
 return parts
})
let t=12,frames=0
const maximum={}
const peak=(metric,n,label)=>{
 assert(Number.isFinite(n),metric+' '+label)
 if(!(metric in maximum)||n>maximum[metric].value)maximum[metric]={value:n,label}
}
const sample=(hz,label,previous,checkGrip=true)=>{
 const {weapon:id,ads,bits}=state
 const gun=guns3[id]
 state.bowRoll=id===12?bowRoll(state.drawTicks,ads,previous?state.bowRoll:undefined,1/hz):undefined
 levelWeapon(gun,id,bits,ads,state.bowRoll)
 fp.update(state,1/hz,t+=1/hz,gun)
 const wrists=palms.map(b=>b.getWorldPosition(V()))
 for(let i=0;i<2;i++){
  const axis=wrists[i].clone().sub(elbows[i].getWorldPosition(V()))
  const fingers=knuckles[i].getWorldPosition(V()).sub(wrists[i])
  const tag=id===3?(i?'strikeAngle':'guardAngle'):(i?'gripAngle':'supportAngle')
  peak(tag,180/Math.PI*axis.angleTo(fingers),label)
 }
 if(previous)for(const [i,p] of wrists.entries())peak(i?'rightMps':'leftMps',hz*p.distanceTo(previous[i]),label)
 if(checkGrip){
  const error=1000*gun.worldToLocal(wrists[1].clone()).distanceTo(id===3?melee:stock)
  peak('gripMM',error,label)
 }
 if(label.startsWith('inspection ')&&id!==2&&id!==11&&(!state.touch||id===5||id===6||id===10)){
  const support=V(-.108,-.077,-.185)
  if(gun.getObjectByName('F07_Stop')?.visible)support.add(V(0,-.031,.013))
  else if(gun.getObjectByName('F07_Angle')?.visible)support.add(V(0,-.014,.004))
  else support.set(-.1,-[57,57,0,0,57,67,48,53,49,48,56][id]*.001,id===5||id===10?-.218:-.2)
  if(id===5)support.z+=gun.getObjectByName('F07_Bolt').position.z
  if(id===10){
   const hinge=gun.getObjectByName('F07_Barrels')
   support.sub(hinge.position).applyQuaternion(hinge.quaternion).add(hinge.position)
  }
  peak('supportMM',1000*gun.worldToLocal(wrists[0].clone()).distanceTo(support),label)
 }
 assert(gun.matrixWorld.elements.every(Number.isFinite))
 frames++
 return wrists
}
function equip(id,bits){
 state.id++
 Object.assign(state,{weapon:id,bits,inspectAt:0,run:false,ads:0,reload:0,loading:0,emptyReload:false,rounds:1})
 scene.add(guns3[id])
}
const rates=[30,60,120]
for(const [id,gun] of guns3.entries()){
 if(id===3)continue
 if(id===12){
  for(const hz of rates)for(const ads of [0,1]){
   equip(id,slots[id]);state.ads=ads;fp.shot(id)
   let last
   for(let k=0;k<=hz*3;k++){
    if(k===hz*2)fp.shot(id)
    state.drawTicks=k>=hz*2?0:Math.max(0,(k/hz-.5)*30)
    last=sample(hz,'draw CB-40 '+ads+' '+k,last,false)
    const arrow=gun.getObjectByName('F07_Shaft')
    if(k>hz&&k<hz*2||k>hz*2.5)assert(arrow.visible)
    assert(arrow.matrixWorld.elements.every(Number.isFinite))
   }
   state.drawTicks=0
   scene.remove(gun)
  }
  continue
 }
 const node=name=>gun.getObjectByName('F07_'+name)
 const mag=node('Magazine'),home=mag.position.clone()
 const bolt=node('Bolt'),seat=bolt?.position.clone()
 const lid=node('Lid'),belt=node('Belt')
 if(id===7)assert.equal(node('Prism').parent,lid)
 if(id===5)assert.equal(node('Stop').parent,bolt)
 for(const hz of rates)for(const empty of [false,true]){
  equip(id,empty?slots[id]:0)
  const duration=reloadTime(id,state.bits)
  let last,greatest=0,detached=false
  const n=Math.ceil(duration*hz)
  for(let i=0;i<=n;i++){
   const p=state.reload=i/n
   state.loading=Math.sin(p*Math.PI)
   state.rounds=i<n&&empty?0:1
   state.emptyReload=empty
   const label=guns[id].name+' '+hz+'Hz '+(empty?'empty ':'retained ')+p.toFixed(3)
   const latch=id===6&&empty&&p>.665&&p<.995
   last=sample(hz,label,last,!latch)
   if(hz===60&&empty&&i%Math.ceil(n/8)===0)verifyGloves()
   if(hz===60&&(id===10||id===11)&&p>.457&&p<.663&&i%9===0)verifyGloves(mag)
   if(!mag.visible)detached=true
   if(bolt)greatest=Math.max(greatest,bolt.position.distanceTo(seat))
   if(id===7){
    if(p>.24&&p<.52)assert(lid.rotation.x< -1&&belt.rotation.z>.5)
    // The distal joints must travel with the opening and closing latch,
    // not the receiver. Positions are in the rotating cover's rest space.
    if((p>.052&&p<.136)||(p>.753&&p<.806)){
     const edge=new T.Line3(V(-.037,0,.105),V(-.037,0,.22))
     const gap=Math.min(...pinch.map(j=>{
      const q=lid.worldToLocal(j.getWorldPosition(V()))
      return q.distanceTo(edge.closestPointToPoint(q,true,V()))
     }))
     peak('coverMM',gap*1e3,label)
    }
   }
   if(id===2&&empty&&p<.84)assert(Math.abs(bolt.position.z-seat.z-.031)<1e-6)
   if(id===10&&p>.33&&p<.398)assert.equal(!!gun.getObjectByName('Retained shotshell')?.visible,!empty)
  }
  if(id!==10&&id!==11){
   assert.equal(detached,empty&&id!==7)
   if(empty)assert(greatest>.029)
   else assert(greatest<1e-6)
  }
  if(bolt)assert(bolt.position.distanceTo(seat)<1e-6)
  assert(mag.visible&&mag.position.distanceTo(home)<1e-6)
 }
 equip(id,slots[id])
 let last
 state.inspectAt=t
 const track=new Inspection()
 for(let j=0;j<187;j++){
  state.touch=track.step(state,t+1/60,1/60,10).touch
  last=sample(60,'inspection '+guns[id].name+' '+j,last,id!==6||state.touch===0)
 }
 const before=gun.quaternion.clone()
 fp.shot(id)
 let boltTravel=0
 for(let j=0;j<55;j++){
  last=sample(60,'fire '+guns[id].name+' '+j,last,id!==6)
  if(id===6)boltTravel=Math.max(boltTravel,bolt.position.z-seat.z)
 }
 if(id===6)assert(Math.abs(boltTravel-.085)<1e-6)
 assert(before.angleTo(gun.quaternion)<.025)
 for(const bits of [0,16,128]){
  if(bits&&!attachments.some(a=>a.bit===bits&&a.allow.includes(id)))continue
  equip(id,bits)
  for(const aim of [0,1]){
   state.ads=aim
   state.touch=0
   sample(60,'inspection '+guns[id].name+' rest '+bits+' ads='+aim)
   if(!bits&&!aim)verifyGloves()
  }
 }
 scene.remove(gun)
}

for(let skin=0;skin<4;skin++){
 equip(3,0);state.melee=skin
 const gun=guns3[3]
 for(const hz of rates)for(const action of ['idle','running','brake']){
  state.run=action!=='idle'
  state.loc.vz=state.run?-7:0
  let last
  for(let i=0;i<hz/2;i++)last=sample(hz,'guard',last)
  if(action==='idle'&&hz===60){reticle(gun,skin);verifyGloves()}
  let prev=gun.quaternion.clone()
  for(let stroke=0;stroke<2;stroke++){
   if(action==='brake'){state.run=false;state.loc.vz=0}
   fp.shot(3)
   for(let i=0;i<hz*guns[3].delay;i++){
    const label='swing '+skin+' '+action+' '+stroke+' '+i+' at '+hz+' Hz'
    last=sample(hz,label,last)
    if(i===8&&action==='idle'&&hz===60)verifyGloves()
    const turn=prev.angleTo(gun.quaternion)
    peak('strikeRadPerSec',turn*hz,label)
    if(!i&&stroke)peak('repeatDegrees',180*turn/Math.PI,label)
    prev.copy(gun.quaternion)
   }
   assert(actionSample(skin,guns[3].delay,stroke).every(v=>v===0))
  }
 }
 const visible=selectMelee(gun,skin,true)
 assert(visible.name.endsWith('_LOD'))
 assert.equal(gun.children.filter(o=>o.visible).length,1)
 selectMelee(gun,skin,false)
 scene.remove(gun)
}
for(const invalid of [-1,4,NaN,1.5,'1',null])assert.equal(meleeId(invalid),0)

// Cancellable and never allowed to recommence without another edge.
for(const reason of ['ads','loading','run','healing','swap','spectating','reduced','fire']){
 const check=new Inspection(),intent={inspectAt:7}
 check.step(intent,7.99,.016,2)
 assert(check.amount>.99)
 if(reason!=='fire')intent[reason]=1
 check.step(intent,8,.016,reason==='fire'?0:2)
 intent[reason]=0
 for(let n=0;n<31;n++)check.step(intent,8+n*.016,.016,2)
 assert.equal(check.amount,0,reason)
}
for(const suffix of ['','-far']){
 const gun=(await load('w10'+suffix)).scene
 const pair=gun.getObjectByName('F07_Magazine')
 const count=group=>{
  let n=0
  group.traverse(o=>{
   if(!o.isMesh)return
   const indices=o.geometry.index.array
   assert.equal(indices.length%3,0)
   n+=indices.length/3
  })
  return n
 }
 const reusable=new Set()
 pair.traverse(o=>{if(o.isMesh)reusable.add(o.geometry.attributes.position)})
 const all=count(pair),live=separateLiveRound(pair)
 assert(count(pair)>0&&count(live)>0)
 assert.equal(count(pair)+count(live),all)
 for(const item of [pair,live])item.traverse(o=>{
  if(!o.isMesh)return
  const {attributes:{position},index}=o.geometry
  assert(!reusable.has(position))
  assert(index.array.every(i=>i<position.count))
   for(let j=0;j<position.count;j++)assert((item===pair?-1:1)*position.getX(j)>0)
 })
}
assert(maximum.gripMM.value<.1,maximum.gripMM.label+' grip drift')
assert(maximum.supportMM.value<.1,maximum.supportMM.label+' support drift')
assert(maximum.coverMM.value<25,maximum.coverMM.label+' cover drift')
assert(maximum.caseMM.value<3,maximum.caseMM.label+' case drift')
assert(maximum.rightMps.value<7.1&&maximum.leftMps.value<4.5,'abrupt wrist transition '+JSON.stringify([maximum.leftMps,maximum.rightMps]))
assert(maximum.strikeAngle.value<38&&maximum.guardAngle.value<24,'wrist bent away from forearm')
assert(maximum.gripAngle.value<50&&maximum.supportAngle.value<55,'excessive wrist angle with gun '+JSON.stringify([maximum.gripAngle,maximum.supportAngle]))
assert(maximum.strikeRadPerSec.value<23&&maximum.repeatDegrees.value<2.5,'strike motion restarted with a jump')
assert(clearance.every(px=>px>72),'melee prop obscures centre')
console.log(JSON.stringify({frames,maximum,clearance}))
