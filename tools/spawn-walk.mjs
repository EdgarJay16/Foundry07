// Follow the initial bearing on foot using the actual collision system.
import {rng,move} from '../public/world.mjs'
import {isPlate} from '../public/support.mjs'
import {flightPlan} from '../public/deploy.mjs'
import {lootFor} from '../public/distribution.mjs'
import {gunFor} from '../public/loadout.mjs'
import {inReach} from '../public/arsenal.mjs'
import assert from 'node:assert/strict'
const seats=Array.from({length:12},()=>({air:false}))
const runs=Number(process.argv[2]||256)
let misses=0,plateBeforeGun=0,min=Infinity
for(let i=0;i<runs;i++){
 const seed=741351+i,layout=lootFor(seed),spawns=flightPlan(rng(seed),seats,layout)
 assert.equal(spawns.length,seats.length)
 for(const s of spawns){
  const p={...s,crouch:0,peek:0},u={yaw:p.yaw,x:Math.sin(s.yaw),z:-Math.cos(s.yaw)}
  const near=layout.filter(l=>!l.inactive&&!l.y&&Math.hypot(l.x-s.x,l.z-s.z)<18)
  const guns=near.filter(l=>gunFor(l.t)>=0),plates=near.filter(l=>isPlate(l.t))
  let window=0,continuous=0,plate=false
  for(let j=1;j<=90;j++){
   move(p,u,1/30)
   const gun=guns.some(l=>inReach(p,l,2.43))
   continuous=gun?continuous+1:0
   window=Math.max(window,continuous)
   if(!window&&plates.some(l=>inReach(p,l)))plate=true
  }
  if(plate)plateBeforeGun++
  if(window<8&&misses++<3)console.log('short window',seed,s.x,s.z,window,p.x,p.z)
  min=Math.min(min,window)
 }
}
console.log({routes:runs*seats.length,misses,min,plateBeforeGun})
assert.equal(misses,0)
