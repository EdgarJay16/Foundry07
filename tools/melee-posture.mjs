// .\Dev.cmd node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/melee-posture.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor} from '../public/rig.mjs'

const load=name=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+name+'.glb')).buffer,'')
const props=(await load(3)).scene
const operator=actor(new T.Scene(),await load('crew'),[new T.Group(),new T.Group(),new T.Group(),props],1)
const q={x:0,y:0,z:-3,yaw:0,pitch:0,hp:100,id:1,look:'0210100444',weapon:3,melee:0,bits:0,load:0,pace:0,travel:0,vy:0}
const state={players:[q],play:true,id:0,loc:{x:0,y:0,z:0},portrait:true}
const {root}=operator
const bind=root.getObjectByName('ThumbR0').quaternion.clone()
const point=bone=>root.getObjectByName(bone).getWorldPosition(new T.Vector3())
const peaks={portrait:[0,0],field:[0,0]}
const fingers=['Index','Middle','Ring','Little']
let time=0,frames=0,previous=null,step=0
function check(){
 const dt=1/90
 operator.update(state,dt,time+=dt)
 root.updateMatrixWorld(true)
 const gun=root.getObjectByName('F07_Sabre').parent
 if(!state.portrait){
  if(previous)step=Math.max(step,gun.quaternion.angleTo(previous)*180/Math.PI)
  previous=gun.quaternion.clone()
 }
 frames++
 const angles=state.portrait?peaks.portrait:peaks.field
 for(const [i,s] of ['R','L'].entries()){
  const base=point('Palm'+s),elbow=point('Radius'+s),finger=point('Middle'+s+'0')
  const angle=base.clone().sub(elbow).angleTo(finger.sub(base))*180/Math.PI
  assert(angle<26,'Wrist bend '+angle+'° in pose '+q.melee+' '+s)
  angles[i]=Math.max(angles[i],angle)
  if(i&&(!state.portrait||q.melee!==1))continue
  const knuckles=fingers.map(name=>gun.worldToLocal(point(name+s+2)))
  for(const [n,joint] of knuckles.entries()){
   const radius=Math.hypot(joint.x,joint.z)
   assert(radius>.021&&radius<.046,'Finger off grip '+s+n+' '+radius)
   if(n)assert(knuckles[n-1].y-joint.y>.014,'Stacked fingers '+s+n)
  }
  assert(knuckles[0].y<(i?-.102:.016)&&knuckles[3].y>(i?-.215:-.092),'Hold outside wrap')
 }
}
for(let id=0;id<4;id++){
 q.melee=id
 for(let j=0;j<80;j++){
  q.yaw=j*.079
  check()
 }
}
state.portrait=false
for(let id=0;id<4;id++){
 q.melee=id
 for(const pitch of [0,-.65,.68]){
  previous=null
  q.pitch=pitch
  q.crouch=pitch<0?1:0
  for(let j=0;j<116;j++){
   q.peek=Math.sin(.05*j)*.85
   if(j===14||j===60)operator.onShot({i:3})
   check()
  }
 }
}
assert(step<18,'Melee rotation jumped '+step+' degrees in 11 ms')
state.portrait=true
q.fitting=true
operator.update(state,1/60,time+1/60)
assert(root.getObjectByName('ThumbR0').quaternion.angleTo(bind)<.001,'Hand pose carried into changing room')
console.log('PASS',frames,'poses, max degrees [R,L]',peaks,'max swing step at 90 Hz',step)
