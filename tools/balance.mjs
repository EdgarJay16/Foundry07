// Deterministic, fast-forwarded authority with real navigation, loot and gunplay.
import {school,levelOf,matchSeconds} from '../public/arena.mjs'
import {guns,blocked} from '../public/world.mjs'
import {capacity} from '../public/arena.mjs'
import {rng} from '../public/world.mjs'
import assert from 'node:assert/strict'
import {start,tick,lobby,snapshot} from './authority.mjs'
const results=[],kills={},stalls=[],first=[],seats=[],shots={},unarmed=[]
for(let run=0;run<Number(process.argv[2]||8);run++){
 Math.random=rng(732010+run)
 const r={players:[]}
 lobby(r);start(r)
 const info=r.players.map(p=>({floor:levelOf(p.y),area:new Set(),shots:0,pos:p.x,armed:0,x:p.x,z:p.z,y:p.y,at:0}))
 let firstHit
 for(let i=0;r.phase==='play'&&i<(matchSeconds+5)*30;i++){
  tick(r)
  if(i%6||r.time<0)continue
  for(const p of r.players){
   const s=info[p.id]
   assert(Number.isFinite(p.x+p.z+p.y+p.hp))
   if(!p.hp)continue
   if(p.damage>0)firstHit??=r.time
   if(!s.armed&&p.weapon!==3)s.armed=r.time
   s.area.add(levelOf(p.y))
   if(Math.hypot(p.x-s.x,p.z-s.z,p.y-s.y)>1.5||p.shot!==s.shots){
    if(p.shot>s.shots){
     const name=guns[p.weapon].name
     shots[name]=(shots[name]||0)+p.shot-s.shots
    }
    Object.assign(s,{at:r.time,x:p.x,y:p.y,z:p.z,shots:p.shot})
   }else if(r.time-s.at>16){
    stalls.push([run,p.id,Math.round(r.time),+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1),p.weapon,p.route.length,blocked(p.x,p.z,p.y)])
    s.at=r.time
   }
  }
 }
 assert.equal(r.phase,'end');assert.equal(r.players.filter(p=>p.hp>0).length,1)
 assert.equal(r.feed.length,capacity-1)
 for(const event of r.feed){
  const name=guns[event.weapon]?.name||'zone'
  kills[name]=(kills[name]||0)+1
 }
 for(const s of info)if(s.armed)first.push(s.armed);else unarmed.push(run)
 seats.push(...info.map(s=>s.area.size))
 results.push([run,Math.round(r.time),Math.round(firstHit||0),info[r.winner].floor+1])
}
first.sort((a,b)=>a-b)
console.log(JSON.stringify({school,results,armed:first.length,unarmed:unarmed.length,p50:first[Math.floor(first.length*.5)],p90:first[Math.floor(first.length*.9)],movingFloors:seats.filter(n=>n>1).length,stalls:stalls.length,examples:stalls.slice(0,5),kills,shots}))
