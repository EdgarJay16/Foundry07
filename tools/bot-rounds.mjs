// Play the actual room simulation without opening sockets or an account store.
import assert from 'node:assert/strict'
import {start,tick} from './authority.mjs'
let state
Math.random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
const total={seconds:0,armed:0,loot:0,packs:0,cover:0,recovered:0,plated:0,shots:0,hits:0,knockouts:0,jitter:0,travel:0}
const costs=[]
const games=Number(process.argv[2])||4
for(let i=0;i<games;i++){
 state=89655+i
 const r={players:[{id:0,bot:true,air:i%2===1}],scores:[0,0],duelRound:0,totals:[{},{}],elapsed:0,target:1,serial:0}
 start(r)
 const last=r.players.map(()=>({hp:100,armor:50,change:-10}))
 for(let frame=0;r.phase==='play'&&frame<30*510;frame++){
  const begin=performance.now()
  tick(r)
  costs.push(performance.now()-begin)
  for(const p of r.players){
   if(!p.hp)continue
   const a=last[p.id]
   assert(Number.isFinite(p.x+p.y+p.z+p.yaw))
   if(!a.gun&&p.weapon!==3){a.gun=true;total.armed++}
   if(p.hp>a.hp)total.recovered++
   if(p.armor>a.armor)total.plated++
   if(a.pack&&p.nGrab>a.grabs)total.packs++
   if(p.evade>r.time&&p.evade>0&&p.evade!==a.evade)total.cover++
   const running=p.speed>(a.run?.57:.71)
   if(a.run!==running){
    if(r.time-a.change<.25)total.jitter++
    a.change=r.time;a.run=running
   }
   a.hp=p.hp;a.armor=p.armor;a.pack=!!p.search;a.grabs=p.nGrab;a.evade=p.evade
  }
 }
 assert.equal(r.phase,'end')
 assert(Number.isInteger(r.winner))
 for(const p of r.players){
  total.loot+=p.nGrab;total.shots+=p.shot;total.hits+=p.hits
  total.knockouts+=p.kills;total.travel+=Math.round(p.travel)
 }
 total.seconds+=Math.floor(r.time)
}
costs.sort((a,b)=>a-b)
console.log(process.env.F07_MAP||'foundry',games,total,'step p95 ms',costs[Math.floor(.95*costs.length)].toFixed(3))
assert(total.armed>0&&total.loot&&total.shots)
if(!process.env.F07_MAP&&games>=4){
 assert(total.armed>=games*10&&total.packs&&total.cover&&total.recovered&&total.plated)
 assert(total.jitter<total.travel*.09,'repeated rapid changes of running pace')
}
