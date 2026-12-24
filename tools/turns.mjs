// Stress actual skinned joints while remote samples arrive irregularly.
// Extract transforms in body coordinates: a fast whole-body turn is not neck twist.
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
if(process.argv.includes('--baseline')){
 const prior=execFileSync('git',['show','e7289d9:public/rig.mjs'],{encoding:'utf8',windowsHide:true})
 const target=new URL('../public/rig.mjs',import.meta.url).href
 registerHooks({load(url,ctx,next){
  if(url===target)return {shortCircuit:true,format:'module',source:prior}
  return next(url,ctx)
 }})
}
const {actor}=await import('../public/rig.mjs')
import {install} from '../public/furniture.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const load=async name=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+name+'.glb')).buffer,'')
const asset=await load('crew')
const weapons=await Promise.all(['0-far','1-far','2-far','3','4-far','5-far','w6-far','w7-far','w8-far'].map(async id=>(await load(id)).scene))
install(weapons,(await load('6-far')).scene)
const man=actor(new T.Scene(),asset,weapons,1),root=man.root
const Q=()=>new T.Quaternion(),deg=180/Math.PI
const joint=['Chest','Neck','Head'].map(k=>root.getObjectByName(k))
const rest=joint.map(b=>b.getWorldQuaternion(Q()).invert())
const pose=()=>joint.map((b,i)=>root.getWorldQuaternion(Q()).invert().multiply(b.getWorldQuaternion(Q())).multiply(rest[i]))
const q={id:1,x:0,y:0,z:0,yaw:0,pitch:0,peek:0,crouch:0,vy:0,hp:100,weapon:1,pace:1,travel:0}
const state={id:0,play:true,players:[q],loc:{x:1,y:0,z:0}}
let t=0,frames=0,maxArc=0,maxYaw=0,maxRoll=0,maxStep=0,peakRate=0,maxChest=0,flip=0
for(const rate of [24,30,60,144,240])for(const range of [3,27,68]){
 state.loc.x=range
 let last,elapsed=0
 for(let n=0;n<560;n++){
  const dt=(n%71===34?3:1)/rate
  t+=dt;elapsed+=dt
  const a=n%36
  q.yaw=Math.atan2(Math.sin((n-18)*.34),Math.cos((n-18)*.34))
  q.pitch=a<17?1.51:-1.51
  q.peek=a<5?0:a<22?1:-1
  q.crouch=n%25>12?1:0
  q.pace=n%57>11?.95:0
  q.travel+=dt*q.pace*7
  q.ads=n%51<17
  q.weapon=Math.floor(n/70)%9
  if(n%49===4)man.onImpact()
  if(n%15===2)man.onShot()
  man.update(state,dt,t)
  frames++
  // Count elapsed time between poses actually evaluated by the LOD,
  // not between browser frames that simply reused the previous skeleton.
  if(last&&last.root.angleTo(root.quaternion)<.0001)continue
  const [chest,neck,head]=pose(),view=new T.Euler().setFromQuaternion(head,'YXZ')
  const relative=chest.clone().invert().multiply(head)
  assert(Number.isFinite(head.length()+neck.length()+chest.length()))
  maxArc=Math.max(maxArc,chest.angleTo(head)*deg)
  maxYaw=Math.max(maxYaw,Math.abs(view.y)*deg)
  maxRoll=Math.max(maxRoll,Math.abs(view.z)*deg)
  if(last){
   const step=last.relative.angleTo(relative)*deg
   maxStep=Math.max(maxStep,step)
   peakRate=Math.max(peakRate,step/elapsed)
   maxChest=Math.max(maxChest,last.chest.angleTo(chest)*deg)
   if(step>30)flip++
   elapsed=0
  }
  last={chest,head,relative,root:root.quaternion.clone()};elapsed=0
 }
 state.play=false;man.update(state,1/60,t+=1/60);state.play=true
}
console.log(JSON.stringify({frames,maxArc,maxYaw,maxRoll,maxStep,peakRate,maxChest,flip}))
if(!process.argv.includes('--baseline')){
 assert(maxArc<=26&&maxStep<13&&peakRate<370&&maxYaw<6&&maxRoll<15&&flip===0)
}
