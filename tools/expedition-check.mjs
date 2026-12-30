// Deterministic full-length authority matches. No time compression, teleport,
// free healing, socket or lower-frequency bot decisions. Compare goals, combat
// and inactivity at the same seed. Draft medium weapons to avoid bow bias.
import assert from 'node:assert/strict'
import {start,tick} from './authority.mjs'
import {arenaName,expedition,coop,matchSeconds,roomSize} from '../public/arena.mjs'
import {startRun,choices,choose,allies,runGoal} from '../public/expedition.mjs'
import {rounds as R} from '../public/round-rules.mjs'
import {rng,visible,eyePoint,distance} from '../public/world.mjs'
import {path} from '../navigation.mjs'
import {district} from '../public/district.mjs'
import {lootFor} from '../public/distribution.mjs'
assert(expedition,'set F07_MAP=tide or relay')
assert.equal(lootFor(123).length,0)
const n=Number(process.argv[2])||1
const count=Number(process.argv[3])||1
assert(count>=1&&count<=roomSize)
const styles=process.argv[4]?.split(',')||['objective','hunt','idle']
for(let seed=1;seed<=n;seed++)for(const style of styles){
 Math.random=rng(3026+seed)
 const clients=Array.from({length:count},(_,id)=>({p:{id,ws:{readyState:0},bot:false,last:Date.now()},route:[],next:0,drift:0,react:0}))
 const p=clients[0].p,r={players:clients.map(c=>c.p)}
 start(r);r.seed=3026+seed;startRun(r)
 const cards=choices(r.seed,0,0,'')
 assert.equal(new Set(cards).size,3)
 choose(r,p,1,0);choose(r,p,0,3);assert(!p.cards)
 assert.equal(allies(p,r.players[1]),coop)
 assert(!allies(p,r.players[6]))
 const noise=rng(seed)
 let stage=-1,ticks=0,down=0,fights=0,steals=0,prior=0,owner=-1,change=0
 const duration=[],points=[],legs=[],times=[],clear=[],costs=[]
 const stops=new Map(),slowest={seconds:0}
 const chooseGoal=(s,q)=>style==='hunt'?(q||r.players.filter(x=>x!==s&&x.hp&&!allies(s,x)).sort((a,b)=>distance(a,s)-distance(b,s))[0]||s):runGoal(r,s)
 for(;r.phase==='play'&&ticks<40000;ticks++){
  const t=r.time,e=r.ex
  if(stage!==e.i){
   stage=e.i;points.push(e.order[stage]);legs.push(0);times.push(null);prior=0;owner=-1
   for(const c of clients){
    choose(r,c.p,stage,1);choose(r,c.p,stage,0)
    assert.equal(c.p.cards.length,stage+1)
    c.next=0
   }
  }
  if(e.phase===1){
   fights++
   if(!p.hp)down++
   if(e.legs!==prior){
    prior=e.legs;legs[stage]=e.legs;times[stage]??=Math.round(t-e.combatStart)
   }
   if(e.owner!==owner){
    if(e.owner<0&&e.cargo)steals++
    owner=e.owner
   }
  }
  for(const c of clients){
   const s=c.p
   s.last=Date.now()
   if(e.phase!==1||!s.hp||style==='idle'){
    c.route=[];c.next=0
    continue
   }
   const q=r.players.filter(q=>q!==s&&!allies(s,q)&&q.hp&&q.grace<t&&visible(s,q)).sort((a,b)=>distance(a,s)-distance(b,s))[0]
   if(t>=c.next){
    c.route=path(s,chooseGoal(s,q));c.next=t+(style==='casual'?2.9:.84)
   }
   while(c.route.length&&distance(s,c.route[0])<.55)c.route.shift()
   const a=c.route[0],A=eyePoint(s),B=q?eyePoint(q):a||A
   const x=B.x-A.x,z=B.z-A.z
   if(c.tracked!==q){c.tracked=q;c.react=t+(style==='casual'?.55:.28)+noise()*.18}
   if(!(ticks%6))c.drift=(noise()-.5)*(style==='casual'?.093:.046)
   const fire=!!q&&c.react<t&&t%1.25<.76
   const d=a?Math.max(.5,Math.hypot(a.x-s.x,a.z-s.z)):1
   const yaw=Math.atan2(x,-z)+c.drift,gap=Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw))
   const step=style==='casual'?.13:.19
   s.input={x:a?(a.x-s.x)/d:0,z:a?(a.z-s.z)/d:0,yaw:s.yaw+Math.max(-step,Math.min(step,gap)),pitch:q?Math.atan2(B.y-A.y-.31,Math.hypot(x,z))+c.drift*.55:0,fire,run:!fire,ads:fire}
  }
  const start=performance.now()
  tick(r)
  costs.push(performance.now()-start)
  // Outside encounters and item use, catch a bot spending multiple seconds
  // running into an obstacle. Stopping to interact is intentional.
  if(!(ticks%15))for(const q of r.players){
   if(!q.bot)continue
   const u=q.input,old=stops.get(q.id)
   if(!q.hp||!q.route.length||q.focus||q.heal||q.load||e.phase!==1||e.tapper===q.id||Math.hypot(u.x,u.z)<.25){
    stops.delete(q.id);continue
   }
   if(!old||distance(old,q)>.8)stops.set(q.id,{x:q.x,y:q.y,z:q.z,t})
   else if(t-old.t>slowest.seconds){
    Object.assign(slowest,{seconds:+(t-old.t).toFixed(1),bot:q.id,
     position:[q.x,q.y,q.z].map(Math.round),site:e.site})
   }
  }
  if(e.phase!==change){
   change=e.phase
   if(change===2){
    legs[stage]=e.legs
    if(e.done)times[stage]??=Math.round(r.time-e.combatStart)
    duration.push([e.mode,Math.round(r.time-e.combatStart),e.done])
    clear.push(p.points)
    if(process.argv.includes('--trace'))console.log('  Round',stage+1,'legs',e.legs,'step',e.step,'site',e.site,'owner',e.owner,'awake',e.awake,'tally',r.players.map(q=>q.tally).join('/'),'first',times[stage])
   }
  }
 }
 assert.equal(r.phase,'end');assert(matchSeconds<=600&&r.time<=matchSeconds)
 assert(ticks<=matchSeconds*30&&Math.abs(ticks/30-r.time)<.01);assert(fights>0&&fights<=R.count*(R.seconds-R.draft-R.report)*30)
 assert.equal(new Set(points).size,R.count)
 assert(points.every((v,i)=>i===0||v!==points[i-1]))
 assert(r.players.every(q=>q.cards.length===R.count&&Number.isFinite(q.x+q.y+q.z)))
 const clears=legs.filter(n=>n>=(coop?R.circuits:1)).length
 if(coop){
  assert.equal(r.ex.secured,clears)
  assert.equal(r.ex.boost,legs.slice(0,-1).filter(n=>n>=R.circuits).length)
  assert(Number.isInteger(p.late)&&p.late>=0&&p.late<=12&&p.late%2===0)
  assert(p.late<=legs.reduce((n,v,i)=>n+(v>=R.circuits?R.late[i]:0),0))
  if(style==='idle')assert.equal(p.late,0)
 }else{
  assert(r.players.every(q=>q.late===0))
 }
 assert.equal(p.place===1,coop?r.ex.bossDown:r.winner===0)
 if(style==='idle')assert.notEqual(p.place,1)
 assert.equal(r.drops.length,0);assert.equal(r.items.length,0)
 costs.sort((a,b)=>a-b)
 console.log(JSON.stringify({map:arenaName,seed,count,style,kills:p.kills,deaths:p.falls,down:Math.round(1000*down/fights)/10,
  time:r.time,duration,score:p.points,place:p.place,delivered:p.deliveries,total:legs.reduce((a,b)=>a+b,0),clears,
  first:times,bonus:r.ex.boost,steals,medals:clear,slowest,ms95:+costs[Math.floor(.95*costs.length)].toFixed(3)}))
}
