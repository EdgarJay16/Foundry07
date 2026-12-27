import {coop,stageSeconds,matchSeconds} from './arena.mjs'
import {rng,spawns,guns,distance} from './world.mjs'
import {district} from './district.mjs'
import {reserve,capacity} from './loadout.mjs'

// Each draft is a deterministic, distinct hand. Only the referee can commit
// a choice. Upgrades are lost after this run and never affect standard rooms.
export const perks=[
 ['穿甲芯','Piercer','伤害 +9%','+9% damage'],
 ['陶瓷层','Ceramic','减伤 8%','−8% damage taken'],
 ['回收器','Recycler','淘汰回 18 甲','+18 armor per kill'],
 ['止血剂','Clotting','脱战每秒回 2 血','Heal 2/s out of combat'],
 ['战地补给','Cache','每 30 秒补弹和小甲','Ammo and plate every 30s'],
 ['继电器','Conduit','据点过载奖励','Bonus objective ticks'],
 ['脉冲','Pulse','淘汰回 22 血','Heal 22 per kill'],
 ['强化背心','Vest','重返时 +25 甲','+25 armor on return']
]
export const events=[['能量潮汐','Power surge'],['近距信标','Tight radius'],['快速增援','Rapid returns'],['猎杀悬赏','Bounty']]
export const allies=(a,b)=>coop&&((a.id<4)===(b.id<4))
export function choices(seed,id,index,owned){
 const random=rng(seed^Math.imul(71143,index+1)^Math.imul(31,id+9))
 const ids=perks.map((_,i)=>i).filter(i=>owned.split(String(i)).length<=2)
 return Array.from({length:3},()=>ids.splice(Math.floor(random()*ids.length),1)[0])
}
const rank=(p,id)=>p.cards.split(String(id)).length-1
export function choose(r,p,stage,pick){
 const e=r.ex
 if(!e||stage!==e.i||!Number.isInteger(pick)||pick<0||pick>2||p.cards.length!==stage)return
 const id=choices(r.seed,p.id,stage,p.cards)[pick]
 p.cards+=id
 if(id===7&&p.hp)p.armor=Math.min(100,p.armor+25)
}
function refill(p){
 for(let i=0;i<guns.length;i++)if(i!==3&&i!==12&&p.owned[i])
  p.ammo[i]=Math.min(reserve[i],p.ammo[i]+guns[i].mag)
 p.plates=Math.min(4,p.plates+1)
}
function kit(r,p){
 // Respawns retain picked-up weapons (including the exact arrow count).
 const i=p.bot?[4,1,9,0,8,7][(p.id+r.seed)%6]:4
 if(!p.owned[i]&&p.rack.includes(-1)){
  p.owned[i]=true;p.rack[p.rack.indexOf(-1)]=i;p.mags[i]=capacity(p,i);p.ammo[i]=reserve[i]
 }
 const gun=p.rack.find(j=>j>=0&&j!==12)??2
 if(!p.owned[gun]){p.owned[gun]=true;p.mags[gun]=capacity(p,gun)}
 p.weapon=gun;p.ammo[gun]=reserve[gun]
 if(gun!==12&&!p.mags[gun])p.mags[gun]=capacity(p,gun)
 p.armor=Math.min(100,50+25*rank(p,7))
 p.wraps=Math.max(1,p.wraps);p.plates=Math.max(1,p.plates)
}
function change(r,i){
 const e=r.ex
 e.i=i;e.charge=0;e.bonus=0;e.event=e.events[i]
 // Split solo/trio pressure without scaling the objective by party size.
 e.attackers=Math.min(8,2+r.players.filter(p=>!p.bot).length+Math.floor(i/2))
 e.goal=e.points[e.order[i]]
 e.radius=e.event===1?8:12
 r.items=r.loot.map(l=>!l.inactive);r.drops=[];r.serial=(r.serial||0)+1
 for(const p of r.players){
  p.search=null;p.next=0;p.patrol=null
  if(coop&&p.id>=4&&i===0){
   p.hp=0;p.down=9+(p.id-4)*2
  }
  if(p.bot)choose(r,p,i,Math.floor(e.random()*3))
  refill(p)
  if(p.hp)p.med=Math.min(3,p.med+1)
 }
}
export function startRun(r){
 const random=rng(r.seed),points=district(coop).points
 const bag=n=>{
  const out=[]
  while(out.length<8){
   const pool=Array.from({length:n},(_,i)=>i)
   while(pool.length){
    let i=Math.floor(random()*pool.length)
    if(pool[i]===out.at(-1)&&pool.length>1)i=(i+1)%pool.length
    out.push(...pool.splice(i,1))
   }
  }
  return out
 }
 r.ex={random,points,order:bag(points.length),events:bag(events.length),boost:0,secured:0,last:0}
 for(const p of r.players){
  p.cards='';p.points=0;p.down=0;p.grace=0;p.survival=0;p.falls=0
  p.retreat=0;kit(r,p)
 }
 change(r,0)
}
export function expeditionZone(r){
 const e=r.ex,[x,z]=e.goal,at=Math.max(0,r.time),left=Math.max(0,Math.ceil((e.i+1)*stageSeconds-at))
 return {x:0,z:0,r:105,next:{x,y:0,z,r:coop&&e.charge===60&&e.bonus<20?5:e.radius},left,stage:e.i+1,
  ex:{i:e.i,bonus:e.bonus,boost:e.boost,site:e.order[e.i],event:e.event,charge:e.charge,secured:e.secured,
   left:Math.max(0,Math.ceil(matchSeconds-at)),draft:Math.max(0,Math.ceil(25+e.i*stageSeconds-at)),
   cards:r.players.map(p=>p.cards),scores:r.players.map(p=>p.points),down:r.players.map(p=>p.hp?0:Math.max(0,Math.ceil(p.down-at)))}}
}
export function runDamage(r,p,k,n){
 const wave=!coop?1:k.id>=4?.39+.045*r.ex.i:1+.025*r.ex.boost
 return Math.max(1,Math.round(n*wave*(1+.09*rank(k,0))*(1-.08*rank(p,1))))
}
export function runDeath(r,p,k){
 const e=r.ex
 const delay=coop?(p.id>=4?Math.max(6,14-e.i):8):5.5
 p.falls++;p.down=r.time+(e.event===2?(coop?5:4):delay)
 if(!k)return
 k.points+=e.event===3?5:3
 k.armor=Math.min(100,k.armor+18*rank(k,2))
 k.hp=Math.min(100,k.hp+22*rank(k,6))
}
// Choose an unoccupied spawn away from hostile players, with jitter only in
// the score so no actor can be placed in geometry.
function returnToField(r,p){
 let best,score=-Infinity
 for(const s of spawns){
  let cost=0
  for(const q of r.players)if(q.hp){
   const d=distance(q,s)
   cost+=d<3?200:allies(p,q)?0:Math.max(0,26-d)
  }
  const dist=Math.hypot(s.x-r.ex.goal[0],s.z-r.ex.goal[1])
  const merit=r.ex.random()*12-cost-(coop&&p.id<4?.36:.09)*dist-(dist<14?40:0)
  if(merit>score){best=s;score=merit}
 }
 Object.assign(p,best,{hp:100,grace:r.time+2,down:0,cd:.32,peek:0,crouch:0,vx:0,vy:0,vz:0,
  pace:0,speed:0,place:0,focus:null,memory:null,heal:0,load:0,heat:0,sight:0,ads:false,noise:null,
  history:[],input:{x:0,z:0,yaw:best.yaw,pitch:0},queue:[],route:[],next:0,think:0,search:null,climb:null})
 p.underFire=-99;p.evade=p.hold=0;p.landed=r.time
 kit(r,p)
}
export function runGoal(r,p){
 const e=r.ex,[x,z]=e.goal
 const a=e.random()*Math.PI*2,d=e.random()*e.radius*.83
 return {x:x+Math.sin(a)*d,y:0,z:z+Math.cos(a)*d}
}
export function runTick(r,dt){
 const e=r.ex,t=r.time
 for(const p of r.players){
  if(p.hp)p.survival+=dt
  else if(t>=p.down&&(p.bot||p.ws)&&(!coop||p.id<4+e.attackers))returnToField(r,p)
 }
 const sec=Math.floor(t)
 if(sec<=e.last)return false
 e.last=sec
 if(sec>=stageSeconds*e.i+25)for(const p of r.players)choose(r,p,e.i,0)
 let defenders=0,hostiles=0,center=false
 for(const p of r.players){
  if(!p.hp||(!p.ws&&!p.bot))continue
  if(t-p.underFire>=7)p.hp=Math.min(100,p.hp+2*rank(p,3))
  if(!(sec%30))for(let i=0;i<rank(p,4);i++)refill(p)
  const distance=Math.hypot(p.x-e.goal[0],p.z-e.goal[1])
  if(distance>e.radius)continue
  const ticks=1+Number(sec%4<rank(p,5))
  if(coop){
   if(p.id>=4)hostiles++
   else if(!p.bot){defenders+=ticks;if(distance<=5)center=true}
  }
  p.points+=ticks+(e.event===0?1:0)
 }
 if(coop&&defenders){
  const bonus=Math.min(1,defenders-1)*.5+(e.event===0?.5:0)
  const before=e.charge
  e.charge=Math.min(60,e.charge+(hostiles>=3?.5:1)+bonus)
  if(before<60&&e.charge===60)e.secured++
  // Optional pressure test. Stay in the exposed inner ring after repairing
  // for a stacking team-wide reward. Nobody has to skip the next sector.
  if(before===60&&center&&e.bonus<20&&++e.bonus===20){
   e.boost++
   for(const p of r.players)if(p.id<4){
    refill(p);p.med=Math.min(3,p.med+1)
   }
  }
 }
 if(t>=matchSeconds){
  const score=(a,b)=>b.points-a.points||b.kills-a.kills||a.falls-b.falls||a.id-b.id
  const board=r.players.slice().sort(score)
  const won=e.secured>=5
  for(const [i,p] of board.entries()){
   p.place=coop?((p.id<4)===won?1:2):i+1
   p.survival=Math.floor(p.survival)
  }
  r.winner=coop?board.find(p=>p.place===1&&(!won||!p.bot))?.id??board.find(p=>p.place===1).id:board[0].id
  r.phase='end'
  return true
 }
 if(sec>=(e.i+1)*stageSeconds)change(r,e.i+1)
 return false
}
