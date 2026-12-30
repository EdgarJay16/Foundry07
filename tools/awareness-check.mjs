import assert from 'node:assert/strict'
import {footfall} from '../public/network.mjs'
import {floorGuide,outsideZone} from '../public/arena.mjs'
const p={x:-3,y:0,z:1},z={x:0,z:0,r:12,y:8,height:2.4,next:{y:8}}
assert(outsideZone(p,z))
assert.equal(floorGuide(p,{x:0,z:0,r:3}),null)
assert.equal(floorGuide(p,{next:{x:0,z:0,r:3}}),null)
for(const y of [0,4,8,12]){
 for(const x of [-12,12]){
  const a=floorGuide({...p,x,y},z)
  if(y===8)assert.equal(a,null)
  else{
   assert.equal(a.dir,Math.sign(8-y));assert(a.blocked)
   assert.equal(Math.sign(a.entry),Math.sign(x))
   assert.equal(a.goal,3)
   assert.equal(floorGuide({...p,x,y},{...z,height:14}).blocked,false)
   assert(floorGuide({x:20,y,z:-6},z).onStairs)
  }
 }
}
const track={},test=(travel,vy,t)=>footfall(track,{travel,speed:.9,vy},t)
assert.equal(test(0,0,0),null)
assert.equal(test(1,5,100),null)
assert.equal(test(2,.3,200),null)
assert.equal(test(2.5,-.2,220),null)
assert.equal(test(3,-3,300),null)
assert.deepEqual(test(4,0,450),{phase:1,landing:true})
assert.equal(test(4,0,475),null)
assert.equal(test(38,0,3000),null)
for(const rate of [6,7,30,60,144]){
 const state={}
 let steps=0
 for(let i=0;i<=rate*10;i++)
  if(footfall(state,{travel:6.71*i/rate,speed:6.71/7.6,vy:0},i*1000/rate))steps++
 assert.equal(steps,36)
}
console.log('PASS vertical ring, both stairwells, jump apex, landing, stale samples, 6–144 fps cadence')

import {PickupFocus} from '../public/scavenge.mjs'
const offer=(i,gun=-1,d=1.6,pack)=>({i,d,add:{gun},l:{t:pack?5:gun<0?16:1,pack}})
const f=new PickupFocus()
const fresh=()=>[offer(12),offer(23,1),offer(4,4,1.5,77)]
const shown=f.arrange(fresh(),true,-.1,10)
assert.deepEqual(shown.map(k=>k.i),[23,12,4])
f.show(shown)
for(const id of [12,4,23]){
 assert.equal(f.cycle(fresh(),20).i,id)
 const rows=f.arrange(fresh().reverse(),true,0,21)
 assert.equal(rows[0].i,id)
 f.show(rows)
}
f.clear()
assert.equal(f.arrange(fresh(),true,-1.15,30)[0].i,12)
f.show(fresh())
assert.equal(f.cycle(fresh(),31).i,23)
assert.equal(f.cycle([offer(12),offer(23,1),offer(4,4,1.5,78)],32),undefined)
assert.equal(f.arrange(fresh(),false,0,3300)[0].i,12)
console.log('PASS unarmed loot, aimed supplies, exact G-key selection, expiry, reused pack')
