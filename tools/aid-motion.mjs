// Dev.cmd node --experimental-loader ./tools/three-alias.mjs tools/aid-motion.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor,firstPerson} from '../public/rig.mjs'
import {levelWeapon} from '../public/weapon-actions.mjs'
import {suppliesKit,usePose} from '../public/support.mjs'
import {aidKit} from '../public/aid-kit.mjs'

const load=file=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+file+'.glb')).buffer,'')
const [crew,hands,...weapons]=await Promise.all(['crew','sleeves','0','1','2','3'].map(load))
const kit=aidKit(hands)
const scene=new T.Scene(),view=new T.Scene(),guns=weapons.map(o=>o.scene)
guns.forEach(g=>view.add(g))
const subject=actor(scene,crew,guns,1,null,false,kit)
const player=firstPerson(view,hands,guns,kit)
const q={id:1,x:0,y:0,z:0,hp:100,yaw:.4,pitch:-.13,weapon:0,travel:0,pace:.5,crouch:0,bits:0}
const state={players:[q],loc:{x:0,y:0,z:1},id:0,yaw:0,pitch:0,ads:0,pace:0,swap:0,bits:0,run:false,sway:0,reload:0,play:true}
const batches=[view.getObjectByName('F07_Supplies'),scene.getObjectByName('F07_Supplies')]
const joints=batches.map(mesh=>['RadiusL','RadiusR','PalmL','PalmR'].map(k=>mesh.parent.getObjectByName(k)))
const world=o=>o.getWorldPosition(new T.Vector3())
let time=0,frames=0,maxSlip=0,screenClearance=1,tipZ=-1
// An inserted plate is 18 or 24 mm thick. Test the posed skinned glove,
// not only the palm pivot. The front face must hide the curled fingers.
function checkGrip(){
 const set=batches[0],plate=set.getObjectByName('F07_'+q.use)
 const width=q.use==='plate'?.096:.116
 const front=q.use==='plate'?.009:.012
 const inverse=new T.Matrix4().copy(plate.matrixWorld).invert()
 const point=new T.Vector3()
 const vertices=plate.geometry.attributes.position
 for(let j=0;j<vertices.count;j++){
  point.fromBufferAttribute(vertices,j).applyMatrix4(plate.matrixWorld)
  screenClearance=Math.min(screenClearance,-point.y)
 }
 set.parent.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const ids=o.geometry.attributes.skinIndex
  for(let k=0;k<ids.count;k++){
   const name=o.skeleton.bones[ids.getX(k)].name
   if(!/^(Index|Middle|Ring|Little)/.test(name))continue
   o.getVertexPosition(k,point).applyMatrix4(o.matrixWorld).applyMatrix4(inverse)
   if(Math.abs(point.x)>width-.005||Math.abs(point.y)>.089)continue
   tipZ=Math.max(tipZ,point.z)
   assert(point.z<front,'Fingertip exposed on face of plate: '+name+' '+point.z)
  }
 })
}
const tick=dt=>{
 time+=dt;frames++
 usePose(q)
 const {weapon,melee,use,useProgress,useDuration}=q
 const gun=guns[weapon]
 Object.assign(state,{weapon,melee,use,useProgress,useDuration,healing:q.heal>0,loading:Math.sin(useProgress*Math.PI)})
 levelWeapon(gun,weapon,q.bits,0)
 player.update(state,dt,time,gun)
 subject.update(state,dt,time)
 const active=use&&q.hp>0&&useProgress>.18&&useProgress<.8
 if(active)assert(!gun.visible)
 if(!use)assert(gun.visible)
 for(const [i,batch] of batches.entries()){
  if(active)assert(batch.visible&&batch.getObjectByName('F07_'+use).visible)
  if(!use||!q.hp)assert(!batch.visible)
  for(const joint of joints[i])assert(Number.isFinite(world(joint).lengthSq()))
  if(batch.visible&&batch.getObjectByName('F07_dressing').visible){
   const elbow=world(joints[i][0]),wrist=world(joints[i][2])
   const center=world(batch.getObjectByName('F07_dressing'))
   maxSlip=Math.max(maxSlip,center.distanceTo(elbow.lerp(wrist,.435)))
  }
 }
}
for(const fps of [12,60,144])for(const weapon of [0,3])for(const melee of (weapon?[0,1,2,3]:[0])){
 Object.assign(q,{weapon,melee})
 const dt=1/fps
 for(const item of suppliesKit){
  q.crouch=melee%2;q.peek=melee%3-1
  q.use=item.type
  for(let k=0;k*dt<item.duration;k++){
   q.heal=item.duration-k*dt
   tick(dt)
  }
  if(fps===60&&item.stat==='armor'){
   for(const fraction of [.33,.41,.49]){
    q.heal=item.duration*(1-fraction);tick(dt)
    view.updateMatrixWorld(true)
    checkGrip()
   }
  }
  q.heal=0;q.use='';tick(dt)
  for(const stop of [.13,.51,.71,.88]){
   q.heal=item.duration*(1-stop);q.use=item.type;tick(dt)
   q.heal=0;q.use='';tick(dt)
  }
  q.heal=item.duration*.5;q.use=item.type;tick(dt)
  q.hp=0;q.heal=0;q.use='';tick(dt)
  q.hp=100;tick(dt)
 }
}
assert(maxSlip<.0001)
assert(screenClearance>0&&tipZ>-.1)
console.log({frames,sightClearanceMM:Math.round(screenClearance*1000),tipZ:Math.round(tipZ*1000),maxSlipMM:maxSlip*1000,triangles:kit.children.map(m=>[m.name,m.geometry.index.count/3])})
