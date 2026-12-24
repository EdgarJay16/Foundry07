// node tools/campus-map.mjs
// node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/campus-map.mjs --mesh 0
import assert from 'node:assert/strict'
import {campusPlan,campusSpawns,campusViews,campusBriefings,campusBounds,visibleCampusBatch} from '../public/campus.mjs'

process.env.F07_MAP='school'
const {blocks,spawns,loot,blocked,move,floor,distance,trace,rails,stairs,rayBox}=await import('../public/world.mjs')
const {path}=await import('../navigation.mjs')
const plan=campusPlan()
assert.deepEqual(spawns,campusSpawns)
assert.equal(spawns.length,4)
assert.deepEqual(campusBounds,{halfWidth:26,halfDepth:11,levelHeight:4})
assert.equal(campusViews.length,7)
assert.equal(campusBriefings.length,6)
assert.equal(stairs.length,12)
assert.equal(rails.length,14)
assert.equal(loot.length,124)
assert.equal(plan.rooms.filter(r=>r.kind==='studio').length,3)
assert.deepEqual(plan.rooms.filter(r=>r.kind==='class').map(r=>r.name),Array.from({length:9},(_,j)=>'高三'+(j+1)+'班'))
for(const name of ['教学处','班主任办公室'])assert(plan.rooms.some(r=>r.name===name))
for(const [i,p] of spawns.entries()){
 assert.equal(p.y,4*i)
 assert.equal(floor(p.x,p.z,p.y),p.y)
 assert(!blocked(p.x,p.z,p.y))
 assert(!blocked(0,-1.5,p.y,1.56,1.83))
 assert.equal(floor(0,-1.5,p.y),p.y)
 assert.equal(loot.filter(l=>l.y===p.y).length,31)
}
for(const [x,y,z] of campusViews)assert(!blocked(x,z,y-.4,.24,.84))
for(const b of blocks)assert([b.x,b.y,b.z,b.w,b.h,b.d].every(Number.isFinite)&&b.w>0&&b.h>0&&b.d>0)
for(const l of loot){
 assert.equal(floor(l.x,l.z,l.y),l.y)
 assert(!blocked(l.x,l.z,l.y,.67,1.8))
}
for(const r of plan.rooms){
 for(const x of r.doors)assert(!blocked(x,1.08,r.y,.58,2.1),'Blocked doorway '+r.name)
}
// Open space below the furniture must stay open, and the impact normal
// must come from the sloping board rather than its movement bounds.
for(const b of blocks){
 if(!['desks','easel','stool'].includes(b.campusRole))continue
 const x=b.r+.038
 assert.equal(trace(x,b.lo+.31,b.z,-1,0,0,b.w+.06),b.w+.06)
 if(b.campusRole==='stool')continue
 const h=b.campusRole==='easel'?1.19:.73,m={}
 const distance=trace(x,b.lo+h,b.z,-1,0,0,b.w+.06,m)
 assert(distance<b.w)
 const slope=b.campusRole==='easel'?.139:0
 assert(Math.hypot(m.normal[0]-Math.cos(slope),m.normal[1]-Math.sin(slope),m.normal[2])<1e-6)
}
for(const s of [-1,1])for(let f=0;f<4;f++){
 const y=f*4
 assert(trace(s*12,y+1.54,-1.68,0,0,1,9)<3)
 assert(trace(s*12,y+1.54,9.61,-s,0,0,24)>23)
 if(f<3)assert(trace(0,y+1.45,0,0,1,0,8)<2.5)
}
let walks=0,steps=0
for(const origin of spawns)for(const goal of [...loot,...spawns]){
 if(origin===goal)continue
 const p={...origin,vy:0}
 for(const n of path(p,goal)){
  for(let i=0;i<60&&distance(p,n)>.56;i++){
   const x=n.x-p.x,z=n.z-p.z,d=Math.hypot(x,z)||1
   move(p,{x:x/d,z:z/d,run:true},1/30)
   steps++
  }
  assert(distance(p,n)<=.56,'Stuck '+JSON.stringify({origin,goal,p,n}))
 }
 assert(distance(p,goal)<1.61,'Unreachable '+JSON.stringify({origin,goal,p}))
 walks++
}
// Force both U-shaped stairs in both directions. The nearest of the two
// may otherwise conceal an obstruction on a route to a particular floor.
for(const s of [-1,1]){
 const via=[]
 for(let i=0;i<3;i++){
  via.push([20*s,4*i,-2],[20*s,4*i+2,-9],[24*s,4*i+2,-9],[24*s,4*i+4,-2])
 }
 const p={x:20*s,y:0,z:-2,vy:0}
 for(const [X,Y,Z] of [...via,...via.slice().reverse()]){
  for(let i=0;i<200&&Math.hypot(X-p.x,Z-p.z)>.08;i++){
   move(p,{x:X-p.x,z:Z-p.z},1/30)
  }
  assert(Math.hypot(X-p.x,Y-p.y,Z-p.z)<.23,'Stair turn '+JSON.stringify({X,Y,Z,p}))
 }
}
// Independent of Three. Compare discarded furniture bounds with physical
// line of sight from the indoor viewpoints, stair treads and pickup sites.
const cameras=campusViews.map(([x,y,z])=>({x,y,z}))
for(const {x,y,z} of loot)cameras.push({x,y:y+1.57,z})
for(const s of stairs)cameras.push({x:s.x,y:s.y+2.57,z:s.z+1.8*s.dir})
let rays=0,bad=[],skipped=0
for(const b of blocks.filter(p=>p.tag==='furniture')){
 const B={min:{x:b.l,y:b.lo,z:b.n},max:{x:b.r,y:b.hi,z:b.s}}
 const room=plan.rooms.find(r=>b.lo>=r.y-.01&&b.lo<r.y+3.9&&Math.abs(r.x-b.x)<=r.width/2&&b.z>1.2)
 for(const p of cameras){
  rays++
  if(visibleCampusBatch(p,B,room))continue
  skipped++
  const D=distance(p,b),u=(b.x-p.x)/D,v=(b.y-p.y)/D,w=(b.z-p.z)/D
  const contact=b.hit?b.hit(p.x,p.y,p.z,u,v,w):rayBox(p.x,p.y,p.z,u,v,w,b)
  const limit=Math.min(contact,D)
  if(limit<.05)continue
  if(trace(p.x,p.y,p.z,u,v,w,limit)>limit-.0001)bad.push({p,b:[b.x,b.y,b.z],kind:b.campusRole})
 }
}
assert.equal(bad.length,0,'Visible object culled '+JSON.stringify(bad.slice(0,3)))
console.log(JSON.stringify({walks,steps,stairs:stairs.length,blocks:blocks.length,loot:loot.length,levels:4,rays,skipped}))
const at=process.argv.indexOf('--mesh')
if(at>=0){
 const level=Number(process.argv[at+1]||0)
 const T=await import('three/webgpu')
 const {buildCampus}=await import('../public/campus-render.mjs')
 // CPU geometry and culling only. The actual painted canvases and shader
 // compilation are checked in the separate browser capture.
 const materials=Object.fromEntries(['paint','oak','art','lamp','stone','glass','foliage'].map(k=>[k,new T.MeshStandardNodeMaterial()]))
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(68,16/9,.105,440)
 const start=performance.now(),cull=buildCampus(scene,{cam,materials,level}),duration=performance.now()-start
 let vertices=0,triangles=0,bytes=0
 for(const m of scene.children){
  const g=m.geometry
  assert(m.material)
  const n=g.attributes.position.count
  for(const attr of Object.values(g.attributes)){
   assert.equal(attr.count,n)
   assert(attr.array.every(Number.isFinite),m.name)
   bytes+=attr.array.byteLength
  }
  bytes+=g.index.array.byteLength
  assert(g.index.array.every(j=>j<n))
  vertices+=n;triangles+=g.index.count/3
 }
 const views=[]
 const frustum=new T.Frustum()
 for(const [x,y,z,yaw,pitch] of campusViews){
  cam.position.set(x,y,z);cam.rotation.set(pitch,-yaw,0,'YXZ')
  cam.updateMatrixWorld();cull(cam)
  frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  let visible=0,drawn=0,hidden=0
  for(const m of scene.children){
   if(!m.visible)hidden++
   else if(frustum.intersectsObject(m)){visible++;drawn+=m.geometry.index.count/3}
  }
  views.push({visible,hidden,drawn})
 }
 console.log(JSON.stringify({level,meshes:scene.children.length,vertices,triangles,bytes,duration:Math.round(duration),views}))
}
