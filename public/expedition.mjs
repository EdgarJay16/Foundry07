import {coop,stageSeconds,matchSeconds} from './arena.mjs'
import {rng,spawns,guns,distance,floor,trace} from './world.mjs'
import {district} from './district.mjs'
import {armorCap,armorUnit} from './support.mjs'
import {reserve,capacity,freshLoadout} from './loadout.mjs'
import {rounds as R,waveExtra} from './round-rules.mjs'

import {choices,perks} from './augments.mjs'
import {prepareBuild,hitScale,taskSpeed,jobProc,killProc,tickBuild} from './augment-procs.mjs'
export {choices,perks}
export const {events}=R
const {draft,combat,report}=R.stages
export const runLocked=r=>r.ex?.phase!==combat
const cuts=R.seconds-R.report
const active=p=>p.bot||!!p.ws
const raider=p=>coop&&p.id>=4
export const allies=(a,b)=>coop&&(raider(a)===raider(b))
const pick=(list,r)=>list[Math.floor(r()*list.length)]
const feet=([x,z,,,y=0])=>({x,y,z})
const at=(e,i)=>feet(e.points[i])
const here=p=>({x:p.x,y:floor(p.x,p.z,p.y),z:p.z})
const pack=p=>[Math.round(p.x*10)/10,Math.round(p.y*10)/10,Math.round(p.z*10)/10]
const unpack=([x,y,z])=>({x,y,z})
const origin=e=>e.start
const seconds=(t,end)=>Math.max(0,Math.ceil(end-t-1e-7))
const route=e=>e.plans[e.i][e.legs%e.plans[e.i].length]

// The weapon pool is shared. Per-seat augments persist between rounds.
export function offers(seed,index){
 const random=rng(seed^Math.imul(298381,index+3))
 return R.weapons.map(list=>pick(list,random))
}
function issue(p,i){
 const [optic,side]=R.kits[i]
 Object.assign(p,freshLoadout(),{med:1,wraps:2,plates:2,heavyPlates:1})
 p.rack[0]=i;p.weapon=i;p.mods[i]=optic
 for(const g of [i,side]){
  p.owned[g]=true;p.mags[g]=capacity(p,g);p.ammo[g]=reserve[g]
 }
}
const slotValid=n=>Number.isInteger(n)&&n>=0&&n<=2
export function draftMessage(r,p,m){
 const e=r.ex
 if(!e||r.phase!=='play'||r.round!==m.round||m.stage!==e.i||e.phase!==draft||p.cards.length!==e.i)return false
 if(m.intent!==undefined){
  if(m.pick!==undefined||m.reroll!==undefined||m.intent!==-1&&!slotValid(m.intent))return false
  p.intent=m.intent
  return true
 }
 if(m.reroll!==undefined&&m.reroll!==-1)return choose(r,p,m.stage,m.pick,undefined,m.reroll)
 if((m.seenReroll??-1)!==p.reroll)return false
 return choose(r,p,m.stage,m.pick,m.gunSlot===undefined&&slotValid(p.intent)?p.intent:m.gunSlot)
}
export function choose(r,p,stage,slot,gunSlot=slot,reroll=-1){
 const e=r.ex
 if(!e||e.phase!==draft||stage!==e.i||p.cards.length!==stage)return false
 if(reroll!==-1){
  if(!slotValid(reroll)||p.reroll!==-1||slot!==undefined)return false
  const salt=Math.floor(Math.random()*4294967296)|0
  const [next]=choices(r.seed,p.id,stage,p.cards,salt,p.hand,reroll)
  p.hand[reroll]=next;p.reroll=reroll
  return true
 }
 if(!slotValid(slot)||!slotValid(gunSlot))return false
 p.cards+=p.hand[slot].toString(36)
 issue(p,e.guns[gunSlot])
 p.armor=p.cards.includes('j')?70:50
 prepareBuild(p)
 return true
}
function supply(p){
 for(let i=0;i<guns.length;i++)if(i!==3&&i!==12&&p.owned[i])
  p.ammo[i]=Math.min(reserve[i],p.ammo[i]+guns[i].mag)
 if(p.aug?.recovery===undefined)p.plates=Math.min(4,p.plates+1)
}
function deploy(r,p,s){
 Object.assign(p,s,{stamina:100,winded:false,staminaWait:0,swapTicks:0,hp:100,armor:p.cards.includes('j')?70:50,med:1,wraps:2,plates:2,heavyPlates:1,
  grace:r.time+R.grace,down:0,cd:.25,peek:0,crouch:0,vx:0,vy:0,vz:0,pace:0,speed:0,
  drawTicks:0,drawSeq:0,focus:null,memory:null,heal:0,load:0,use:'',heat:0,sight:0,ads:false,noise:null,
  history:[],input:{x:0,z:0,yaw:s.yaw,pitch:0},queue:[],route:[],next:0,think:0,search:null,climb:null,
  moveCone:0,lift:0,evade:0,hold:0,patrol:null,stuckTime:0,coverAfter:0,inventoryNext:0,underFire:-99,landed:r.time})
 prepareBuild(p)
 // A bow is issued once per round. A return, supply pulse or kill never
 // creates new arrows. An empty quiver always falls back to the sidearm.
 for(const i of [p.rack[0],R.kits[p.rack[0]][1]])if(i!==12){
  p.mags[i]=capacity(p,i);p.ammo[i]=reserve[i]
 }
 p.weapon=p.mags[p.rack[0]]?p.rack[0]:R.kits[p.rack[0]][1]
}
function reserveSpawn(r,p){
 const e=r.ex,target=destination(e)
 let best,score=-Infinity
 for(const s of spawns){
  const d=distance(target,s)
  let merit=e.random()*8-(coop&&!raider(p)?.48:.23)*d-(d<15?26:0)
  for(const q of r.players)if(q.hp){
   const gap=distance(q,s)
   merit-=gap<3?200:allies(p,q)?0:Math.max(0,29-gap)*1.5
  }
  if(merit>score){best=s;score=merit}
 }
 return best
}
function stop(p){
 p.queue=[];p.input={x:0,z:0,yaw:p.yaw,pitch:p.pitch};p.seq=p.receivedSeq
 p.drawTicks=p.drawSeq=p.pace=p.lift=p.vx=p.vy=p.vz=p.speed=p.heal=p.load=p.heat=0
 p.blockTrigger=false
 p.use='';p.ads=false;p.search=p.climb=null
}
function mark(e){
 e.tapper=-1;e.progress=0;e.version++
}
function setLeg(e){
 const plan=route(e)
 Object.assign(e,{step:0,owner:-1,elite:-1,site:plan[0],cargo:null,reset:0,touched:0,ping:null,
  passed:0,waiter:-1,recoverAt:0,lure:null})
 mark(e)
}
function begin(r,i){
 r.arrows?.splice(0)
 const e=r.ex
 Object.assign(e,{i,start:r.time,phaseEnd:r.time+R.draft,mode:e.modes[i],done:false,
  marked:-1,padUntil:0,hunted:0,sparks:0,chainUntil:-1,charge:0,phase:draft,event:e.events[i],legs:0,awake:false,calm:false,rest:0,stamp:0,
  guns:offers(r.seed,i),last:-1,victor:-1,awards:null,spent:0})
 setLeg(e)
 const front=Math.floor(e.random()*(coop?4:spawns.length))
 for(const p of r.players){
  p.intent=-1;p.reroll=-1;p.hand=choices(r.seed,p.id,i,p.cards)
  p.streak=p.purse=p.deposit=p.holdSeconds=p.credited=0
  p.tally=0;p.jobs=0;p.frags=0;p.catches=0;p.milestone=0;p.helped=false;p.objective=-1;p.bonus=0
  issue(p,e.guns[0])
  const index=raider(p)?p.id:(p.id+front)%(coop?4:spawns.length)
  deploy(r,p,spawns[index])
  if(p.bot)choose(r,p,i,Math.floor(e.random()*3))
  if(raider(p)){p.hp=0;p.down=origin(e)+R.draft+(p.id-4)*1.3}
 }
}
export function startRun(r){
 // A combined loadout countdown replaces the ordinary battle-royale launch.
 r.time=0
 const random=rng(r.seed),points=district(coop).points
 function rotation(n){
  const out=[]
  while(out.length<R.count){
   const pool=Array.from({length:n},(_,i)=>i)
   while(pool.length&&out.length<R.count){
    let i=Math.floor(random()*pool.length)
    if(pool[i]===out.at(-1)&&pool.length>1)i=(i+1)%pool.length
    out.push(...pool.splice(i,1))
   }
  }
  return out
 }
 const order=rotation(points.length),events=rotation(R.events.length)
 // Choose heights before play, independent of combat randomness. Each route
 // has at least one ascent/descent. Never finish on the next pickup.
 const ids=points.map((_,i)=>i)
 // Keep the station opener local. A vertical crossing costs more than
 // the straight-line distance because the ramps are at the ends.
 function nearby(from,pool){
  const cost=i=>distance(feet(points[i]),feet(points[from]))+4*Math.abs(points[i][4]-points[from][4])
  return pool.slice().sort((a,b)=>cost(a)-cost(b)).slice(0,2)
 }
 const plans=order.map((first,index)=>{
  const list=[]
  for(let n=0;n<8;n++){
   const others=ids.filter(id=>id!==first)
   const different=others.filter(id=>points[id][4]!==points[first][4])
   const compact=!coop&&index===0
   const gates=different.length?different:others
   const second=pick(compact?nearby(first,gates):gates,random)
   const exits=others.filter(id=>id!==second)
   const third=pick(compact?nearby(second,exits):exits,random)
   list.push(coop?[first,second]:[first,second,third])
   first=pick(ids.filter(id=>!list[n].includes(id)),random)
  }
  return list
 })
 const middle=[1,2,3],modes=[0]
 while(middle.length)modes.push(middle.splice(Math.floor(random()*middle.length),1)[0])
 modes.push(4)
 r.ex={random,points,plans,order,events,modes,bossDown:false,secured:0,boost:0,version:0,seedSeat:Math.floor(random()*r.players.length)}
 r.items=[];r.loot=[];r.drops=[];r.serial=(r.serial||0)+1
 for(const p of r.players)Object.assign(p,{cards:'',points:0,falls:0,survival:0,deliveries:0,objectiveScore:0,late:0})
 begin(r,0)
}
function startCombat(r){
 const e=r.ex
 for(const p of r.players){
  choose(r,p,e.i,1,slotValid(p.intent)?p.intent:1)
  stop(p)
  if(!raider(p)){p.cd=0;p.grace=0;p.landed=r.time}
 }
 e.phase=combat
 e.combatStart=r.time
 e.phaseEnd=r.time+cuts-R.draft
 // Reinforcements follow the real deployment, including an early lock-in.
 if(coop){
  for(const q of r.players)if(raider(q))q.down=r.time+(q.id-4)*.8
  if(e.mode===3)e.step=1
  launchWave(r)
 }
}
function destination(e){
 return e.cargo||at(e,e.site)
}
function pingEvery(e){
 return e.event===0?R.cycles.blackout:e.event===3?R.cycles.scan:R.cycles.survey
}
function drop(r,p,elite=false){
 const e=r.ex
 e.cargo=here(p);e.reset=r.time+R.reclaim;e.ping=null;e.owner=-1;e.lure=null
 if(elite)e.elite=-1
 mark(e)
}
export function runDamage(r,p,k,n,shot){
 const e=r.ex
 if(e.phase!==combat||allies(p,k))return 0
 if(coop&&!k.bot&&(p.id===e.elite||e.mode===2))e.awake=true
 const elite=p.id===e.elite?(e.mode===4?(e.hunted?.155:.215):e.mode===1?.54:R.wave.sentinelShield):1
 const wave=!coop?.9:raider(k)?(R.wave.base+R.wave.growth*e.i)*(e.event===0?.88:1):1+.025*e.boost
 const courier=!coop&&e.mode===0&&p.id===e.owner?.76:1
 return Math.max(1,Math.round(n*elite*wave*courier*hitScale(r,p,k,shot)))
}
function award(p,n,job=false){
 p.tally+=n
 if(job)p.jobs+=n
 if(coop)p.points+=n
}
export function runDeath(r,p,k,shot){
 const e=r.ex
 if(e.phase!==combat)return
 const carried=e.owner===p.id,guard=e.elite===p.id
 if(guard&&coop&&e.mode!==0){e.elite=-1;mark(e)}
 else if(carried||guard)drop(r,p,guard)
 if(carried&&coop&&e.mode===3)e.charge=Math.max(0,e.charge-4)
 p.streak=p.deposit=0
 if(e.tapper===p.id)mark(e)
 p.falls++;p.down=r.time+(raider(p)?Math.max(5.5,10-e.i*.58):e.event===2?R.rapid:coop?R.return:R.soloReturn)
 p.helped=false;stop(p)
 if(!k||k===p||allies(p,k)||e.done){p.purse=0;return}
 k.frags++
 if(coop||([0,4].includes(e.mode)&&k.frags<=R.points.killLimit))award(k,R.points.kill)
 if(!coop&&carried&&e.mode===0&&k.catches++<2)award(k,R.points.catch)
 killProc(r,k,p,shot)
 missionKill(r,p,k,carried,guard)
 p.purse=0
}
function sentinel(r){
 const e=r.ex
 let foe,near=Infinity
 for(const q of r.players)if(raider(q)&&q.hp){
  const d=distance(at(e,e.site),q)
  if(d<near){foe=q;near=d}
 }
 if(!foe){foe=r.players[4];deploy(r,foe,reserveSpawn(r,foe))}
 foe.hp=100;foe.armor=100;foe.grace=0;foe.next=0
 e.elite=foe.id;e.step=1
}
function take(r,p){
 const e=r.ex
 e.cargo=null;e.owner=p.id;e.lure=null;e.ping=pack(p);e.stamp=r.time+pingEvery(e)
 if(!(e.touched&(1<<p.id))){
  e.touched|=1<<p.id
  if(coop||e.mode!==2)award(p,R.points.take,true)
  if(!coop&&e.mode===0)p.armor=Math.min(armorCap,p.armor+armorUnit)
  jobProc(r.time,p)
 }
 if(coop){e.step=2;e.site=route(e)[1]}
 else if(!e.step){e.step=e.mode===4?2:1;e.site=route(e)[1]}
}
function missionGoal(e){
 const g=R.goals
 return (coop?[1,g.hunt,g.chain,g.charge,2]:[1,g.bounty,g.hold,g.bank,1])[e.mode]
}
function clearObjective(r){
 const e=r.ex
 if(e.done)return
 if(coop){
  if(!e.awake)return
  e.legs=1
  e.secured++
  if(e.mode===4)e.bossDown=true
  else e.boost++
  for(const q of r.players)if(!raider(q))supply(q)
 }
 e.done=true
}
function deliver(r,p){
 const e=r.ex
 p.milestone=2
 p.deliveries++;award(p,R.points.deliver,true)
 if(!coop)e.legs++
 clearObjective(r)
 setLeg(e)
}
function chooseLeader(r){
 // A bounty is public. Change the beacon only when the leader changes.
 const e=r.ex
 const leader=r.players.filter(q=>q.hp&&active(q)&&q.tally>0)
  .sort((a,b)=>b.tally-a.tally||b.streak-a.streak||a.id-b.id)[0]
 if((leader?.id??-1)!==e.marked){e.marked=leader?.id??-1;mark(e)}
}
function launchWave(r){
 const e=r.ex
 if(e.mode===1||e.mode===4){
  e.site=e.plans[e.i][e.hunted][0]
  sentinel(r)
  const boss=r.players[e.elite]
  if(e.mode===4){
   boss.armor=Math.max(20,100-e.boost*20)
   boss.weapon=4
   issue(boss,4)
   // No resetting the encounter with repeated medkits or supply waves.
   boss.use='';boss.heal=boss.load=boss.med=boss.plates=boss.heavyPlates=boss.wraps=0
   prepareBuild(boss)
   boss.aug.recovery=60
  }
  mark(e)
 }
}
function missionKill(r,p,k,carried,guard){
 const e=r.ex,t=r.time
 if(coop){
  if(raider(k))return
  if(!k.bot)e.awake=true
  if(guard&&(e.mode===1||e.mode===4)){
   e.hunted++
   award(k,8,true);jobProc(t,k)
   if(e.hunted>=missionGoal(e)){
    if(e.awake)clearObjective(r)
    else e.hunted--
   }
   if(!e.done){
    e.rest=t+2.2
    e.site=e.plans[e.i][e.hunted][0]
    for(const q of r.players)if(!raider(q)&&q.hp)supply(q)
   }
  }else if(e.mode===2){
   // Clean kills are worth one spark. A fast team follow-up earns two.
   const quick=e.chainUntil>=t
   e.chainUntil=t+4
   e.sparks=Math.min(missionGoal(e),e.sparks+(quick?2:1))
   if(quick){award(k,2,true);jobProc(t,k)}
   if(e.sparks===missionGoal(e))clearObjective(r)
  }else if(e.mode===3&&e.owner===k.id){
   e.charge+=3
   award(k,2,true);jobProc(t,k)
  }else if(e.mode===4&&e.elite>=0){
   const boss=r.players[e.elite]
   boss.armor=Math.max(0,boss.armor-18)
  }
  return
 }
 if(e.mode===1){
  const bounty=e.marked===p.id
  k.streak++
  award(k,(bounty?3:1)+Number(k.streak>=3),true)
  k.milestone=2
  if(bounty||k.streak>=3)jobProc(t,k)
  chooseLeader(r)
  if(k.tally>=missionGoal(e))clearObjective(r)
 }else if(e.mode===3){
  // Only deposited bounties are safe. Take half the victim's unbanked cash.
  k.purse=Math.min(12,k.purse+2+Math.floor(p.purse/2))
  k.next=0
 }else if(e.mode===4&&carried&&k.hp&&active(k)){
  // The last train ticket changes hands on contact, even at long range.
  take(r,k);k.grace=0;mark(e)
 }else if(e.mode===2&&carried)award(k,2,true)
}
function missionTick(r,dt){
 const e=r.ex,t=r.time,g=missionGoal(e)
 if(e.done)return
 if(coop&&(e.mode===1||e.mode===4)){
  if(e.elite<0&&t>=e.rest)launchWave(r)
  return
 }
 if(coop&&e.mode===2){
  if(e.sparks>=g&&e.awake)clearObjective(r)
  return
 }
 if(!coop&&e.mode===1){
  if(e.marked<0||!r.players[e.marked].hp||!active(r.players[e.marked]))chooseLeader(r)
  return
 }
 if(!coop&&e.mode===3){
  const target=destination(e)
  // Separate deposits: multiple rivals can race the same vault.
  let leader=null
  for(const p of r.players){
   if(!p.hp||!active(p)||!p.purse||!within(p,target)){p.deposit=0;continue}
   p.deposit+=dt*(1+taskSpeed(p))
   if(!leader||p.deposit>leader.deposit)leader=p
  }
  e.tapper=leader?.id??-1;e.progress=(leader?.deposit||0)/1.1
  if(e.progress>=1){
   award(leader,leader.purse,true)
   leader.purse=leader.deposit=leader.grace=0;leader.milestone=2
   jobProc(t,leader)
   if(leader.tally>=g)clearObjective(r)
   else{
    e.legs++;setLeg(e)
    for(const p of r.players)p.deposit=0
   }
  }
  return
 }
 task(r,dt)
 if(e.owner<0)return
 const carrier=r.players[e.owner]
 if(coop&&e.mode===3){
  if(!carrier.bot)e.awake=true
  e.charge=Math.min(g,e.charge+dt)
  if(e.charge>=g-1e-6)clearObjective(r)
 }else if(!coop&&e.mode===2){
  carrier.holdSeconds+=dt
  const points=Math.floor(carrier.holdSeconds+1e-6)-carrier.credited
  if(points>0){
   carrier.credited+=points;carrier.milestone=2;award(carrier,points,true)
   if(carrier.tally>=g)clearObjective(r)
  }
 }
}
function progress(e,players){
 if(coop)return [e.legs,e.hunted,e.sparks,Math.min(R.goals.charge,Math.floor(e.charge+1e-6)),e.hunted][e.mode]
 return e.mode===0||e.mode===4?e.legs:Math.max(...players.map(p=>p.tally))
}
function within(p,target){
 const x=target.x-p.x,z=target.z-p.z,y=target.y-p.y,d=Math.hypot(x,y,z)
 if(Math.abs(y)>R.height||Math.hypot(x,z)>R.radius||p.climb)return false
 // Portable items can fall by a window or under an upper walkway. A direct
 // chest-height reach prevents stealing them through a wall or floor.
 return d<.25||trace(p.x,p.y+.86,p.z,x/d,y/d,z/d,d)>=d-.04
}
// Once per person and cargo. Authenticated identity comes from the seat.
// A repeated or delayed F cannot discard a later cargo or mint a new heal.
export function passParcel(r,p,stage,version){
 const e=r.ex
 if(e.phase!==combat||e.i!==stage||version!==e.version||p.id!==e.owner||
  !p.hp||!active(p)||p.climb||p.heal||p.load||e.passed&(1<<p.id))return false
 const last=e.ping
 const partner=coop&&r.players.filter(q=>q!==p&&q.hp&&active(q)&&allies(p,q)&&within(q,p))
  .sort((a,b)=>Number(!!a.bot)-Number(!!b.bot)||distance(a,p)-distance(b,p))[0]
 e.passed|=1<<p.id
 if(partner){
  take(r,partner);partner.grace=0;mark(e)
 }else{
  drop(r,p)
  e.waiter=p.id;e.recoverAt=r.time+R.passDelay
  if(!coop&&last){e.lure=unpack(last);e.stamp=r.time+R.decoy}
 }
 return true
}
function task(r,dt){
 const e=r.ex,t=r.time
 if(e.elite>=0||t<e.rest)return
 if(e.lure&&t>=e.stamp){e.lure=null;mark(e)}
 if(e.owner>=0){
  const carrier=r.players[e.owner]
  if(!carrier.hp||!active(carrier)){drop(r,carrier);return}
  if(t>=e.stamp){e.ping=pack(carrier);e.stamp=t+pingEvery(e)}
 }
 if(e.cargo&&t>=e.reset){
  // Recovery for a death on an unsafe ledge. Keep the stamp if already won.
  e.cargo=at(e,route(e)[e.step===2&&!coop?1:0]);e.reset=Infinity
  mark(e)
 }
 const charging=coop?e.mode===3:e.mode===2
 if(charging&&e.owner>=0&&t<e.padUntil)return
 const target=destination(e)
 let actor=null,nearest=Infinity
 for(const p of r.players){
  if(!p.hp||!active(p)||raider(p)||e.owner>=0&&p.id!==e.owner||
   e.waiter===p.id&&t<e.recoverAt||!within(p,target))continue
  if(!p.bot)e.awake=true
  const d=distance(p,target)
  if(p.id===e.tapper){actor=p;break}
  if(d<nearest){actor=p;nearest=d}
 }
 if(!actor){e.tapper=-1;e.progress=0;return}
 if(actor.id!==e.tapper){e.progress=0;e.tapper=actor.id}
 const goal=coop&&!e.step?'open':e.owner<0?'take':e.step===1?'seal':'deliver'
 // Bot allies may escort, recover or carry. At least one actual player has
 // to operate a device, move the core or hit the sentinel in each round.
 if(coop&&goal==='deliver'&&!e.awake){
  for(const q of r.players)if(!q.bot&&q.hp&&active(q)&&within(q,target))e.awake=true
  if(!e.awake)return
 }
 e.progress+=dt*(1+taskSpeed(actor)+(coop&&e.event===3?.5:0))/R.touch[goal]
 if(e.progress<1-1e-7)return
 actor.grace=0
 if(goal!=='take')jobProc(t,actor)
 if(goal==='open'){award(actor,R.points.seal,true);sentinel(r)}
 else if(goal==='take')take(r,actor)
 else if(charging){
  // A portable objective charges anywhere. Running a gate risks a fight for a shortcut.
  if(coop)e.charge+=8
  else{award(actor,6,true);actor.milestone=2}
  e.site=route(e).find(id=>id!==e.site)
  e.padUntil=t+3
 }
 else if(goal==='seal'){
  e.step=2;e.site=route(e)[2]
  actor.armor=Math.min(armorCap,actor.armor+2*armorUnit)
  actor.milestone=Math.max(1,actor.milestone);award(actor,R.points.seal,true)
 }
 else deliver(r,actor)
 mark(e)
}
function wave(r,t){
 const e=r.ex
 const span=R.wave.period,elapsed=t-e.combatStart
 const rest=t<e.rest||elapsed%span>=span-R.wave.rest
 e.calm=rest
 const humans=r.players.reduce((n,p)=>n+Number(!p.bot&&!!p.ws),0)
 return Math.min(R.wave.max,Math.max(1,R.wave.start+humans-1+waveExtra(e.i,e.legs,elapsed)+(e.elite>=0?1:0)-(rest?3:0)))
}
function combatTick(r,dt){
 const e=r.ex,t=r.time,limit=coop?4+wave(r,t):r.players.length
 const sec=Math.floor(t-e.combatStart+1e-7)
 for(const p of r.players){
  if(!active(p))continue
  if(!p.hp){
   if(coop&&!raider(p)&&!p.helped&&p.down>t+1){
    const friend=r.players.find(q=>q.hp&&!raider(q)&&active(q)&&within(q,p))
    if(friend){p.down=Math.max(t+.5,p.down-1.5);p.helped=true;award(friend,2)}
   }
   if(t>=p.down&&p.id<limit)deploy(r,p,reserveSpawn(r,p))
  }else{
   p.survival+=dt
   tickBuild(t,p,sec,sec!==e.last&&sec>0,supply)
   if(sec!==e.last&&sec>0){
    if(e.event===1&&sec%20===0)supply(p)
   }
  }
 }
 e.last=sec
 missionTick(r,dt)
}
function reportRound(r){
 r.arrows?.splice(0)
 const e=r.ex
 e.phase=report
 e.phaseEnd=Math.min(r.time,e.phaseEnd)+R.report
 for(const p of r.players){
  stop(p)
  p.objectiveScore+=p.jobs
  // Credit once per completed round, never on individual pickups or
  // deliveries. A parked player cannot earn a teammate's stage bonus.
  if(coop&&!p.bot&&e.awake&&e.legs>=R.circuits&&(p.jobs>0||p.frags>=2)){
   p.bonus=R.late[e.i]
   p.late+=p.bonus
  }
 }
 if(coop)return
 const board=r.players.filter(p=>p.jobs>0).sort((a,b)=>b.tally-a.tally||b.jobs-a.jobs)
 e.awards=r.players.map(()=>0)
 let place=0
 for(const [i,p] of board.entries()){
  if(i&&p.tally!==board[i-1].tally)place=i
  const medal=Math.min(R.medals[place]||0,[R.takeLimit,R.sealLimit,R.medals[0]][p.milestone])
  e.awards[p.id]=medal;p.points+=medal
 }
 if(board.length&&board[0].tally!==board[1]?.tally)e.victor=board[0].id
}
function finish(r){
 r.time=Math.min(matchSeconds,Math.round(r.time*1000)/1000)
 const e=r.ex,won=e.bossDown
 const tie=p=>(p.id+e.seedSeat)%r.players.length
 const board=r.players.slice().sort((a,b)=>b.points-a.points||b.deliveries-a.deliveries||
  b.objectiveScore-a.objectiveScore||a.falls-b.falls||tie(a)-tie(b))
 for(const [i,p] of board.entries()){
  p.place=coop?(!raider(p)===won?1:2):i+1
  p.survival=Math.floor(p.survival)
 }
 r.winner=coop?board.find(p=>p.place===1&&(!won||!p.bot))?.id??board.find(p=>p.place===1).id:board[0].id
 r.phase='end'
}
export function runTick(r,dt){
 const e=r.ex,t=r.time
 const now=t+1e-7
 if(e.phase===draft){
  if(now>=e.phaseEnd||now>=origin(e)+2&&r.players.every(p=>!active(p)||p.cards.length>e.i))startCombat(r)
 }
 if(e.phase===combat){
  if(!e.done&&now<e.phaseEnd)combatTick(r,dt)
  if(e.done||now>=e.phaseEnd)reportRound(r)
 }
 if(now>=matchSeconds||e.phase===report&&now>=e.phaseEnd){
  if(now>=matchSeconds||e.i+1===R.count){finish(r);return true}
  begin(r,e.i+1)
 }
 return false
}

// Chase the last broadcast, not an opponent's current location. Half the
// field takes the next gate. Bot allies can escort on the live shared radio.
export function runGoal(r,p){
 const e=r.ex
 p.objective=e.version
 if(e.lure)return e.lure
 if(!coop&&e.mode===1&&e.marked>=0&&e.marked!==p.id)return r.players[e.marked]
 if(!coop&&e.mode===3&&!p.purse&&p.memory&&p.memory.until>r.time)return p.memory
 if(coop){
  if(e.mode===2||e.mode===1||e.mode===4){
   if(raider(p)){
    const squad=r.players.filter(q=>q.hp&&!raider(q)&&active(q))
    return squad.sort((a,b)=>distance(a,p)-distance(b,p))[0]||destination(e)
   }
   if(e.mode===2)return r.players.filter(q=>q.hp&&raider(q)).sort((a,b)=>distance(a,p)-distance(b,p))[0]||destination(e)
  }
  if(e.elite>=0&&!raider(p))return r.players[e.elite]
  if(e.owner>=0&&p.id!==e.owner&&(raider(p)?p.id%2:distance(p,r.players[e.owner])>10))return r.players[e.owner]
 }else if(e.owner>=0&&p.id!==e.owner&&e.ping&&(p.id+e.i+e.legs)%3!==0){
  const last=unpack(e.ping)
  if(distance(p,last)>4)return last
 }
 return destination(e)
}
export const onMission=(r,p)=>p.id===r.ex.owner||p.id===r.ex.tapper
export function expeditionZone(r){
 const e=r.ex,t=r.time,phase=e.phase,start=origin(e)
 const beacon=e.elite>=0?e.elite:e.marked
 const target=beacon>=0?unpack(pack(here(r.players[beacon]))):e.lure||destination(e)
 const end=e.phaseEnd
 const next=phase===report?e.plans[e.i+1]?.[0]:undefined
 return {x:0,z:0,r:128,next:{...target,r:R.radius},left:seconds(t,end),stage:e.i+1,
  ex:{i:e.i,phase,mode:e.mode,goal:missionGoal(e),value:progress(e,r.players),marked:e.marked,
   ...(coop&&e.mode===2?{chain:seconds(t,e.chainUntil)}:{}),
   ...(coop&&e.elite>=0?{guard:r.players[e.elite].hp+r.players[e.elite].armor}:{}),
   ...(!coop&&e.mode===3?{purses:r.players.map(p=>p.purse)}:{}),
   step:e.step,site:e.cargo||beacon>=0?-1:e.site,event:e.event,legs:e.legs,
   ...(coop?{boost:e.boost,secured:e.secured,elite:e.elite,calm:!!e.calm,awake:e.awake,
    rest:e.rest?seconds(t,e.rest):0}:{live:r.players.map(p=>p.tally),awards:e.awards||undefined,victor:e.victor}),
   left:seconds(t,Math.min(matchSeconds,start+R.seconds*(R.count-e.i))),draft:phase===draft?seconds(t,end):0,owner:e.owner,
   ...(e.owner>=0&&!(e.passed&(1<<e.owner))?{pass:e.version}:{}),
   ...(e.lure?{lure:seconds(t,e.stamp)}:{}),
   ...(e.ping&&!coop?{ping:e.ping,pulse:seconds(t,e.stamp)}:{}),
   ...(e.tapper>=0?{tap:e.tapper,progress:Math.round(e.progress*20)*5}:{}),
   next,route:phase===draft?route(e).slice(0,e.mode===0?3:e.mode===4&&!coop?2:1):undefined,
   ...(phase===draft?{intents:r.players.map(p=>p.intent),rerolls:r.players.map(p=>p.reroll),hands:r.players.map(p=>p.hand)}:{}),
   cards:r.players.map(p=>p.cards),scores:r.players.map(p=>p.points),
   down:r.players.map(p=>p.hp?0:seconds(t,p.down))}}
}
