// Referee only. Reset combat transients on each deployment. No new damage
// events, free ammunition or movement changes are produced by a perk.
import {capacity} from './loadout.mjs'
export function prepareBuild(p){
 const set=new Uint8Array(36),families=new Uint8Array(6)
 for(const c of p.cards){
  const id=parseInt(c,36)
  set[id]=1;families[Math.floor(id/6)]++
 }
 p.aug={set,families,chain:0,target:-1,hit:-10,shot:-1,armor:p.armor,scales:new Map(),
  cue:-1,until:-1,priority:0,lastGun:-1,slip:-1,move:0,sparked:false,renew:0,next:0,
  nextClose:0,wind:0,task:-1,weave:-1,guard:-1,rush:0,overload:-1,mark:-1,marked:-1,
  lastPulse:-1,lastJob:-10,lastKill:-10,nextKill:0,clutch:false,ward:-1,shift:0}
}
// Card IDs 0–35, then two bonuses per school. Retain the original cue
// numbers 0–7 for clients. Favor major transitions over passive effects.
function proc(p,id,t){
 if(t===undefined||p.hp<=0)return
 const a=p.aug
 const priority=id===22||id===23?5:id>=36?(id%2?4:3):id%6>=4?2:1
 if(t<a.until+.18&&a.priority>=priority)return
 a.priority=priority
 a.cue=id===22?6:id===23?7:id<36?8+id:(id%2?44:0)+Math.floor((id-36)/2)
 a.until=t+1.14
}
const firearm=g=>g>=0&&g!==3&&g!==12
// Transfers always spend reserve rounds, including stowed-weapon feeds.
// An arrow landing after a switch cannot affect the newly selected gun.
function feed(p,rate,shot,g=p.weapon){
 if(p.hp<=0||p.load||shot&&shot.i!==p.weapon||!firearm(g)||!p.ammo[g])return
 const cap=capacity(p,g),n=Math.min(p.ammo[g],cap-p.mags[g],rate?Math.ceil(cap*rate):1)
 if(n>0){p.mags[g]+=n;p.ammo[g]-=n;return true}
}
function recover(p,hp=0,armor=0){
 if(p.hp<=0)return
 // Only a phase boss has a finite recovery reserve. Count actual gains,
 // never the part of a proc that overflows a full bar.
 const limit=p.aug.recovery??Infinity
 const healthGain=Math.min(100-p.hp,hp,limit)
 const armorGain=Math.min(100-p.armor,armor,limit-healthGain)
 p.hp+=healthGain;p.armor+=armorGain
 if(Number.isFinite(limit))p.aug.recovery-=healthGain+armorGain
}
export function taskSpeed(p){
 if(!p.aug.set[24])return 0
 proc(p,24)
 return .5
}
// Kills keep the objective school usable in combat-only contracts. Actual
// objectives bypass the kill cooldown, but repeated pickup events do not stack.
function relay(t,p,kill,shot){
 const a=p.aug
 if(!a.families[4]||p.hp<=0||t<a.lastJob+1||kill&&t<a.nextKill)return
 a.lastJob=t;a.nextKill=t+8;a.task=t+6
 if(a.set[24]){recover(p,12);proc(p,24,t)}
 if(a.set[27])proc(p,27,t)
 if(a.set[28])proc(p,28,t)
 if(a.set[29]){recover(p,26);feed(p,1,shot);proc(p,29,t)}
 if(a.families[4]>=2){recover(p,0,18);proc(p,44,t)}
 if(a.families[4]>=3)proc(p,45,t)
}
export function jobProc(t,p){
 // A bounty, a spark and a ticket transfer may also be the very same
 // elimination. Keep its shot context and cooldown even if no buff fired.
 if(p.aug.lastKill!==t)relay(t,p,false)
}
function origin(k,shot){
 return shot?.from?{x:shot.from[0],y:shot.from[1]-1.5,z:shot.from[2]}:k
}
export function killProc(r,k,p,shot){
 if(k.hp<=0||p===k)return
 const a=k.aug,o=origin(k,shot),d=Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z),t=r.time
 if(a.set[31]&&[2,11].includes(shot?.i??k.weapon)){
  recover(k,18);feed(k,1,shot,k.rack[0]);proc(k,31,t)
 }
 if(a.set[5]){a.weave=t+6;proc(k,5,t)}
 if(d<=10){
  if(a.set[7]&&feed(k,.5,shot))proc(k,7,t)
  if(a.set[11]){recover(k,Math.max(0,k.armor+35-100),35);proc(k,11,t)}
 }
 if(d>=16&&a.set[15]){recover(k,26);proc(k,15,t)}
 if(a.set[20]){recover(k,24);proc(k,20,t)}
 a.lastKill=t;relay(t,k,true,shot)
}
// A volley may hit A, B, then A again. Cache each victim's first scalar,
// and advance linked effects only once for the whole shot.
export function hitScale(r,p,k,shot){
 const t=r.time,a=k.aug,b=p.aug,e=r.ex
 const serial=shot?.serial??k.shot,o=origin(k,shot)
 const fresh=a.shot!==serial||a.hit!==t
 if(fresh)a.scales.clear()
 else if(a.scales.has(p.id))return a.scales.get(p.id)
 const d=Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z),far=d>=16,close=d<=10
 const gap=t-a.hit,g=shot?.i??k.weapon
 const swap=fresh&&a.lastGun>=0&&a.lastGun!==3&&g!==3&&a.lastGun!==g&&g===k.weapon&&
  gap<=4&&t>=a.shift&&(a.target===p.id||a.lastKill===a.hit)
 const edge=a.set[34]&&firearm(g)&&(k.mags[g]===0||k.mags[g]===capacity(k,g)-1)
 let out=0,def=0
 if(fresh){
  const same=a.target===p.id
  const weave=a.weave>=t
  if(swap){
   // A swap requires a second damaging hit, never a weapon-switch input.
   a.shift=t+1
   if(a.families[5]>=2&&feed(k,.5,shot,a.lastGun))proc(k,46,t)
   if(a.families[5]>=3){recover(k,0,14);out+=.25;proc(k,47,t)}
   if(a.set[33]){a.slip=t+3;proc(k,33,t)}
   if(a.set[35]){out+=.30;proc(k,35,t)}
  }
  if(a.set[32]&&Math.hypot(k.vx||0,k.vz||0)>2&&t>=a.move){recover(k,8);a.move=t+2;proc(k,32,t)}
  if(weave)out+=.30
  const extend=a.set[2]&&gap<=5
  if(extend&&(!same||gap>1.65))proc(k,2,t)
  a.chain=swap&&a.set[35]||weave?3:extend||same&&gap<=1.65?a.chain+1:1
  a.lastGun=g===k.weapon?g:-1
  a.shot=serial;a.hit=t;a.target=p.id;a.weave=-1
  if(a.chain%2===0){
   if(a.set[0]){out+=.16;proc(k,0,t)}
   if(a.families[0]>=2){recover(k,0,6);proc(k,36,t)}
  }
  if(a.chain%3===0){
   if(a.set[1]&&feed(k,.35,shot))proc(k,1,t)
   if(a.set[3]){recover(k,14);proc(k,3,t)}
   if(a.set[4]){out+=.35;proc(k,4,t)}
   if(a.families[0]>=3){a.overload=t+2;proc(k,37,t)}
  }
  if(close&&a.set[9]&&t>=a.nextClose){recover(k,12);a.nextClose=t+3;proc(k,9,t)}
  if(close&&a.families[1]>=2&&t>=a.rush){
   recover(k,0,14);a.rush=t+4;proc(k,38,t)
   if(a.families[1]>=3){a.guard=t+2;proc(k,39,t)}
  }
  if(far&&a.families[2]>=2){
   if(t>=a.mark){
    a.mark=t+4;a.marked=p.id;recover(k,0,10);proc(k,40,t)
   }else if(a.families[2]>=3&&a.marked===p.id){
    out+=.24;feed(k,0,shot);proc(k,41,t)
   }
  }
  if(far&&a.set[17]&&t>=a.wind){recover(k,12);feed(k,0,shot);a.wind=t+2;proc(k,17,t)}
  if(a.set[16]&&gap>=3){out+=.25;proc(k,16,t)}
 }
 if(a.set[30]&&(g===2||g===11)){out+=.18;proc(k,30,t)}
 if(edge){out+=.25;proc(k,34,t)}
 if(close&&a.set[6]){out+=.14;proc(k,6,t)}
 if(close&&a.set[10]){out+=k.hp<50?.30:.15;proc(k,10,t)}
 if(a.set[8]&&!p.armor){out+=.18;proc(k,8,t)}
 if(far&&a.set[12]){out+=.14;proc(k,12,t)}
 if(a.set[13]&&o.y-p.y>=2){out+=.18;proc(k,13,t)}
 if(a.set[26]&&(p.id===e.owner||p.id===e.elite||p.hp<=50)){out+=.18;proc(k,26,t)}
 if(t<a.overload)out+=.22
 if(t<a.task){
  if(a.set[28])out+=.25
  if(a.families[4]>=3)out+=.20
 }
 if(t<b.slip)def+=.18
 if(t<b.guard)def+=.25
 if(t<b.ward)def+=.26
 if(far&&b.set[14]){def+=.18;proc(p,14,t)}
 if(b.set[21]&&p.hp<50){def+=.20;proc(p,21,t)}
 if(b.set[27]&&(p.id===e.owner||t<b.task)){def+=.18;proc(p,27,t)}
 if(t<b.task&&b.families[4]>=3)def+=.15
 const scale=(1+Math.min(.45,out))*(1-Math.min(.26,def))
 a.scales.set(p.id,scale)
 return scale
}
export function tickBuild(t,p,sec,pulse,supply){
 if(p.hp<=0)return
 const a=p.aug
 if(a.set[22]){
  if(a.armor>0&&!p.armor&&a.next<=t){a.renew=t+1;a.next=t+14}
  if(a.renew&&t>=a.renew){recover(p,0,32);a.renew=0;proc(p,22,t)}
 }
 if(a.families[3]>=3&&p.hp<50&&!a.clutch){
  a.clutch=true;a.ward=t+3;recover(p,0,30);proc(p,43,t)
 }
 if(a.set[23]&&p.hp<=30&&!a.sparked){a.sparked=true;recover(p,32);proc(p,23,t)}
 if(pulse&&sec>0&&sec!==a.lastPulse){
  a.lastPulse=sec
  if(t>=p.underFire+4){
   if(a.families[3]>=2&&p.armor<100){recover(p,0,4);proc(p,42,t)}
   if(a.set[18]&&p.hp<100){recover(p,5);proc(p,18,t)}
  }
  if(sec%18===0&&a.set[25]){supply(p);proc(p,25,t)}
 }
 a.armor=p.armor
}
