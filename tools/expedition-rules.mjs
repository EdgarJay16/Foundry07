// Atomic round tests run on the same game state as the room. Deliberately
// isolate task transitions from bot movement; expedition-check covers movement.
import assert from 'node:assert/strict'
import {start,fire,damage,tick} from './authority.mjs'
import {coop,arenaName,expedition,matchSeconds} from '../public/arena.mjs'
import {district} from '../public/district.mjs'
import {rounds as R} from '../public/round-rules.mjs'
import {startRun,runTick,runGoal,choose,offers,expeditionZone,runLocked,runDeath,runDamage,passParcel,draftMessage} from '../public/expedition.mjs'
import {draftAction,draftModel} from '../public/draft-controls.mjs'
import {drawExpedition} from '../public/mission-display.mjs'
import {rng,floor} from '../public/world.mjs'
import {prepareBuild} from '../public/augment-procs.mjs'
import {choices,tier} from '../public/augments.mjs'
import {lootFor} from '../public/distribution.mjs'
assert(expedition,'set F07_MAP=tide or relay')
const dt=1/30
const random=rng(5442)
Math.random=random
const room=(id=1,count=2)=>{
 const r={players:Array.from({length:count},(_,id)=>({id,ws:{readyState:0},bot:false,last:Date.now()}))}
 start(r);r.seed=id;startRun(r);r.time=0
 return r
}
function advance(r,n=1){
 for(let j=0;j<n;j++){r.time+=dt;runTick(r,dt)}
}
const live=r=>{r.time=R.draft;runTick(r,dt);assert(!runLocked(r))}
const locate=(p,s)=>Object.assign(p,{x:s.x,y:s.y,z:s.z})
const zone=r=>expeditionZone(r)
const focus=(r,p)=>locate(p,zone(r).next)
const go=(r,p,ticks)=>{focus(r,p);advance(r,ticks)}
const parked=(r,count=2)=>{
 for(const q of r.players.slice(count)){
  q.hp=0;q.down=Infinity
 }
}
const sites=district(coop).points
assert.equal(lootFor(123).length,0)
assert.equal(sites.length,7)
for(let i=1;i<=48;i++){
 const r=room(i),e=r.ex
 assert.equal(new Set(e.order).size,sites.length)
 assert.equal(new Set(e.events.slice(0,4)).size,4)
 assert.equal(new Set(e.events.slice(4)).size,4)
 for(const plan of e.plans)for(const [index,trip] of plan.entries()){
  assert.equal(trip.length,coop?2:3)
  assert.equal(new Set(trip).size,trip.length)
  assert.notEqual(sites[trip[0]][4],sites[trip[1]][4])
  if(index)assert(!plan[index-1].includes(trip[0]))
  for(const id of trip){
   const [x,z,,,y]=sites[id]
   assert(Math.abs(floor(x,z,y)-y)<.02)
  }
 }
 const p=r.players[0]
 let deck=''
 for(let j=0;j<R.count;j++){
  const hand=choices(r.seed,p.id,j,deck)
  assert.equal(hand.length,3)
  assert.equal(new Set(hand).size,3)
  assert(hand.every(n=>n%6>>1===tier(j)&&!deck.includes(n.toString(36))))
  const [next]=choices(r.seed,0,j,deck,55,hand)
  assert(!hand.includes(next));assert.notEqual(next,undefined)
  deck+=hand[0].toString(36)
 }
}
// HUD rendering is text-only here. Layout and pointer capture are tested
// by tools/district-check.mjs in a separate headless browser.
globalThis.document={querySelector:()=>null}
function render(r,id=0,en=false){
 const m={phase:'play',id,seed:r.seed,zone:zone(r),players:r.players,round:r.round}
 const result={}
 drawExpedition((a,b)=>en?b:a,(id,s)=>result[id]=s,String,m,r.players[id])
 for(const html of Object.values(result))assert(!/undefined|NaN/.test(html),html)
 return result
}
{
 const r=room(),p=r.players[0]
 const m={phase:'play',id:0,seed:r.seed,round:r.round,zone:zone(r)}
 const sent=[],send=data=>sent.push(data)
 assert.equal((render(r).expDraft.match(/class="perk"/g)||[]).length,3)
 assert(runLocked(r))
 draftAction(m,'gun',0,send,0)
 draftAction(m,'reroll',null,send,1)
 draftAction(m,'pick',1,send,2)
 assert.deepEqual(sent,[{type:'draft',stage:0,intent:0},{type:'draft',stage:0,reroll:0}])
 assert(draftMessage(r,p,{...sent[0],round:r.round}))
 assert(draftModel(m,3).waiting)
 const before=p.hand.slice()
 assert.equal(choose(r,p,0,undefined,undefined,0),true)
 assert(!before.includes(p.hand[0]))
 assert(!choose(r,p,0,undefined,undefined,2))
 assert(!choose(r,p,0,0,3))
 assert(!choose(r,p,1,0))
 m.zone=zone(r)
 draftAction(m,'pick',1,send,4)
 assert.deepEqual(sent[2],{type:'draft',stage:0,pick:1,gunSlot:0,seenReroll:0})
 assert(choose(r,p,0,1,0))
 assert.equal(p.weapon,offers(r.seed,0)[0]);assert.equal(p.cards,p.hand[1].toString(36))
 assert.equal(p.med,1);assert.equal(p.plates,2)
 assert(render(r).expKit.includes('installed'))
 assert(!choose(r,p,0,0,2))
 const x=p.x,z=p.z
 p.input={fire:true,x:1,z:-1,yaw:0,pitch:0}
 for(let i=0;i<60;i++)tick(r)
 assert.equal(p.x,x);assert.equal(p.z,z);assert.equal(p.shot,0)
 live(r);assert(!choose(r,p,0,2));assert(!p.input.fire)
 const other=r.players[1]
 assert.equal(other.weapon,r.ex.guns[1]);assert.equal(other.cards.length,1)
 r.arrows=[{}]
 r.time=R.seconds-R.report;runTick(r,dt)
 assert(runLocked(r));assert.equal(r.arrows.length,0)
 const at=p.hp
 damage(r,p,400,r.players.at(-1));assert.equal(p.hp,at);fire(r,p);assert.equal(p.shot,0)
 assert(render(r,0,true).expDraft.includes('Next'))
 p.drawTicks=15;p.drawSeq=400;p.load=1;p.heal=3
 r.time=R.seconds;runTick(r,dt)
 assert.equal(r.ex.i,1);assert.equal(p.hp,100);assert.equal(p.drawTicks+p.drawSeq+p.load+p.heal,0)
 assert(runLocked(r));assert.equal(p.reroll,-1);assert.equal(p.cards.length,1)
 assert.equal(p.intent,-1)
 assert(!choose(r,p,0,0));assert(choose(r,p,1,2));assert.equal(p.cards.length,2)
}
{
 const r=room(),p=r.players[0],round=r.round
 const msg={type:'draft',round,stage:0,intent:2}
 assert(!draftMessage(r,p,{...msg,intent:8}))
 assert(!draftMessage(r,p,{...msg,round:0}))
 assert(!draftMessage(r,p,{...msg,stage:1}))
 assert(draftMessage(r,p,msg))
 assert.equal(zone(r).ex.intents[0],2)
 live(r)
 assert.equal(p.weapon,r.ex.guns[2]);assert.equal(p.cards.length,1)
 assert(!draftMessage(r,p,{...msg,intent:1}))
}
{
 // The altitude test must reject the space immediately below a gallery.
 const elevated=sites.findIndex(s=>s[4]>0)
 const r=room(),p=r.players[0]
 live(r);parked(r,1)
 r.ex.site=elevated
 focus(r,p);p.y=0
 advance(r,55)
 assert.equal(r.ex.step,0);assert.equal(r.ex.progress,0);assert.equal(p.tally,0)
 focus(r,p);advance(r,4)
 assert(r.ex.progress>0);p.x+=6;advance(r)
 assert.equal(r.ex.progress,0)
}
{
 // Empty quivers, pulse refills and sidearm fallback persist on redeploy.
 let seed=1
 while(offers(seed,0)[2]!==12)seed++
 const r=room(seed),p=r.players[0]
 assert(choose(r,p,0,2));assert.equal(p.mags[12],40)
 live(r);p.mags[12]=7
 r.ex.event=1;r.time=R.draft+20;runTick(r,dt)
 assert.equal(p.mags[12],7);assert.equal(p.ammo[12],0)
 damage(r,p,400)
 assert(!p.hp)
 r.time=p.down+.5;runTick(r,dt)
 assert.equal(p.mags[12],7);assert.equal(p.ammo[12],0)
 p.mags[12]=0;damage(r,p,400)
 r.time=p.down+.5;runTick(r,dt)
 assert.equal(p.weapon,2);assert.equal(p.mags[12],0)
 p.cards='cdh';prepareBuild(p)
 const q=r.players[4],origin=[q.x-28,q.y+4.5,q.z]
 p.mags[p.weapon]=4;p.shot=45
 const before=p.mags[2]
 const result=runDamage(r,q,p,100,{from:origin,serial:23,i:12})
 assert(result>100);assert.equal(p.aug.shot,23)
 assert.equal(p.mags[2],before)
}
if(coop){
 const r=room(),p=r.players[0],ally=r.players[1]
 live(r);parked(r)
 const core=()=>{
  go(r,p,40)
  assert.equal(r.ex.step,1)
  const elite=r.players[r.ex.elite]
  assert(!!elite&&elite.hp>0)
  assert.equal(ally.hp,100);damage(r,ally,250,p);assert.equal(ally.hp,100)
  assert(visibleOrder(r,p,elite))
  damage(r,elite,600,p)
  assert.equal(r.ex.elite,-1);assert(r.ex.cargo)
  go(r,p,14);assert.equal(r.ex.owner,p.id)
  go(r,p,22);assert.equal(r.ex.owner,-1)
 }
 function visibleOrder(r,p,q){
  const goal=runGoal(r,p)
  return goal.x===q.x&&goal.z===q.z
 }
 core();assert.equal(r.ex.secured,0);assert(r.ex.rest>r.time)
 advance(r,181);core()
 assert.equal(r.ex.secured,1);assert.equal(r.ex.boost,0)
 advance(r,181);core()
 assert.equal(r.ex.secured,1);assert.equal(r.ex.boost,1)
 locate(ally,p);damage(r,p,400)
 const due=p.down
 advance(r,2)
 assert(p.down<due)
 const earlier=p.down;advance(r,8);assert.equal(p.down,earlier)
}else{
 const r=room(),p=r.players[0],q=r.players[1]
 live(r);parked(r)
 go(r,p,13)
 assert.equal(r.ex.owner,0);assert.equal(r.ex.step,1)
 const pulse=zone(r).ex.ping
 p.x+=4;advance(r)
 assert.deepEqual(zone(r).ex.ping,pulse)
 r.time=r.ex.stamp+.1;runTick(r,dt)
 assert.notDeepEqual(zone(r).ex.ping,pulse)
 go(r,p,24)
 assert.equal(r.ex.step,2)
 damage(r,p,500,q);assert.equal(r.ex.owner,-1)
 assert(r.ex.cargo);go(r,q,12)
 assert.equal(r.ex.owner,1);assert.equal(r.ex.step,2)
 const tally=q.tally
 const ws=q.ws;q.ws=null;advance(r)
 assert.equal(r.ex.owner,-1)
 q.ws=ws;go(r,q,14);assert.equal(q.tally,tally)
 go(r,q,23)
 assert.equal(q.deliveries,1);assert.equal(r.ex.step,0)
 assert.equal(r.ex.owner,-1);assert(!r.ex.cargo);assert.equal(r.ex.legs,1)
 const camper=r.players[2]
 for(let j=0;j<35;j++)runDeath(r,p,camper)
 assert.equal(camper.tally,R.points.killLimit);assert.equal(camper.jobs,0)
 r.time=R.seconds-R.report;runTick(r,dt)
 assert.equal(camper.points,0);assert.equal(q.points,6)
 assert(p.points<=R.sealLimit)
 const score=q.points;advance(r,20);assert.equal(q.points,score)
}
{
 const r=room(),e=r.ex,[p,q]=r.players
 live(r);parked(r)
 if(coop){
  go(r,p,40);damage(r,r.players[e.elite],600,p)
 }
 // The pickup proc heals on first possession only. Passing back or
 // recovering a spent cargo cannot trigger it again for the same seat.
 p.cards='t';prepareBuild(p);p.hp=22;go(r,p,14)
 assert.equal(e.owner,0);assert.equal(p.hp,44)
 const claim=zone(r).ex.pass
 assert.equal(typeof claim,'number')
 assert(!passParcel(r,q,e.i,claim))
 assert(!passParcel(r,p,e.i,claim-1))
 assert(!passParcel(r,p,e.i+1,claim))
 const tally=p.tally
 p.hp=25
 if(coop){
  locate(q,p)
  assert(passParcel(r,p,e.i,claim))
  assert.equal(e.owner,1)
  assert(passParcel(r,q,e.i,zone(r).ex.pass))
  assert.equal(e.owner,0)
 }else{
  const last=zone(r).ex.ping
  p.x+=3.2
  assert(passParcel(r,p,e.i,claim))
  assert.equal(e.owner,-1)
  assert.equal(zone(r).next.x,last[0])
  assert(zone(r).ex.lure>0)
  advance(r,58);assert.equal(e.owner,-1)
  advance(r,18);assert.equal(e.owner,0)
 }
 assert.equal(p.hp,25);assert.equal(p.tally,tally)
 assert(!passParcel(r,p,e.i,e.version))
 assert(!passParcel(r,p,e.i,claim))
 assert.equal(zone(r).ex.pass,undefined)
}
assert.equal(matchSeconds,1320)
console.log(arenaName,'PASS drafts, phases, vertical objectives, interruptions, recovery, no-loot equipment, HUD labels and score limits')
