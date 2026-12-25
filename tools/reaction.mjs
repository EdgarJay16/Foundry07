// Dev.cmd node --experimental-loader ./tools/three-alias.mjs tools/reaction.mjs
import * as T from 'three/webgpu'
import {GLTFLoader} from '../public/vendor/GLTFLoader.js'
import {actor} from '../public/rig.mjs'
import {impulse,flinch} from '../public/reaction.mjs'
import {LastMoment} from '../public/finale.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const load=file=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/assets/'+file+'.glb')).buffer,'')
const man=actor(new T.Scene(),await load('crew'),[(await load('0-far')).scene],1)
const {root}=man
const pos=k=>root.getObjectByName(k).getWorldPosition(new T.Vector3())
const skins=[]
root.traverse(o=>{if(o.isSkinnedMesh)skins.push(o)})
const joints=['Hips','Head','Chest','PalmL','PalmR','BootL','BootR','CalfL','CalfR']
const q={id:1,x:0,y:0,z:0,hp:100,yaw:0,pitch:0,weapon:0,travel:0,pace:0,crouch:0}
const state={players:[q],id:-1,loc:{x:0,y:1,z:2},play:true}
const strike={i:0,serial:41,from:[0,1.48,-8],to:[0,1.24,0],victim:1,body:true}
assert(flinch(.038,impulse(strike,q))>.8)
assert(flinch(.038,impulse({...strike,shield:true},q))<flinch(.038,impulse(strike,q)))
const replay=new LastMoment()
replay.record({round:1,phase:'play',id:1,players:[{...q,id:0},{...q}]},100,false)
replay.note(strike,1,179)
replay.record({round:1,phase:'play',id:1,players:[{...q,id:0},{...q,hp:0}]},200,false)
assert.equal(replay.sample(399).impact,false)
assert.equal(replay.sample(500).impact,strike)
assert.equal(replay.sample(501).impact,false)
assert(Math.abs(replay.sample(1200).fall-.34)<.00001)
let clock=0,samples=0,maxError=0,lowest=1
const tick=(dt,fall,hide=false)=>{
 man.update({...state,replay:fall==null?null:{victim:1,fall}},dt,clock+=dt,hide)
 root.updateMatrixWorld(true)
}
function stand(){
 q.hp=100
 for(let n=0;n<40;n++)tick(1/60)
 assert(root.visible&&pos('Head').y>(q.crouch?.94:1.4))
 assert(!root.getObjectByName('F07_Contact')?.visible,'Contact shadow leaked into a new life')
}
const near=(x,y,e=.0001)=>assert(Math.abs(x-y)<e,'Expected '+x+' near '+y)
const baseline=[],ends=new Set()
for(const fps of [144,30,12]){
 for(let row=0;row<16;row++){
  Object.assign(q,{yaw:-2.68,pitch:-.11,pace:row%4===2?.93:0,travel:1.8+row*.7,forward:1,crouch:row%4===3?1:0})
  stand()
  const a=row*Math.PI/8
  man.onImpact({...strike,from:[-3*Math.sin(a),1.47,-3*Math.cos(a)],head:row%4===1,kill:true,serial:row+31})
  q.hp=0
  for(let n=1;n<fps*1.34;n++){
   tick(1/fps,n/fps)
   for(const side of ['L','R']){
    near(pos('Humerus'+side).distanceTo(pos('Radius'+side)),.329)
    near(pos('Radius'+side).distanceTo(pos('Palm'+side)),.306)
   }
   assert(pos('Head').y>.119&&Number.isFinite(pos('Head').lengthSq()))
   samples++
  }
  tick(1/fps,1.4)
  assert(root.getObjectByName('F07_Contact')?.visible,'Missing level-ground contact shadow')
  const points=joints.map(pos)
  if(fps===144){
   baseline.push(points)
   ends.add(Math.round(Math.atan2(points[1].x,points[1].z)*4))
   for(const skin of skins){
    const attr=skin.geometry.attributes.skinIndex,v=new T.Vector3()
    for(let k=0;k<attr.count;k++){
     if(!joints.includes(skin.skeleton.bones[attr.getX(k)].name))continue
     const p=skin.getVertexPosition(k,v).applyMatrix4(skin.matrixWorld)
     lowest=Math.min(lowest,p.y)
     assert(p.y>-.04,'Main joint penetrated level ground at '+p.y)
    }
   }
  }
  tick(1/fps,1.45,true);assert(!root.visible)
  tick(1/fps,1.6);assert(root.visible)
  for(const [n,key] of joints.entries()){
   maxError=Math.max(maxError,pos(key).distanceTo(baseline[row][n]))
  }
 }
}
assert(ends.size>8&&maxError<.001,JSON.stringify({ends:ends.size,maxError}))
Object.assign(q,{yaw:0,pitch:0,pace:0,crouch:0,y:2.2,vy:-1})
stand()
q.hp=0
tick(.016,.01)
const height=pos('Head').y
tick(.016,.33);assert(pos('Head').y<height-.7)
tick(.016,1.3);assert(pos('Head').y<.32)
q.y=q.vy=0
stand()
const side=pos('Chest').x
man.onImpact({...strike,from:[-3,1.2,0]})
tick(.04)
assert(pos('Chest').x>side+.021)
for(let k=0;k<48;k++)tick(1/60)
near(pos('Chest').x,side,.004)
console.log({samples,uniqueHeadings:ends.size,lowestMM:Math.round(1000*lowest),maxResampleMM:maxError*1000})
