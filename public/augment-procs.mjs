// All effects are referee-side. No recursive damage, free arrows or
// modifiers to simulation speed. Reset transients on every deployment.
import {capacity} from './loadout.mjs'
export function prepareBuild(p){
 const set=new Uint8Array(36),families=new Uint8Array(6)
 for(const c of p.cards){
  const id=parseInt(c,36)
  set[id]=1;families[Math.floor(id/6)]++
 }
 p.aug={set,families,chain:0,target:-1,hit:-10,shot:-1,armor:p.armor,
  cue:-1,until:-1,lastGun:-1,slip:-1,move:0,sparked:false,renew:0,next:0,nextClose:0,wind:0,task:-1,weave:-1,guard:-1}
}
// Local-only feedback. One brief, non-blocking cue even on automatic fire.
function signal(a,t,id){
 if(t<a.until)return
 a.cue=id;a.until=t+1.14
}
function feed(p,rate,shot){
 const g=p.weapon
 if(!p.hp||shot&&shot.i!==g||g===3||g===12||!p.ammo[g]||p.load)return
 const cap=capacity(p),n=Math.min(p.ammo[g],cap-p.mags[g],rate?Math.ceil(cap*rate):1)
 if(n>0){p.mags[g]+=n;p.ammo[g]-=n}
}
const recover=(p,hp=0,armor=0)=>{
 if(p.hp<=0)return
 p.hp=Math.min(100,p.hp+hp)
 p.armor=Math.min(100,p.armor+armor)
}
export function taskSpeed(p){return .32*p.aug.set[24]}
export function jobProc(t,p){
 const a=p.aug
 if(a.families[4]>=2){recover(p,0,12);signal(a,t,4)}
 if(a.set[28])a.task=t+6
 if(a.set[29]){recover(p,22);feed(p,1)}
}
// In-flight arrows resolve against the firing position and shot number.
// A weapon change must never load a different magazine on impact.
function origin(k,shot){
 return shot?.from?{x:shot.from[0],y:shot.from[1]-1.5,z:shot.from[2]}:k
}
export function killProc(r,k,p,shot){
 const a=k.aug,o=origin(k,shot),d=Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z)
 if(a.set[31]&&[2,11].includes(shot?.i??k.weapon)){
  const g=k.rack[0]
  if(g>=0&&g!==12&&g!==3&&k.ammo[g]>0){
   const n=Math.min(k.ammo[g],capacity(k,g)-k.mags[g])
   if(n>0){k.mags[g]+=n;k.ammo[g]-=n}
  }
 }
 if(a.set[5])a.weave=r.time+4
 if(d<=10){
  if(a.set[7])feed(k,.30,shot)
  if(a.families[1]>=2){recover(k,0,14);signal(a,r.time,1)}
  if(a.set[11])recover(k,Math.max(0,k.armor+22-100),22)
 }
 if(d>=20&&a.set[15])recover(k,18)
 if(a.set[20])recover(k,16)
 if(a.families[4]>=3&&r.ex.owner===k.id)recover(k,24)
}
// Called per damage event. Only the first pellet of a shot can trigger a
// bonus or advance a chain. Secondary pellets against the same target keep
// that shot's scalar, including the attacker's first-hit bonus.
export function hitScale(r,p,k,shot){
 const t=r.time,a=k.aug,b=p.aug,e=r.ex
 const serial=shot?.serial??k.shot,o=origin(k,shot)
 if(a.shot===serial&&a.target===p.id&&a.hit===t)return a.scale
 const d=Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z),far=d>=20,close=d<=10
 const fresh=a.shot!==serial||a.hit!==t
 const gap=t-a.hit,opener=gap>=3
 const g=shot?.i??k.weapon
 const swap=fresh&&a.lastGun!==g&&gap<=4&&a.target===p.id
 if(fresh){
  a.lastGun=g
  if(swap&&a.families[5]>=2)recover(k,0,8)
  if(swap&&a.set[33])a.slip=t+3
  if(a.set[32]&&Math.hypot(k.vx||0,k.vz||0)>2&&t>=a.move){recover(k,4);a.move=t+2}
  a.chain=swap&&a.set[35]?4:a.weave>=t?3:a.target===p.id&&gap<=(a.set[2]?4:1.65)?a.chain+1:1
  a.weave=-1
  if(a.chain%2===0&&a.families[0]>=2)recover(k,0,4)
  if(a.chain%3===0){
   if(a.set[1])feed(k,.2,shot)
   if(a.set[3])recover(k,10)
  }
  if(close&&a.set[9]&&t>=a.nextClose){recover(k,7);a.nextClose=t+3}
  if(far&&a.families[2]>=2&&opener){recover(k,0,7);signal(a,t,2)}
  if(far&&a.set[17]&&t>=a.wind){feed(k,0,shot);a.wind=t+2}
 }
 a.shot=serial;a.hit=t;a.target=p.id
 let out=0,def=0
 if(swap&&a.families[5]>=2)signal(a,t,5)
 if(a.chain%4===0&&a.families[0]>=3)signal(a,t,0)
 if(swap&&a.families[5]>=3)out+=.14
 if(a.set[30]&&(g===2||g===11))out+=.10
 if(a.set[34]&&g!==3&&g!==12&&k.mags[g]===0)out+=.2
 if(t<b.slip)def+=.09
 if(a.set[0]&&a.chain===2)out+=.08
 if(a.set[4]&&a.chain%4===0)out+=.28
 if(a.families[0]>=3&&a.chain%4===0)out+=.15
 if(close){
  if(a.set[6])out+=.07
  if(a.set[10]&&k.hp<50)out+=.22
  if(b.families[1]>=3&&t>=b.guard){def+=.16;b.guard=t+4}
 }
 if(a.set[8]&&!p.armor)out+=.10
 if(far){
  if(a.set[12])out+=.07
  if(a.families[2]>=3&&a.chain===2)out+=.13
  if(b.set[14])def+=.10
 }
 if(a.set[13]&&o.y-p.y>=2)out+=.09
 if(a.set[16]&&opener)out+=.16
 if(b.set[21]&&p.hp<50)def+=.12
 if(a.set[26]&&(p.id===e.owner||p.id===e.elite))out+=.12
 if(b.set[27]&&p.id===e.owner)def+=.10
 if(t<a.task)out+=.15
 a.scale=(1+Math.min(.45,out))*(1-Math.min(.26,def))
 return a.scale
}
export function tickBuild(t,p,sec,pulse,supply){
 const a=p.aug
 if(a.set[22]){
  if(a.armor>0&&!p.armor&&a.next<=t){a.renew=t+2;a.next=t+18}
  if(a.renew&&t>=a.renew){recover(p,0,22);a.renew=0;signal(a,t,6)}
 }
 if(a.set[23]&&p.hp<=30&&!a.sparked){a.sparked=true;recover(p,20);signal(a,t,7)}
 if(pulse){
  if(t-p.underFire>=6){
   if(a.families[3]>=2&&p.hp===100)recover(p,0,2)
   else if(a.set[18])recover(p,3)
  }
  if(a.families[3]>=3&&p.hp<35&&p.armor>=4){p.armor-=4;recover(p,6);signal(a,t,3)}
  if(sec%28===0&&a.set[25])supply(p)
 }
 a.armor=p.armor
}
