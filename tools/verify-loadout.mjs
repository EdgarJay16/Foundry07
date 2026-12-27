import assert from 'node:assert/strict'
import {mountPlan,bagCap} from '../public/loadout.mjs'
import {loot,guns,trace,move,eyePoint,leanLimit,rng,blocked,box,spawns} from '../public/world.mjs'
import {part,weaponTypes,slots,freshLoadout,attachments,primaries,magazine,mask,discard,fit,capacity,recoil,has,gunFor} from '../public/loadout.mjs'
import {supplies,transfer,fallen,characterHit,cone} from '../public/arsenal.mjs'
import {MotionBuffer} from '../public/network.mjs'
import {bowId} from '../public/archery.mjs'
const actor=()=>({...freshLoadout(),x:0,y:0,z:0,hp:100,weapon:2,armor:0,vy:0})
const grant=(p,t)=>{let o={t},add=supplies(p,o);assert(add);transfer(p,o,add)}
{
 const p=actor();grant(p,18)
 p.bag=Array(bagCap).fill(22)
 const before=JSON.stringify(p)
 const empty=mountPlan(p,6,21)
 assert.equal(empty.result,'ok')
 assert.equal(empty.draft.mods[6],64)
 assert.deepEqual(empty.draft.bag,p.bag)
 assert.equal(mountPlan(empty.draft,6,9).result,'full')
 assert.equal(mountPlan(empty.draft,6,21).result,'missing')
 empty.draft.bag.pop()
 const swapped=mountPlan(empty.draft,6,9)
 assert.equal(swapped.result,'ok')
 assert.equal(swapped.draft.mods[6],2)
 assert.equal(swapped.draft.bag.at(-1),21)
 assert.equal(JSON.stringify(p),before)
 assert.equal(mountPlan(p,7,21).result,'weapon')
}
// The six fixed cargo aisles remain authored independently of insertion sites.
assert.equal(spawns.length,12)
for(const s of [-100,-60,-20,20,60,100].map(x=>({x}))){
 for(let t of [6,7,8,9,10,11,12,13,14])assert(loot.some(l=>l.t===t&&Math.abs(l.x-s.x)<7&&l.z>70),'missing '+t+' near '+s.x)
}
const count=(p,t)=>p.bag.filter(k=>k===t).length+primaries.filter(i=>mask(p,i)&part(t).bit).length
let operations=0
const random=rng(3060)
for(let i of primaries){
 const p=actor();grant(p,weaponTypes[i])
 assert.equal(mask(p,i),0)
 for(let a of attachments)grant(p,a.id)
 for(let n=0;n<3000;n++){
  const t=attachments[Math.floor(attachments.length*random())].id,was=JSON.stringify(p),ammo=p.ammo[i]+p.mags[i]
  const result=fit(p,i,t,random()<.39)
  if(result!=='ok')assert.equal(JSON.stringify(p),was)
  for(let a of attachments)assert.equal(count(p,a.id),1)
  for(const slot of slots){const m=slot&mask(p,i);assert((m&(m-1))===0)}
  assert(p.mags[i]<=capacity(p,i));assert.equal(p.ammo[i]+p.mags[i],ammo)
  if(random()<.045){let d=capacity(p,i)-p.mags[i];p.ammo[i]-=d;p.mags[i]+=d}
  operations++
 }
 const pack=fallen(p),q=actor(),before=pack.contents.rounds.slice()
 transfer(q,pack,supplies(q,pack))
 // A dropped bow's remaining arrows stay in its quiver. Firearms instead
 // transfer their loose rounds to reserve and leave any surplus in the pack.
 assert(has(q,i));assert.equal(q.mags[i]+q.ammo[i]+pack.contents.rounds[i],before[i])
 if(i===bowId){
  assert.equal(q.ammo[i],0)
  assert.equal(q.mags[i],before[i])
  assert.equal(pack.contents.rounds[i],0)
 }else assert.equal(q.mags[i],0)
 // Whole-pack transfer fits the incoming gun too. Each compatible slot
 // must receive exactly one item and any alternatives stay in the bag.
 for(const slot of slots){
  const bits=slot&mask(q,i)
  assert.equal(!!bits,attachments.some(a=>a.allow.includes(i)&&a.bit&slot))
  assert(!(bits&(bits-1)))
 }
 for(const a of attachments)if(mask(q,i)&a.bit)assert(a.allow.includes(i))
 for(let a of attachments)assert.equal(count(q,a.id),1)
 const bag=discard(q,'weapon',i);assert(bag&&!has(q,i))
 assert(!discard(q,'weapon',i));assert(!discard(q,'part',555))
}
const p=actor()
grant(p,6);grant(p,7);assert(!supplies(p,{t:1}))
grant(p,11);fit(p,4,11,false)
p.mags[4]=40;p.ammo[4]=140
assert.equal(fit(p,4,11,true),'reserve');assert.equal(p.mags[4],40)
p.ammo[4]=81;assert.equal(fit(p,4,11,true),'ok')
assert.equal(p.ammo[4],93);assert.equal(p.mags[4],28)
assert.equal(magazine(5,8),9);assert(recoil(4,4)<recoil(4,0))
assert(cone(0,1,0,0,0,2)<cone(0,1,0,0,0,0))
const death=fallen(p);let buyer=actor()
for(let i=0;i<2;i++)transfer(buyer,death,supplies(buyer,death))
assert(has(buyer,4)&&has(buyer,5))
console.log('PASS',operations,'inventory operations, six fixed cargo aisles, loaded mag overflow, pack contents')
const ray=(x,y,z,dx,dy,dz,n)=>{const surface={},d=trace(x,y,z,dx,dy,dz,n,surface);return [d,surface.tag]}
assert.equal(ray(-51,2.79,56,0,0,-1,4)[0],4)
assert.equal(ray(-50,2.79,56,0,0,-1,4)[1],'coil')
assert.equal(ray(-50,4,56,0,0,-1,4)[0],4)
assert.equal(ray(-22,18.83,-39,1,0,0,3)[0],3)
assert.equal(ray(-22,19.08,-39,1,0,0,3)[1],'bar')
assert.equal(ray(-61,1,48,0,0,1,2.1)[1],'foot')
assert(blocked(-61.99,49.04,0))
const q={...actor(),yaw:0,x:-99,z:93}
for(let j=0;j<6;j++)move(q,{x:0,z:0,peek:1,yaw:0},1/30)
assert.equal(q.peek,1);assert(Math.abs(eyePoint(q).x+98.678)<.0001)
assert(characterHit([-98.678,1.56,95],[0,0,-1],q,6)?.head)
assert(!characterHit([-99,1.56,95],[0,0,-1],q,6)?.head)
box(-98.52,1.2,93,.17,2.4,2,'crete','test')
assert(leanLimit(q,0,1)<.76)
assert.equal(leanLimit(q,0,-1),-1)
console.log('PASS coil bore, ring, rail gap, crane base, neck displacement and wall-safe lean')
let timeline=new MotionBuffer(),sample,last=-1,steps=0
for(let f=0;f<600;f++){
 const now=f*1000/120
 if(f%6===0){
  let time=f/120
  sample={phase:'play',time,players:[{id:0,x:time,y:0,z:0,yaw:time,hp:100,load:0}]}
  timeline.push(sample,now+Math.sin(f)*7)
 }
 let x=timeline.frame(now,sample)[0].x
 assert(x>=last&&x<=sample.time);assert(sample.time-x<.14)
 if(x>last)steps++
 last=x
}
assert(steps>570)
console.log('PASS monotonic interpolation',steps,'updates across 600 frames')
