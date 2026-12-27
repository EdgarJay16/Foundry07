// Offline acceptance. Run: node tools/district-routes.mjs
// Fork because authoritative simulation and path nodes are scoped to a room.
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

if(!process.argv.includes('--room')){
 for(const map of ['tide','relay']){
  const run=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--room'],{
   env:{...process.env,F07_MAP:map},stdio:'inherit'
  })
  if(run.error)throw run.error
  assert.equal(run.status,0,map)
 }
}else await check()

async function check(){
 const {arenaName,coop,expedition}=await import('../public/arena.mjs')
 const {floor,blocked,trace,move,contacts,spawns,blocks,halfWidth:W,halfDepth:D,stairs,loot}=await import('../public/world.mjs')
 const {district,districtBriefings}=await import('../public/district.mjs')
 const {lootFor}=await import('../public/distribution.mjs')
 const {tread,roomAt}=await import('../public/acoustics.mjs')
 const {path}=await import('../navigation.mjs')
 const {points,views}=district(coop)
 const targets=points.map(([x,z,n,,y])=>({x,y,z,n}))
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
 assert(expedition)
 assert.equal(spawns.length,coop?12:8)
 assert.equal(views.length,districtBriefings(coop).length+1)
 assert.equal(loot.length,0)
 for(const seed of [0,1,443,0xffffffff])assert.equal(lootFor(seed).length,0)
 assert.equal(targets.length,7)
 assert(targets.filter(p=>p.y>0).length>=2)
 assert(stairs.length>=(coop?12:24))
 for(const {x,y,z,n} of targets){
  assert(Number.isFinite(y))
  assert.equal(blocked(x,z,y,2.61),false,n+' interaction blocked')
  for(let r=0;r<2.64;r+=.4)for(let k=0;k<16;k++)
   assert(Math.abs(floor(x+Math.cos(k*.393)*r,z+Math.sin(k*.393)*r,y)-y)<.01,n+' bad support')
 }
 for(const [i,[x,y,z]] of views.entries())assert(!blocked(x,z,y-.4,.44,.81),'camera '+i+' inside wall')
 for(const [i,v] of spawns.entries()){
  assert(!blocked(v.x,v.z,v.y,1.35),'clipped spawn '+i)
  for(const [j,w] of spawns.entries()){
   if(j<=i||coop&&(i<4)===(j<4))continue
   const d=distance(v,w)
   for(const eye of [1.14,1.57]){
    const sight=trace(v.x,v.y+eye,v.z,(w.x-v.x)/d,(w.y-v.y)/d,(w.z-v.z)/d,d)
    assert(sight<d-.02,'open spawn lane: '+i+' to '+j)
   }
  }
 }
 for(const [i,a] of blocks.entries())for(let j=i+1;j<blocks.length;j++){
  const b=blocks[j]
  const overlap=Math.min(Math.min(a.r,b.r)-Math.max(a.l,b.l),Math.min(a.hi,b.hi)-Math.max(a.lo,b.lo),Math.min(a.s,b.s)-Math.max(a.n,b.n))
  assert(overlap<.0001,'overlap '+[a.tag,a.x,a.z,b.tag,b.x,b.z].join(' '))
 }
 // A* connectivity alone misses narrow lips on stair landings. Sweep 3
 // lanes in both directions with the same integrator as the referee.
 let climbs=0
 for(const dt of [1/30,1/60])for(const {x,z,y,rise,n,dir} of stairs){
  for(const dx of [0,-1,1])for(const down of [false,true]){
   const d=dir*(down?-1:1)
   const p={x:x+dx,z:z-d*1.2+(down?dir*n*.36:0),y:y+(down?rise:0),vx:0,vy:0,vz:0}
   const end=1.35+(down?0:n*.36)
   for(let i=0;i<4/dt&&(p.z-z)*d<end;i++)move(p,{x:0,z:d,run:true},dt)
   assert(Math.abs(p.y-(down?y:y+rise))<.24&&(p.z-z)*d>=end,'stair blocked at '+[x,z,dx,down].join(' '))
   climbs++
  }
 }
 let routes=0,longest=0,traversals=0
 for(const from of [...spawns,...targets])for(const to of targets){
  if(from===to)continue
  const route=path(from,to)
  assert(route.length&&distance(route.at(-1),to)<.85,'no route '+[from.x,from.z]+' → '+to.n)
  let prev=from,total=0
  for(const p of route){
   const d=distance(prev,p)
   assert(d<1.68,'broken path')
   prev=p;total+=d
  }
  // Trigger the high-frequency descent case as well as the native server
  // step. The old controller could run past a node while still airborne.
  for(const hz of [24,30,45,60,75,90,120,144,240]){
   const actor={...from,vy:0}
   for(const n of route){
    let elapsed=0
    while(distance(actor,n)>.56&&elapsed<1.15){
     const x=n.x-actor.x,z=n.z-actor.z,d=Math.hypot(x,z)||1
     move(actor,{x:x/d,z:z/d,run:true},1/hz)
     elapsed+=1/hz
    }
    if(distance(actor,n)>.56)assert.fail('stuck at '+[hz,n.x,n.y,n.z]+' heading for '+to.n)
   }
   assert(distance(actor,to)<.9,'wrong interaction floor')
   traversals++
  }
  longest=Math.max(longest,total);routes++
 }
 const rays=[]
 for(let z=-D+1;z<D;z+=3)for(let x=-W+1;x<W;x+=3){
  if(blocked(x,z,0,.38))continue
  for(let k=0;k<24;k++)rays.push(trace(x,1.66,z,Math.cos(k*Math.PI/12),0,Math.sin(k*Math.PI/12),220))
 }
 rays.sort((a,b)=>a-b)
 const percentiles=[.5,.9,.95,.99].map(k=>+rays[Math.floor(k*rays.length)].toFixed(1))
 assert(percentiles[3]<75&&percentiles[0]>8,'sightlines outside target range')
 const surface=(x,z,y=0)=>tread({x,y,z},contacts,false,false,false,null,arenaName)
 const acoustics=(x,z,y=0)=>roomAt({x,y,z},false,[],trace,false,arenaName)
 if(coop){
  assert.equal(surface(-33,27),'stone')
  assert.equal(surface(33,27),'tile')
  assert(acoustics(46,28).early>acoustics(0,0).early)
 }else{
  assert.equal(surface(36,11),'metal')
  assert.equal(surface(0,0),'tile')
  assert.equal(acoustics(0,0).inside,1)
  assert(acoustics(36,11).late<acoustics(0,0).late)
  for(const p of [...spawns,...targets])assert(trace(p.x,p.y+1.7,p.z,0,1,0,40)<32,'sky leak')
 }
 console.log(arenaName,{targets:targets.length,stairs:stairs.length,climbs,routes,traversals,longest:Math.round(longest),sightlines:percentiles})
}
