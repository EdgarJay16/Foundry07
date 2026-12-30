// Run from the project root using node --experimental-loader ./tools/three-alias.mjs tools/posture.mjs
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor,firstPerson} from '../public/rig.mjs'
import {levelWeapon} from '../public/weapon-actions.mjs'
import {install} from '../public/furniture.mjs'
import {guns,floor} from '../public/world.mjs'
import {MotionBuffer} from '../public/network.mjs'
import {reloadTime} from '../public/loadout.mjs'
import {characterHit} from '../public/arsenal.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const load=async name=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+name+'.glb')).buffer,'')
const asset=await load('crew')
import {compoundBow} from '../public/bow.mjs'
const weapons=await Promise.all(guns.map(async (_,id)=>id===12?compoundBow(true):(await load(id===3?'3':(id>=6?'w':'')+id+'-far')).scene))
install(weapons,(await load('6-far')).scene)
const man=actor(new T.Scene(),asset,weapons,1,undefined,true)
const skins=[]
man.root.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
assert(skins.length&&skins.every(o=>o.frustumCulled&&o.boundingSphere))
function verifyBounds(){
 man.root.updateMatrixWorld(true)
 const vertex=new T.Vector3()
 for(const skin of skins){
  for(let i=0;i<skin.geometry.attributes.position.count;i++){
   skin.getVertexPosition(i,vertex)
   assert(skin.boundingSphere.containsPoint(vertex),'Animated crew vertex outside body culling bounds')
  }
 }
}
const names=['Spine','Chest','Neck','Head','Harness']
const joints=names.map(k=>man.root.getObjectByName(k)),all=[]
man.root.traverse(o=>{if(o.isBone)all.push(o)})
const Q=()=>new T.Quaternion(),V=(...v)=>new T.Vector3(...v)
const local=joints.map(b=>b.quaternion.clone())
const inverse=joints.map(b=>b.getWorldQuaternion(Q()).invert())
const root=man.root
const position=k=>root.worldToLocal(root.getObjectByName(k).getWorldPosition(V()))
const close=(actual,want,epsilon=.0001)=>assert(Math.abs(actual-want)<epsilon,'Expected '+want+', got '+actual)
const boots=[]
root.traverse(o=>{
 if(!o.isSkinnedMesh)return
 const index=o.geometry.attributes.skinIndex
 for(let i=0;i<index.count;i++){
  const name=o.skeleton.bones[index.getX(i)].name
  if(name==='BootL'||name==='BootR')boots.push([o,i,name])
 }
})
function soles(){
 root.updateMatrixWorld(true)
 const bottom={BootL:Infinity,BootR:Infinity}
 for(const [o,i,name] of boots){
  const bind=V().fromBufferAttribute(o.geometry.attributes.position,i)
  const p=root.worldToLocal(o.localToWorld(o.applyBoneTransform(i,bind)))
  bottom[name]=Math.min(bottom[name],p.y)
 }
 return bottom
}
const deg=180/Math.PI
const q={x:0,y:0,z:0,id:1,yaw:0,pitch:-.62,travel:0,hp:100,weapon:3,pace:0,peek:1}
const loc={x:1,y:0,z:0}
let time=0,max=names.map(()=>0),frames=0,headArc=0,headYaw=0,headRoll=0,gripError=0,headRays=0,minShoulder=Infinity
const world=i=>root.getWorldQuaternion(Q()).invert().multiply(joints[i].getWorldQuaternion(Q())).multiply(inverse[i])
const frame=(dt=1/60,p=q,id=0,play=true)=>man.update({play,players:[p],id,loc},dt,time+=dt)
function finite(bones){
 for(const o of bones)assert(Number.isFinite(o.position.lengthSq()+o.quaternion.lengthSq())&&Math.abs(1-o.quaternion.lengthSq())<1e-4,'Invalid transform on '+o.name)
}
function stable(live){
 const chest=world(1),neck=world(2),head=world(3)
 headArc=Math.max(headArc,chest.angleTo(head)*deg)
 assert(chest.angleTo(head)<=.54001)
 assert(neck.angleTo(head)<.31&&neck.angleTo(chest)<.24)
 if(live){
  const e=new T.Euler().setFromQuaternion(head,'YXZ')
  headYaw=Math.max(headYaw,Math.abs(e.y)*deg)
  headRoll=Math.max(headRoll,Math.abs(e.z)*deg)
 }
}
for(let fps of [60,30,144])for(let k=0;k<3600;k++){
 q.pitch=k<800?-.58:k<1600?1.4:Math.sin(k*.1)
 q.yaw=Math.atan2(Math.sin(k*.03),Math.cos(k*.03))
 q.peek=k<800?1:Math.sin(k*.013)
 q.pace=k>2300?.8:0;q.travel+=q.pace/fps*6
 q.crouch=k%780>400?1:0
 q.drop=k>2700&&k<3000?{stage:k<2750?2:3}:null
 q.weapon=(k/257|0)%guns.length
 q.bits=k%320<125?128:16
 if(k%151===0)man.onImpact()
 if(k%112===0)man.onShot()
 frame(1/fps);frames++
 joints.forEach((b,i)=>max[i]=Math.max(max[i],b.quaternion.angleTo(local[i])*deg))
 stable(true)
 if(k%13===0)finite(all)
 if(fps===60&&[130,609,1773,2678,2800,3167].includes(k))verifyBounds()
}
assert(max.every((n,i)=>n<[38,52,15,19,14][i]),'Local joint limit exceeded '+max)
assert(headYaw<4&&headRoll<13,'Sightline yaw and roll in degrees '+[headYaw,headRoll])

// Replay cross-boundary snapshots. Missing booleans on prime/spectator frames
// must not leak NaNs into the palms or into the next visible animation.
Object.assign(q,{yaw:Math.PI-.052,pitch:0,crouch:0,pace:0,travel:0,peek:0,weapon:0,bits:0,drop:null})
frame(1/60,q,1);assert(!root.visible)
const network=new MotionBuffer()
let prior
for(let n=0;n<20;n++){
 const yaw=Math.PI-.05+.006*n
 const msg={time:n/30,phase:'play',players:[{...q,id:0},{...q,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw))}]}
 const now=1100+n*1000/30
 network.push(msg,now)
 const remote=network.frame(now,msg)[1]
 frame(1/30,remote)
 const heading=root.getWorldQuaternion(Q())
 if(prior)assert(prior.angleTo(heading)<.02,'Reversed around the yaw boundary')
 prior=heading
 stable(true);finite(all)
}
for(const stage of [1,2,3,0]){
 q.drop=stage?{stage}:null
 frame()
 assert.equal(root.visible,stage!==1)
 if(root.visible){stable(true);finite(all)}
}
for(let range of [2,23,70,93,5]){
 loc.x=range
 for(let i=0;i<40;i++)frame()
 assert.equal(root.visible,range<91)
 if(root.visible)stable(true)
}
Object.assign(q,{yaw:0,pitch:0,weapon:0})
const checkGrip=(name,grip,gun)=>{
 const palm=root.getObjectByName(name).getWorldPosition(V())
 const target=gun.localToWorld(V(...grip))
 gripError=Math.max(gripError,palm.distanceTo(target))
}
for(const crouch of [0,1])for(const peek of [-1,0,1])for(const pitch of [-1.485,0,1.485])for(const ads of [false,true]){
 Object.assign(q,{crouch,peek,pitch,ads})
 for(let n=0;n<40;n++)frame()
 stable(true);finite(all)
 const current=root.children.find(o=>o.getObjectByName('F07_Magazine'))
 checkGrip('PalmL',[-.108,-.077,-.185],current)
 checkGrip('PalmR',[.065,-.102,.16],current)
 for(const side of ['L','R']){
  const a=position('Humerus'+side),b=position('Radius'+side),c=position('Palm'+side)
  close(a.distanceTo(b),.329);close(b.distanceTo(c),.306)
  minShoulder=Math.min(minShoulder,a.distanceTo(c))
 }
 const target=V(0,.084,-.041).applyQuaternion(world(3)).add(joints[3].getWorldPosition(V()))
 for(const ray of [[0,-1,0],[0,0,1]]){
  const origin=target.clone().addScaledVector(V(...ray),-3)
  assert(characterHit(origin.toArray(),ray,q,4)?.head,'Missed visible head '+JSON.stringify({crouch,peek,pitch,ray}))
  headRays++
 }
}
assert(gripError<.001,'Support hand separated from the grip '+gripError)
assert(minShoulder>.2039,'Trigger hand collapsed into the shoulder '+minShoulder)
for(const weapon of guns.keys()){
 Object.assign(q,{weapon,pitch:0,peek:0,crouch:0,bits:128|256,ads:false})
 for(let n=0;n<60;n++){
  q.load=(1-n/60)*reloadTime(weapon,q.bits)
  frame();stable(true);finite(all)
 }
}
q.hp=0;q.load=0
for(let n=0;n<260;n++){
 frame();stable(false);finite(all)
 if(n===90){
  verifyBounds()
  const height=joints[3].getWorldPosition(V()).y
  assert(height>.14&&height<.31,'Head below or suspended above ground '+height)
 }
}
assert(!root.visible)
frame(1/60,q,0,false)
q.hp=100;frame()
assert(root.visible)
stable(true)
assert(world(3).angleTo(Q())<.02,'Death tilt leaked into rematch')

// Exercise the real preview -> lobby -> flight -> gameplay transitions on
// a single rig, including the tight near-camera crop below the map datum.
const preview=(depth,height,fitting,yaw)=>{
 const p={...q,fitting,x:.218*(16/9)*depth,y:-height,z:-depth,yaw,pitch:-.038,weapon:0,bits:0}
 man.update({play:true,players:[p],id:0,loc:{x:0,y:0,z:0},portrait:true},1/60,time+=1/60)
 root.updateMatrixWorld(true)
}
let previews=0
for(const [depth,height] of [[2.77,.876],[1.52,1.302],[.87,1.612]])for(let n=0;n<72;n++){
 preview(depth,height,true,n*Math.PI/15)
 previews++
 const elbow=[],knee=[]
 for(const side of ['L','R']){
  const s=side==='L'?-1:1
  const a=position('Humerus'+side),b=position('Radius'+side),c=position('Palm'+side)
  close(a.distanceTo(b),.31,.001)
  close(b.distanceTo(c),.2775,.001)
  assert(Math.abs(b.x)<.32&&c.y>.81&&c.y<.86)
  const foot=position('Boot'+side)
  close(foot.x,s*.172);close(foot.y,.1085);close(foot.z,s*.049)
  elbow.push(b.y);knee.push(position('Calf'+side).y)
 }
 close(elbow[0],elbow[1],.005)
 close(knee[0],knee[1],.009)
 assert(knee.every(v=>v>.47&&v<.50))
 if(n%24===0){
  const floorLevel=soles()
  close(floorLevel.BootL,0,.0002);close(floorLevel.BootR,0,.0002)
 }
}
preview(1.159,1.434,false,-2.136)
for(const value of Object.values(soles()))close(value,0,.0002)
assert(root.getObjectByName('F07_Magazine'))
preview(2.77,.876,true,-2.5)
frame(1/60,q,0,false)
assert(all.every(b=>b.matrixAutoUpdate),'A preview bone was left with a manual matrix')
Object.assign(q,{weapon:0,travel:0,pace:1,peek:0,crouch:0,yaw:0,pitch:0,ads:false,bits:0,drop:{stage:3}})
frame()
assert(all.every(b=>b.matrixAutoUpdate),'Drop controls retained a fitting transform')
q.drop=null
for(let i=0;i<120;i++)frame()
for(const travel of [0,Math.PI/2.17]){
 q.travel=travel;frame()
 const flat=travel?'BootL':'BootR',swing=travel?'BootR':'BootL',heel=position(flat)
 const heights=soles()
 close(heights[flat],floor(heel.x,heel.z,.01),.003)
 assert(heights[swing]>.09,'The advancing foot should be airborne')
}

// Preserve a planted right sole as locomotion eases between a walk,
// sprint and aimed movement. Measure clearance on the actual left boot.
q.travel=0
const lift=(speed,ads=false)=>{
 Object.assign(q,{speed,ads})
 for(let k=0;k<60;k++)frame()
 finite(all);stable(true)
 const feet=soles()
 close(feet.BootR,0,.003)
 return feet.BootL
}
const walkLift=lift(3.52/7.6),runLift=lift(6.71/7.6),aimLift=lift(6.71/7.6,true)
assert(runLift>walkLift+.025,'A sprint should clear the toe more than a walk')
close(aimLift,walkLift,.001)
q.speed=0;q.ads=false
// Ear cups count as head hits. Optional side lamps project past them.
assert(characterHit([.122,1.61,-3],[0,0,1],q,4)?.head)
assert(!characterHit([.141,1.61,-3],[0,0,1],q,4)?.head)
for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2,Math.PI/4,-Math.PI*.75]){
 q.lateral=Math.sin(angle);q.forward=Math.cos(angle)
 let lo=Infinity,hi=-Infinity
 for(let k=0;k<96;k++){
  q.travel=k*Math.PI*2/96/2.17;frame()
  const left=position('BootL'),right=position('BootR')
  assert(right.x-left.x>.13,'Legs crossed during a lateral step')
  const step=right.z*q.forward-right.x*q.lateral
  lo=Math.min(step,lo);hi=Math.max(step,hi)
  finite(all)
 }
 assert(hi-lo>.17,'No directional stride')
}
// Real first-person skeleton and all new receiver groups, including bolt
// movement under recoil, charging after a reload and a spectator switch.
const arms=new T.Scene(),sleeves=await load('sleeves')
const hands=firstPerson(arms,sleeves,weapons)
const armBones=[]
arms.traverse(o=>{if(o.isBone)armBones.push(o)})
const state={play:true,loc,weapon:0,id:0,yaw:0,pitch:0,ads:0,bits:128,pace:0,sway:0,run:false}
for(const [id,gun] of weapons.entries()){
 arms.add(gun)
 let boltMax=0
 for(let n=0;n<180;n++){
  const ads=n>35&&n<=80?1:0,reload=n<90?0:(n-90)/89,loading=Math.sin(reload*Math.PI)
  if(n===3)hands.shot(id)
  Object.assign(state,{weapon:id,ads,reload,loading})
  levelWeapon(gun,id,state.bits,ads)
  hands.update(state,1/60,time+=1/60,gun)
  finite(armBones)
  if(id===6&&n<90){
   const pull=gun.getObjectByName('F07_Bolt').position.z
   if(n<15)assert(Math.abs(pull)<1e-5,'Rifle bolt opened on impact')
   boltMax=Math.max(boltMax,pull)
  }
 }
 if(id===6)assert(Math.abs(boltMax-.085)<1e-4)
 state.id++
 arms.remove(gun)
}
console.log(JSON.stringify({frames,previews,bones:all.length,firstPersonBones:armBones.length,headRays,minShoulderCM:+(minShoulder*100).toFixed(1),
 maxRotationDeg:Object.fromEntries(names.map((k,i)=>[k,+max[i].toFixed(3)])),
 headArc:+headArc.toFixed(3),headYaw:+headYaw.toFixed(3),headRoll:+headRoll.toFixed(3),gripErrorMM:+(1000*gripError).toFixed(3)}))
