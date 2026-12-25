// node tools/estuary.mjs
// node tools/estuary.mjs --sightlines
// node --experimental-loader ./tools/three-alias.mjs tools/estuary.mjs --geometry
import assert from 'node:assert/strict'
import {halfWidth,halfDepth,initialRadius,blocks,loot,spawns,move,blocked,floor,distance,trace,eyePoint} from '../public/world.mjs'
import {path} from '../navigation.mjs'

assert.equal(4*halfWidth*halfDepth,60000)
assert(initialRadius>Math.hypot(halfWidth,halfDepth))
assert.equal(blocks.filter(b=>b.tag==='shopRoof').length,4)
// The 107 wing anchors follow the per-lane entries, which can grow.
const extra=loot.slice(-107)
assert.equal(extra.length,107)
assert.equal(extra.filter(p=>Math.abs(p.x)>120).length,83)
for(const p of extra)assert(!blocked(p.x,p.z,p.y,.81,1.9))
assert.equal(floor(38,0,0),0)
assert.equal(floor(38,0,-4),-4)
assert.equal(floor(135,0,4),4)
assert(Math.abs(trace(122,1.57,-3,1,0,0,10)-2.19)<.001)
assert.equal(trace(122,1.57,-.1,1,0,0,7),7)
for(const b of blocks.filter(b=>b.tag==='ring')){
 assert(b.contact(0,15.5,.01))
 assert(!b.contact(0,17.6,.01))
 assert(!b.contact(9,9,.01))
}
// Check actual acceleration, step clearance and turning radius, including
// the old gallery and upper decks. A graph edge alone cannot verify this.
for(const [i,goal] of loot.entries()){
 const p={...spawns.at(goal.x>0?-1:0),vy:0}
 for(const n of path(p,goal)){
  let j=0
  while(distance(p,n)>.56&&j++<50){
   const x=n.x-p.x,z=n.z-p.z,d=Math.hypot(x,z)||1
   move(p,{x:x/d,z:z/d,run:true},1/30)
  }
  assert(distance(p,n)<=.56,`Stuck en route to item ${i} at ${n.x}, ${n.y}, ${n.z}`)
 }
 assert(distance(p,goal)<1.6,`Cannot reach item ${i}`)
}
console.log('Walked to',loot.length,'supply locations')

// Paired checks for the new firing lanes. Test every flank using the same
// accelerated movement as a player, then peek from the near-side edge.
const sections=[
 [-32,-43.5],[-114,-41.5],[47,-40],[111,-71],[70,26],[-37,19],
 [11,-1.5],[1.5,51],[-103.5,69],[54.5,69],[-124.5,-73.5],
 [-11.5,-57.5],[131.5,2.5],[64.5,.5],[-1.5,6],[123,-28]
]
let passes=0,rays=0,leans=0
for(const [x,z] of sections){
 const block=blocks.find(b=>b.x===x&&b.z===z&&(b.tag==='switchgear'||b.tag==='machine'))
 assert(block&&block.lo<=.01&&block.hi>1.74,`No grounded cover at ${x}, ${z}`)
 for(const lateral of [0,1])for(const side of [-1,1]){
  const span=(lateral?block.d:block.w)*.5+.62,normal=(lateral?block.w:block.d)*.5
  const at=(a,b)=>({x:x+(lateral?b:a),y:0,z:z+(lateral?a:b)})
  const mid=at(0,side*(normal+.62))
  for(const h of [1.57,1.144]){
   const hit=trace(mid.x,h,mid.z,lateral?-side:0,0,lateral?0:-side,3)
   assert(Math.abs(hit-.62)<.002,`Incorrect flank of ${x},${z} at ${h}, hit ${hit}`)
   rays++
  }
  for(const crouch of [false,true]){
   // At 38 cm the torso is clear but the head would clip if the full
   // 32 cm lean were applied. Check in both directions without moving feet.
   const yaw=lateral?0:Math.PI/2
   const p={...at(0,side*(normal+.38)),vy:0,yaw}
   const hold=peek=>{for(let i=0;i<14;i++)move(p,{x:0,z:0,crouch,peek,yaw},1/30)}
   hold(-side)
   const eye=eyePoint(p),gap=lateral?Math.abs(eye.x-x):Math.abs(eye.z-z)
   assert(p.peek*(-side)>0&&gap-normal>.157,`Head entered cover at ${x},${z}`)
   hold(side)
   assert.equal(p.peek,side,`Lean failed to clear at ${x},${z}`)
   hold(0)
   assert.equal(p.peek,0)
   leans++
  }
  for(const sign of [-1,1])for(const crouch of [false,true]){
   const p={...at(-span*sign,side*(normal+.62)),vy:0},goal=at(span*sign,side*(normal+.62))
   assert(!blocked(p.x,p.z,0)&&!blocked(goal.x,goal.z,0),`Access at ${x},${z} ${lateral},${side}`)
   let steps=0
   while(distance(p,goal)>.2&&steps++<160){
    move(p,{x:lateral?0:sign,z:lateral?sign:0,crouch,run:!crouch},1/30)
    assert(!blocked(p.x,p.z,p.y),`Overlap near ${x},${z}`)
   }
   assert(distance(p,goal)<=.2,`Blocked near ${x},${z}`)
   passes++
  }
 }
}
console.log('Flanks tested',sections.length,'covers,',passes,'runs,',leans,'lean reversals and',rays,'sight checks')

if(process.argv.includes('--sightlines')){
 // Keep the old sample alignment and include both 30 m extensions.
 // Use the map diagonal so a weapon's range limit cannot hide a gap.
 const diagonal=Math.hypot(2*halfWidth,2*halfDepth)
 let total=0,longest=0,extended=0,line
 for(const [margin,z0,step,n,h] of [[3,-97,5,24,1.57],[2,-98,3,44,1.57],[3,-97,3,36,1.17],[3,-95,4,52,1.7]]){
  const directions=Array.from({length:n},(_,i)=>[Math.sin(i*Math.PI/n),Math.cos(i*Math.PI/n)])
  for(let x=margin-halfWidth;x<halfWidth;x+=step)for(let z=z0;z<halfDepth;z+=step){
   if(blocked(x,z,0))continue
   for(const [dx,dz] of directions){
    const d=trace(x,h,z,dx,0,dz,diagonal)
    total++
    if(d>90)extended++
    if(d>longest){longest=d;line={x,z,h,dx,dz}}
   }
  }
 }
 console.log(JSON.stringify({total,extended,longest,line}))
 assert.equal(extended,0,'Ground sightlines longer than 90 m')
}

if(process.argv.includes('--geometry')){
 const T=await import('three/webgpu')
 const {build}=await import('../public/foundry.mjs')
 const scene=new T.Scene()
 const mats=Object.fromEntries(['floor','metal','concrete','brick','shell','glass','bulb','window'].map(k=>[k,new T.MeshStandardMaterial()]))
 const world=build(scene,mats),faces=new Set()
 let pavement=0,other=0
 for(const mesh of scene.children){
  const {attributes,index}=mesh.geometry,{position:p,normal:n}=attributes
  for(const attribute of Object.values(attributes))assert(attribute.array.every(Number.isFinite))
  for(let i=0;i<index.count;i+=3){
   const a=index.array[i],b=index.array[i+1],c=index.array[i+2],y=p.getY(a)
   if(n.getY(a)<.999||Math.abs(y-p.getY(b))>.0001||Math.abs(y-p.getY(c))>.0001)continue
   if(![0,4,6,12,18].some(h=>Math.abs(h-y)<.0005))continue
   const area=Math.abs((p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))-(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a)))*.5
   if(area<1e-7)continue
   const key=[a,b,c].map(j=>[p.getX(j),p.getY(j),p.getZ(j)].map(v=>+v.toFixed(3)).join(',')).sort().join('/')
   assert(!faces.has(key),'Duplicate walk surface '+key)
   faces.add(key)
   if(Math.abs(y)<.0001){
    if(mesh.material===mats.floor)pavement+=area
    else other+=area
   }
  }
 }
 // The only metal flush with the pavement is the top tread at each mouth.
 assert(Math.abs(pavement-(60000-2*6*7.2))<.005)
 assert(Math.abs(other-2*6*.36)<.005)
 world.surfaces.forEach((o,i)=>o.visible=!!(i%2))
 const visible=scene.children.map(o=>o.visible)
 world.maskGround(true)
 assert(world.floorMeshes.every(o=>!o.visible))
 world.maskGround(false)
 assert(scene.children.every((o,i)=>o.visible===visible[i]))
  for(const [x,y,z] of [[-33,1.6,20],[120,4,48],[38,-2.41,13]]){
   world.cull(new T.Vector3(x,y,z),false)
   const before=scene.children.map(o=>o.visible)
   world.maskGround(true)
   assert(world.floorMeshes.every(o=>!o.visible))
   world.maskGround(false)
   assert.deepEqual(scene.children.map(o=>o.visible),before)
   const near=new T.OrthographicCamera(-18,18),far=new T.OrthographicCamera(-175,175)
   for(const o of scene.children.filter(m=>m.castShadow)){
    const g=o.geometry,range=g.drawRange.count
    for(const camera of [near,far]){
     o.onBeforeShadow(null,o,camera,camera,g)
     assert(g.drawRange.count<=range)
     if(camera===near)assert.equal(g.drawRange.count,range)
     o.onAfterShadow(null,o,camera,camera,g)
     assert.equal(g.drawRange.count,range)
    }
   }
  }
 console.log('Pavement area',pavement.toFixed(2),'m², unique walk faces',faces.size)
}
