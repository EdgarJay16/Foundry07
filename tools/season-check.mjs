import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {start,tick,lobby,damage} from './authority.mjs'
import {school,train,arenaName,evacuation,floorOrder,levelOf,floorGuide,outsideZone} from '../public/arena.mjs'
import {rng,blocks,floor,blocked,climbPlan,move} from '../public/world.mjs'
import {advance,predicted} from '../public/deploy.mjs'
import {duelStarts,lootFor} from '../public/distribution.mjs'
import {supplies,transfer} from '../public/arsenal.mjs'
import {bowId} from '../public/archery.mjs'
import {freshLoadout,gunFor,magazine,part,slots,attachments,bagCap} from '../public/loadout.mjs'
import {LastMoment} from '../public/finale.mjs'
Math.random=rng(89127)
const authority=n=>({players:Array.from({length:n},(_,id)=>({id,ws:{readyState:0}}))})
if(!school&&!train){
 for(const map of ['school','train'])execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{stdio:'inherit',env:{...process.env,F07_MAP:map}})
 const p={...freshLoadout(),armor:0,hp:100,weapon:4,rack:[0,4],bag:Array(bagCap).fill(9)}
 p.owned[0]=p.owned[4]=true
 const t=attachments.find(a=>a.allow.includes(0)&&a.allow.includes(4)).id
 for(const i of [4,0]){
  const a=supplies(p,{t})
  assert.deepEqual(a.mounted,[{i,t}])
  transfer(p,{t},a)
  assert.equal(p.mods[i],part(t).bit)
 }
 assert(!supplies(p,{t}));assert.equal(p.bag.length,bagCap)
 console.log('PASS filled pack, active weapon first, alternate empty slot, never overwrite')
}
if(school){
 const finals=new Set()
 for(let i=0;i<2048;i++){
  const order=floorOrder();assert.equal(new Set(order).size,4)
  finals.add(order[3])
  for(let j=0;j<3;j++){
   const open=evacuation(order,80*j+35.999),closed=evacuation(order,80*j+36)
   assert.equal(open.warning,order[j])
   for(let k=0;k<4;k++){
    const pos={x:-16,z:8,y:4*order[k]}
    assert.equal(outsideZone(pos,open),k<j)
    assert.equal(outsideZone(pos,closed),k<=j)
    if(k===j)assert(!outsideZone({y:4*(floorGuide(pos,open).goal-1)},closed))
   }
   assert.equal(Math.max(...order.slice(j))-Math.min(...order.slice(j)),3-j)
  }
 }
 assert.equal(finals.size,4)
 const r=authority(4);lobby(r);start(r);r.time=35.97
 tick(r)
 for(const q of r.players)assert.equal(q.hp,levelOf(q.y)===r.order[0]?92:100)
 console.log('PASS 2048 evacuation orders, all finals, exits and server damage on expiry')
}
if(train){
 const spawns=new Set()
 for(let s=1;s<=1024;s++){
  const list=lootFor(s),starts=duelStarts(s)
  assert.notEqual(starts[0].side,starts[1].side)
  const rows=starts.map(({side,roof,lane})=>{
   spawns.add([side,roof,lane].join(':'))
   const i=(side*2+Number(roof))*6
   const rack=list.slice(i,i+6)
   assert(rack.every(l=>!l.inactive));assert.equal(rack.filter(l=>l.t===2).length,2)
   for(const l of rack.slice(0,4)){
    const g=gunFor(l.t),p={...freshLoadout(),armor:0}
    transfer(p,l,supplies(p,l))
    assert.equal(p.mods[g],l.kit);assert.equal(p.mags[g],magazine(g,l.kit))
    if(g===bowId){
     assert.equal(p.mags[g],40)
     assert.equal(p.ammo[g],0)
     assert.equal(supplies(p,{t:2}),null)
    }else assert(p.ammo[g]>0)
    for(const slot of slots)assert.equal(!!(l.kit&slot),attachments.some(a=>a.bit&slot&&a.allow.includes(g)))
   }
   return rack.slice(0,4).map(l=>l.t+'-'+l.kit).sort()
  })
  assert.deepEqual(...rows)
  assert.equal(new Set(rows[0].map(x=>x.split('-')[0])).size,4)
  assert.equal(list.slice(0,24).filter(l=>!l.inactive).length,12)
 }
 assert.equal(spawns.size,12)
 for(const target of [1,10,30]){
  const r={...authority(2),target}
  lobby(r);start(r)
  const seeds=new Set()
  for(let n=1;n<=target;n++){
   assert.equal(r.duelRound,n);assert(!seeds.has(r.seed));seeds.add(r.seed)
   assert(r.players.every(q=>q.hp===100&&q.weapon===3&&q.armor===50&&!q.bag.length))
   assert.equal(r.drops.length,0)
   r.time=.5
   if(n===1)r.players[1].x=3.44
   else damage(r,r.players[1],150,r.players[0],true)
   tick(r);assert.deepEqual(r.scores,[n,0])
   if(n===target)break
   assert.equal(r.zone.duel.pause,5)
   for(let j=0;j<153;j++)tick(r)
  }
  assert.equal(r.phase,'end');assert.equal(r.winner,0);assert.equal(r.totals[0].kills,target-1)
  lobby(r);assert.deepEqual(r.scores,[0,0]);assert.equal(r.target,target)
 }
 console.log('PASS 1024 train seeds, 12 spawn positions, both racks, full kits, fall, 1/10/30 and rematch')
}
let tested=0
for(const b of blocks){
 if(!Number.isFinite(b.hi)||b.radius)continue
 for(const side of [-1,1]){
  const x=b.x,z=side>0?b.n-.41:b.s+.41
  const y=floor(x,z,b.hi-.41)
  if(blocked(x,z,y))continue
  const u={x:0,z:side,jump:true,yaw:side>0?Math.PI:0}
  const a=predicted({x,y,z,vy:0}),plan=climbPlan(a,u)
  if(!plan)continue
  const client=predicted(a)
  assert(!climbPlan(a,{...u,crouch:true}))
  for(let j=0;j<20;j++){
   move(a,u,1/30);advance(client,u,1/30)
   assert.deepEqual(a,client)
   assert(!blocked(a.x,a.z,a.y))
   u.jump=false
   if(!a.climb)break
  }
  assert(!a.climb);assert.equal(a.y,plan.Y);tested++
 }
}
assert(tested>0,'no reachable low cover on '+arenaName)
const clip=new LastMoment()
for(let i=0;i<=13;i++)clip.record({id:0,round:1,phase:'play',players:[{x:0,y:0,z:i*.01,yaw:3.14,pitch:0,hp:i<13?100:0}]},i*50,false)
assert(clip.active&&clip.sample(700).players[0].hp>0)
assert.equal(clip.sample(2700).players[0].hp,0)
assert(clip.sample(4200).finished)
clip.record({phase:'lobby',players:[],id:0},4300,false);assert(!clip.active)
console.log('PASS',arenaName,tested,'low cover approaches, replay prediction, camera and reset')
