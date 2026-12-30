// Test the shared route and simulation data without an active room or browser.
import assert from 'node:assert/strict'
import {trainPlan,trainSpawn,trainBounds,trainViews} from '../public/train.mjs'
process.env.F07_MAP='train'
const {blocks,spawns,loot,blocked,move,floor,distance,trace,stairs}=await import('../public/world.mjs')
const {path}=await import('../navigation.mjs')
const {inReach}=await import('../public/arsenal.mjs')
assert.equal(spawns.length,2)
assert.equal(loot.length,40)
assert.equal(stairs.length,4)
assert.equal(trainPlan().panels.length,70)
for(const b of blocks)assert([b.x,b.y,b.z,b.w,b.h,b.d].every(Number.isFinite)&&b.w>0&&b.h>0&&b.d>0)
for(const l of loot){
 assert.equal(floor(l.x,l.z,l.y),l.y)
 assert(!blocked(l.x,l.z,l.y,.425,1.78),'Blocked loot '+JSON.stringify(l))
}
const starts=[]
for(const side of [0,1])for(const roof of [false,true])for(const lane of [-1,0,1]){
 const p=trainSpawn(side,roof,lane)
 assert(!blocked(p.x,p.z,p.y,.4,1.85))
 assert.equal(floor(p.x,p.z,p.y),p.y)
 const base=(side*2+Number(roof))*6
 const own=loot.slice(base,base+6)
 assert(own.every(l=>l.y===p.y&&Math.abs(p.z-l.z)<4))
 assert(own.slice(0,4).every(l=>inReach(p,l)))
 for(const offset of [-.7,0,.7]){
  const d=Math.hypot(offset-p.x,86)
  assert(trace(p.x,p.y+1.56,p.z,(offset-p.x)/d,0,(side?86:-86)/d,d)<d)
 }
 starts.push(p)
}
for(const [x,y,z] of trainViews)assert(!blocked(x,z,y-.4,.24,.84))
let paths=0,ticks=0
for(const s of stairs)for(const run of [false,true]){
 const p={x:s.x,z:s.z-s.dir*1.1,y:0,vy:0}
 for(const n of [1,-1]){
  // Cross the actual landing. A fixed timer can stop short of the top step.
  const target=s.z+s.dir*(n===1?s.n*.36+.24:-.65)
  let t=0
  while((target-p.z)*s.dir*n>.05&&t++<90)move(p,{x:0,z:s.dir*n,run},1/30)
  assert(t<=90,'Stalled on stair '+JSON.stringify({p,s,n,run}))
  for(let i=0;i<16;i++)move(p,{x:0,z:0},1/30)
  assert(Math.abs(p.y-(n===1?s.rise:0))<.05,'Failed return on stair '+JSON.stringify({p,s,n,run}))
 }
}
for(const roof of [false,true])for(const dir of [-1,1]){
 const p={x:0,z:24,y:roof?3.2:0,vy:0}
 // The freight car has an unguarded loading bay on either side.
 if(!roof){p.z=0;p.x=1.4*dir}
 for(let i=0;i<48;i++)move(p,{x:dir,z:0},1/30)
 assert(p.y<-.36,'Fall must not be arrested '+JSON.stringify(p))
}
const failures=[]
for(const origin of starts)for(const goal of [...loot,...starts.filter(s=>!s.x)]){
 const p={...origin}
 const nodes=path(p,goal)
 for(const n of nodes){
  for(let i=0;i<48&&distance(p,n)>.56;i++){
   const x=n.x-p.x,z=n.z-p.z,d=Math.hypot(x,z)||1
   move(p,{x:x/d,z:z/d,run:true},1/30);ticks++
  }
  if(distance(p,n)>.56||p.y<0){
   failures.push({p,n,origin,goal});break
  }
 }
 if(distance(p,goal)>1.62)failures.push({origin,goal,p})
 paths++
}
if(failures.length)console.log(failures.slice(0,3))
assert.equal(failures.length,0)
console.log('PASS train route traversal, circulation, roof and side falls, sightlines and supplies',{paths,ticks})

if(process.argv.includes('--mesh')){
 const T=await import('three/webgpu')
 const {buildTrain}=await import('../public/train-render.mjs')
 for(const level of [0,2]){
  const materials=Object.fromEntries(['hull','floor','cloth','lamp','paint','pane','far'].map(k=>[k,new T.MeshStandardNodeMaterial()]))
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(68,16/9,.105,440)
  const start=performance.now(),update=buildTrain(scene,{materials,level}),time=Math.round(performance.now()-start)
  let size=0,nt=0,nv=0
  for(const m of scene.children){
   const g=m.geometry
   for(const attr of Object.values(g.attributes)){
    assert(attr.array.every(Number.isFinite))
    size+=attr.array.byteLength
    assert.equal(attr.count,g.attributes.position.count)
   }
   assert(g.index.array.every(j=>j<g.attributes.position.count))
   size+=g.index.array.byteLength
   nt+=g.index.count/3*(m.count||1)
   nv+=g.attributes.position.count
  }
  const bridge=scene.children.find(m=>m.name.includes('/bridge/'))
  update(cam,0,false);const origin=bridge.position.z;update(cam,.125,false)
  assert(Math.abs(bridge.position.z-origin-.125*trainBounds.speed)<1e-6)
  console.log({level,size,meshes:scene.children.length,triangles:nt,vertices:nv,time})
 }
}
