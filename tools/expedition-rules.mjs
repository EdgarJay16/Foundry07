// Atomic round tests run on the same game state as the room. Deliberately
// isolate task transitions from bot movement; expedition-check covers movement.
import assert from 'node:assert/strict'
import {start,fire,damage,tick,manageKit,snapshot} from './authority.mjs'
import {decoder} from '../public/wire.mjs'
import {coop,arenaName,expedition,matchSeconds} from '../public/arena.mjs'
import {district} from '../public/district.mjs'
import {rounds as R,waveExtra} from '../public/round-rules.mjs'
import {startRun,runTick,runGoal,choose,offers,expeditionZone,runLocked,runDeath,runDamage,passParcel,draftMessage} from '../public/expedition.mjs'
import {draftAction,draftModel} from '../public/draft-controls.mjs'
import {drawExpedition} from '../public/mission-display.mjs'
import {rng,floor} from '../public/world.mjs'
import {prepareBuild} from '../public/augment-procs.mjs'
import {choices,tier} from '../public/augments.mjs'
import {lootFor} from '../public/distribution.mjs'
assert(expedition,'set F07_MAP=tide or relay')
if(coop){
 for(let i=0;i<R.count-2;i++){
  for(const elapsed of [0,89.99,90,145])assert.equal(waveExtra(i,0,elapsed),R.wave.extra[i])
 }
 for(const i of [3,4]){
  const full=R.wave.extra[i]
  assert.equal(waveExtra(i,0,0),full-1)
  assert.equal(waveExtra(i,0,R.wave.surgeDelay-.01),full-1)
  assert.equal(waveExtra(i,1,0),full)
  assert.equal(waveExtra(i,0,R.wave.surgeDelay),full)
 }
}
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
 assert.equal(new Set(e.order).size,R.count)
 assert.deepEqual([e.modes[0],e.modes.at(-1)],[0,4])
 assert.deepEqual(e.modes.slice(1,-1).sort(),[1,2,3])
 assert.equal(new Set(e.events.slice(0,4)).size,4)
 assert.equal(new Set(e.events.slice(4)).size,R.count-4)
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
function render(r,id=0,en=false,report){
 const m={phase:'play',id,seed:r.seed,zone:zone(r),players:r.players,round:r.round,report}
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
 locate(ally,p);damage(r,p,400)
 const due=p.down
 advance(r,2)
 assert(p.down<due)
 const earlier=p.down;advance(r,8);assert.equal(p.down,earlier)
 advance(r,135);core();assert.equal(r.ex.phase,2)
 assert.equal(r.ex.secured,1);assert.equal(r.ex.boost,1)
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
 const camper=r.players[2]
 for(let j=0;j<35;j++)runDeath(r,p,camper)
 assert.equal(camper.tally,R.points.killLimit);assert.equal(camper.jobs,0)
 go(r,q,23)
 assert.equal(q.deliveries,1);assert.equal(r.ex.step,0)
 assert.equal(r.ex.owner,-1);assert(!r.ex.cargo);assert.equal(r.ex.legs,1)
 assert.equal(r.ex.phase,2)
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
 assert.equal(e.owner,0);assert.equal(p.hp,48)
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
{
 // A swap requires recent contact, visible threat and compatible weapon.
 // Shooting, loading, or fully drawing a bow must never get interrupted.
 const r=room(),p=r.players[0],q=r.players[4]
 live(r)
 const main=p.weapon,side=R.kits[main][1]
 p.cards='uv';prepareBuild(p)
 Object.assign(p.aug,{target:q.id,hit:r.time,chain:2})
 locate(q,p);q.x+=10
 for(const k of ['load','heal','cd']){
  p[k]=1;manageKit(r,p,q);assert.equal(p.weapon,main);p[k]=0
 }
 p.input.fire=true;manageKit(r,p,q);assert.equal(p.weapon,main);p.input.fire=false
 p.aug.hit=r.time-3;manageKit(r,p,q);assert.equal(p.weapon,main);p.aug.hit=r.time
 q.x+=8;manageKit(r,p,q);assert.equal(p.weapon,main);q.x-=8
 manageKit(r,p,q)
 assert.equal(p.weapon,side)
 {
  p.cd=0;manageKit(r,p,null);assert.equal(p.weapon,side)
  r.time+=1.2;manageKit(r,p,null);assert.equal(p.weapon,main)
  p.weapon=p.rack[0]=12;p.owned[12]=true;p.mags[12]=10;p.cd=p.switchAfter=0
  p.aug.hit=r.time;manageKit(r,p,q);assert.equal(p.weapon,12)
 }
}
if(coop){
 // Isolate eligibility and the one-shot boundary from random combat.
 // Seat 0 does objectives, seat 1 gets exactly two eliminations each
 // stage, seat 2 gets one, seat 3 misses one stage and then sits out.
 const r=room(7,4),frames=[]
 for(const p of r.players.slice(0,4)){
  const read=decoder()
  p.ws={readyState:1,bufferedAmount:0,compact:p.id<3,deltas:true,
   send:s=>{const m=read(JSON.parse(s));if(m.event==='state')frames[p.id]=m}}
 }
 let paid=0
 for(let i=0;i<R.count;i++){
  const e=r.ex,[p,q,x,y]=r.players
  assert.equal(e.i,i)
  assert.equal(p.bonus,0);assert.equal(p.frags,0);assert.equal(p.jobs,0)
  if(i>=2)assert(render(r).expDraft.includes('额外 +'+R.late[i]))
  r.time=i*R.seconds+R.draft;runTick(r,dt)
  const granted=R.late[i]
  e.legs=1;e.awake=true
  p.jobs=1
  q.frags=2;x.frags=1
  if(i===2)y.jobs=2
  r.time=(i+1)*R.seconds-R.report;runTick(r,dt)
  paid+=granted
  advance(r,5)
  assert.deepEqual([p.late,q.late,x.late,y.late],[paid,paid,0,i>=2?2:0])
  assert(r.players.slice(4).every(b=>b.late===0))
  r.zone=zone(r);snapshot(r)
  for(const a of [p,q,x,y]){
   const report=frames[a.id].report
   if(i<2)assert.equal(report.late,undefined)
   else{
    assert.equal(report.late,a.late)
    assert.equal(report.bonus,a.bonus)
    assert.equal(report.contributed,a.jobs>0||a.frags>=2)
    const ui=render(r,a.id,false,report)
    assert.equal(ui.expDraft.includes('个人加成 +'+granted),!!a.bonus)
    if(i===4)assert(ui.expStatus.includes('准备结算'))
   }
  }
  r.time=(i+1)*R.seconds;runTick(r,dt)
 }
 assert.equal(paid,12)
 startRun(r);assert(r.players.every(p=>p.late===0&&p.bonus===0))
 for(let i=0;i<R.count;i++){
  r.time=i*R.seconds+R.draft;runTick(r,dt)
  r.players[0].jobs=1
  r.ex.legs=i===3?0:1;r.ex.awake=i===3
  r.time=(i+1)*R.seconds;runTick(r,dt)
 }
 assert.equal(r.players[0].late,0)
}
assert.equal(matchSeconds,575)
// No inputs and no bot movement: include all five draft windows and reports.
{
 const r=room()
 for(let i=0;i<matchSeconds*30;i++){
  assert.equal(r.phase,'play')
  advance(r)
 }
 assert.equal(r.phase,'end')
 assert.equal(r.time,matchSeconds)
 assert.equal(r.ex.i,4)
 assert.equal(r.players[0].cards.length,5)
}
function trial(mode){
 const r=room(),e=r.ex,[p,q]=r.players
 e.mode=mode
 live(r)
 return {r,e,p,q}
}
if(coop){
 for(const mode of [1,4]){
  const {r,e,p}=trial(mode)
  for(let wave=0;wave<(mode===1?3:2);wave++){
   const boss=r.players[e.elite]
   assert(boss&&boss.hp>0)
   if(mode===4){
    assert.equal(boss.med+boss.heavyPlates+boss.plates+boss.wraps,0)
    assert.equal(boss.aug.recovery,60)
    const previous=boss.armor
    runDeath(r,r.players.find(a=>a.id>=4&&a!==boss),p)
    assert.equal(boss.armor,previous-18)
   }
   damage(r,boss,5000,p)
   advance(r)
   assert.equal(e.hunted,wave+1)
   if(!e.done){assert.equal(e.elite,-1);advance(r,67)}
  }
  assert.equal(e.phase,2)
  assert.equal(e.bossDown,mode===4)
 }
 {
  const {r,e,p}=trial(2),foe=r.players[4]
  runDeath(r,foe,p);advance(r,30);runDeath(r,foe,p)
  assert.equal(e.sparks,3)
  advance(r,125);runDeath(r,foe,p)
  assert.equal(e.sparks,4)
  for(let i=0;i<6;i++)runDeath(r,foe,p)
  advance(r);assert.equal(e.phase,2)
 }
 {
  const {r,e,p}=trial(3)
  go(r,p,15);assert.equal(e.owner,p.id)
  go(r,p,24);assert(e.charge>=8)
  const before=e.charge
  runDeath(r,p,r.players[4])
  assert.equal(e.charge,before-4);assert.equal(e.owner,-1)
 }
}else{
 {
  const {r,e,p,q}=trial(1)
  runDeath(r,q,p);assert.equal(p.tally,1);assert.equal(e.marked,p.id)
  runDeath(r,p,q);assert.equal(q.tally,3);assert.equal(e.marked,q.id)
 }
 {
  const {r,e,p}=trial(2)
  go(r,p,14);assert.equal(e.owner,p.id)
  go(r,p,30);assert(p.tally>=7)
  advance(r,500);assert.equal(e.phase,2);assert(p.tally>=R.goals.hold)
 }
 {
  const {r,e,p,q}=trial(3)
  runDeath(r,q,p);assert.equal(p.purse,2);assert.equal(p.tally,0)
  runDeath(r,p,q);assert.equal(q.purse,3);assert.equal(p.purse,0)
  const bank=e.site
  go(r,q,35);assert.equal(q.purse,0);assert.equal(q.tally,3)
  assert.notEqual(e.site,bank)
  for(let i=0;i<3;i++)runDeath(r,p,q)
  go(r,q,35);assert.equal(e.phase,2);assert.equal(q.points,6)
 }
 {
  const {r,e,p,q}=trial(4)
  go(r,p,14);assert.equal(e.owner,p.id);assert.equal(e.step,2)
  damage(r,p,600,q);assert.equal(e.owner,q.id);assert.equal(e.cargo,null)
  go(r,q,24);assert.equal(q.deliveries,1);assert.equal(e.phase,2)
 }
}
console.log(arenaName,'PASS drafts, phases, vertical objectives, interruptions, recovery, no-loot equipment, HUD labels and score limits')
