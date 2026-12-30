// Exercise regional shuffles, ground starts and collision integration without a browser.
import {capacity} from '../public/arena.mjs'
import assert from 'node:assert/strict'
import {loot,blocked,move,trace,guns,rng,walkSpeed,sprintSpeed} from '../public/world.mjs'
import {freshLoadout,gunFor,weaponTypes,fit,attachments,part,magazine,reloadTime} from '../public/loadout.mjs'
import {flightPlan,predicted,advance} from '../public/deploy.mjs'
import {lootFor} from '../public/distribution.mjs'
import {supplies,transfer,entries,fallen} from '../public/arsenal.mjs'
import {normalizeLook,looks} from '../public/outfit.mjs'
const random=rng(46264),seeds=[],spawns=new Set(),rounds=Number(process.argv[2]||300)
const all=new Map(),first=guns.map(()=>0)
let worst=0,short=Infinity,maxDup=0,occluded=0,types=[...weaponTypes.filter(t=>t!==-1),...attachments.map(a=>a.id),2,3,4,16,17]
const anchors=JSON.stringify(loot)
for(let i=0;i<rounds;i++){
 const seed=Math.floor(4294967295*random())+1,layout=lootFor(seed)
 const live=layout.filter(l=>!l.inactive)
 assert(layout.length===loot.length)
 assert(live.length>layout.length*.55&&live.length<layout.length*.74)
 const typesSeen=new Set(live.map(l=>l.t))
 assert(types.every(t=>typesSeen.has(t)))
 const count=new Map()
 for(const o of live)count.set(o.t,(count.get(o.t)||0)+1)
 for(const t of types){
  const bounds=all.get(t)||[Infinity,0]
  bounds[0]=Math.min(bounds[0],count.get(t))
  bounds[1]=Math.max(bounds[1],count.get(t));all.set(t,bounds)
 }
 if(i){
  const prev=lootFor(seeds[i-1][0])
  const dup=layout.filter((l,j)=>!l.inactive&&!prev[j].inactive&&l.t===prev[j].t).length/layout.length
  maxDup=Math.max(maxDup,dup)
  assert(dup<.16,'insufficient variation')
 }
 seeds.push([seed,layout.map(l=>l.inactive?'-':String.fromCharCode(65+l.t)).join('')])
 const plan=flightPlan(random,[],layout)
 assert.equal(plan.length,capacity)
 for(const [i,p] of plan.entries()){
  for(const q of plan.slice(0,i))assert(Math.hypot(p.x-q.x,p.z-q.z)>=18,'Ground deployments too close, seed '+seed)
  assert(!p.drop&&!blocked(p.x,p.z,p.y,.4,1.9))
  spawns.add(p.x+'/'+p.z)
  const closest=live.filter(l=>gunFor(l.t)>=0&&l.y===0).map(l=>{
   const dx=l.x-p.x,dz=l.z-p.z,d=Math.hypot(dx,dz,1.36)
   if(d>17||trace(p.x,1.48,p.z,dx/d,-1.36/d,dz/d,d)<d-.08)return
   return {gun:gunFor(l.t),distance:Math.hypot(dx,dz)}
  }).filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]
  if(!closest){occluded++;continue}
  short=Math.min(short,closest.distance);worst=Math.max(worst,closest.distance)
  first[closest.gun]++
 }
}
for(const [seed,text] of seeds)assert.equal(lootFor(seed).map(l=>l.inactive?'-':String.fromCharCode(65+l.t)).join(''),text)
assert.equal(JSON.stringify(loot),anchors)
assert.equal(occluded,0)
assert(first.every((n,i)=>n>0||i===3))
assert(short>2.85&&worst<12)
console.log(JSON.stringify({rounds,anchors:loot.length,countByType:Object.fromEntries(all),maxDup,sites:spawns.size,short,worst,occluded,first}))
for(let i=0;i<looks.length;i++){
 assert.equal(normalizeLook('not an outfit',i),looks[i])
 assert.equal(normalizeLook(looks[i]),looks[i])
}
const acquire=(p,t)=>{const l={t};const a=supplies(p,l);assert(a);transfer(p,l,a)}
const kit=()=>({...freshLoadout(),armor:0,hp:100})
const p=kit(),q=kit()
for(const t of [18,19,21,22,23,9,12,3,4,16,17])acquire(p,t)
for(const t of [21,22,23])assert(!p.bag.includes(t),'part fitted on pickup')
assert.equal(p.mods[6],448)
assert.equal(reloadTime(6,p.mods[6]),guns[6].load*.78)
assert.equal(magazine(6,p.mods[6]),5)
const pack=fallen({...p,weapon:6}),take=key=>{
 const add=supplies(q,pack,key)
 assert(add,'missing item '+key)
 return transfer(q,pack,add)
}
assert(entries(pack.contents).length>9)
take('p23')
assert.deepEqual(q.bag,[23])
assert(pack.contents.parts.includes(9)&&!pack.contents.parts.includes(23))
assert(!supplies(q,pack,'p23'))
const before=JSON.stringify(pack)
assert(!supplies(q,pack,'__proto__'))
assert(!supplies(q,pack,'g99'))
assert(!supplies(q,pack,'a7'))
assert.equal(JSON.stringify(pack),before)
take('g7');take('g6');assert(q.owned[7]&&q.owned[6]);assert.equal(q.mods[6],0)
assert.equal(q.ammo[6],15);assert.equal(q.ammo[7],216)
take('med');assert.equal(q.med,1);assert.equal(pack.contents.wraps,1)
take('plates');assert.equal(q.plates,1);assert.equal(pack.contents.heavyPlates,1)
take('heavyPlates');assert.equal(q.heavyPlates,1);assert.equal(q.armor,0)
for(const walk of [true,false]){
 const a={x:-100,y:0,z:93,vy:0,peek:0,crouch:0,vx:0,vz:0,drop:null},b=predicted(a)
 const v=[],release=[]
 for(let k=0;k<25;k++){
  const u={x:k<18?1:0,z:0,run:!walk}
  move(a,u,1/30);advance(b,u,1/30)
  assert.deepEqual(b,a)
  ;(k<18?v:release).push(+a.vx.toFixed(3))
 }
 const top=walk?walkSpeed:sprintSpeed
 assert(v[0]>(walk?.4:.85)&&v[0]<(walk?.65:1.15)&&v[3]>v[1])
 assert(v[5]<top&&v[7]===top)
 assert(v.every((n,i)=>i===0||n>=v[i-1]))
 assert.equal(v.at(-1),top)
 assert.equal(release.at(-1),0)
 console.log(JSON.stringify({walk,v,release}))
}
console.log('PASS seeded drop diversity, ground deployment, movement replay and item conservation')
