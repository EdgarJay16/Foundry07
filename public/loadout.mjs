export {armorCap} from './support.mjs'
import {suppliesKit} from './support.mjs'
import {guns} from './world.mjs'
export const reserve=[60,192,75,0,140,36,30,216,144,100,24,36,0],medCap=3,bagCap=10
export const sidearms=[2,11],isSidearm=i=>sidearms.includes(i)
export const gunSlots=guns.map((_,i)=>i),primaries=gunSlots.filter(i=>!isSidearm(i)&&i!==3)
export const firearms=primaries.concat(sidearms)
const gripFed=primaries.filter(i=>i!==12),magazineFed=gripFed.filter(i=>i!==10)
const brakeScale=.84,foregripScale=.88,angledScale=.82
const reduction=scale=>'−'+Math.round(100*(1-scale))+'%'
export const attachments=[
 {id:8,bit:1,slot:0,key:'Reflex',name:['反射瞄具','Reflex sight'],hint:['1.7 倍 · 加快开镜','1.7× · faster ADS'],allow:[...primaries,2]},
 {id:9,bit:2,slot:0,key:'Scope',name:['中距瞄准镜','4× optic'],hint:['4 倍 · 提升精度','4× · tighter ADS'],allow:[0,4,6,7,9,12]},
 {id:10,bit:4,slot:1,key:'Brake',name:['制退器','Muzzle brake'],hint:['垂直与水平后坐 '+reduction(brakeScale),'Vertical and horizontal recoil '+reduction(brakeScale)],allow:magazineFed},
 {id:11,bit:8,slot:2,key:'Extension',name:['扩容弹匣','Extended mag'],hint:['增加容量 · 需换弹','Larger capacity · reload'],allow:magazineFed.filter(i=>i!==7)},
 {id:12,bit:16,slot:3,key:'Stop',name:['战术握把','Foregrip'],hint:['垂直后坐 '+reduction(foregripScale)+' · 移动散布 −20%','Vertical recoil '+reduction(foregripScale)+' · moving spread −20%'],allow:gripFed},
 {id:13,bit:32,slot:1,key:'Can',name:['消音器','Suppressor'],hint:['降低枪声和枪口焰','Lower report and flash'],allow:[0,1,2,4,6,8,9]},
 {id:21,bit:64,slot:0,key:'Prism',name:['棱镜瞄具','Prism sight'],hint:['2.5 倍 · 提升精度','2.5× · tighter ADS'],allow:primaries},
 {id:22,bit:128,slot:3,key:'Angle',name:['斜角握把','Angled grip'],hint:['水平后坐 '+reduction(angledScale)+' · 开镜提速 17%','Horizontal recoil '+reduction(angledScale)+' · 17% faster ADS'],allow:gripFed},
 {id:23,bit:256,slot:2,key:'Quick',name:['快拔弹匣','Quick mag'],hint:['换弹时间 −22%','Reload time −22%'],allow:magazineFed}
]
export const slots=attachments.reduce((a,p)=>{a[p.slot]|=p.bit;return a},[0,0,0,0])
const lookup=new Map(attachments.map(a=>[a.id,a]))
export const part=t=>lookup.get(t)
export const weaponTypes=[0,1,15,-1,6,7,18,19,20,24,25,26,27]
export const gunFor=t=>t===-1?-1:weaponTypes.indexOf(t)
export const atlasRow=t=>gunFor(t)>=0?gunFor(t):guns.length+attachments.indexOf(part(t))
export const has=(p,i)=>gunSlots.includes(i)&&(i===3||!!(p.owned?p.owned[i]:(p.mags[i]||p.ammo[i])))
export function quickSlots(p){
 // Retain the hand a player assigned, including an empty first slot. Older
 // snapshots and scripted opponents can have owned weapons without a rack.
 const slots=[-1,-1,sidearms.find(i=>has(p,i))??2,3]
 for(let n=0;n<2;n++){
  const i=p.rack?.[n]
  if(primaries.includes(i)&&has(p,i)&&!slots.includes(i))slots[n]=i
 }
 for(const i of primaries){
  const n=slots.indexOf(-1)
  if(n<0)break
  if(has(p,i)&&!slots.includes(i))slots[n]=i
 }
 return slots
}
export const fullRack=p=>primaries.filter(i=>has(p,i)).length>=2
export const slotFull=(p,i)=>isSidearm(i)?sidearms.some(g=>has(p,g)):fullRack(p)
export const mask=(p,i=p.weapon)=>p.mods?.[i]||0
export const magazine=(i,bits=0)=>guns[i].mag+((bits&8)?[6,12,0,0,12,3,3,0,10,8,0,0,0][i]:0)
export const magnification=(i,bits)=>bits&2?4:bits&64?2.5:bits&1?1.7:guns[i].zoom
// Fraction of the iron-sight swing retained by each optic, before FOV scaling.
export const sightSway=bits=>bits&2?.40:bits&64?.50:bits&1?.60:1
export const sightRate=(i,bits)=>[5.3,7.6,8.9,9,6.2,5.6,4.15,4.62,8.35,5.52,6.74,7.72,4.9][i]*(bits&1?1.22:bits&2?.87:1)*(bits&128?1.17:1)
export const reloadTime=(i,bits)=>guns[i].load*(bits&256?.78:1)
// Apply the muzzle device to both axes. Grips share one slot and affect
// only their own axis. The loadout preview uses the same multipliers.
export function recoilScale(bits=0){
 const brake=bits&4?brakeScale:1
 return {vertical:brake*(bits&16?foregripScale:1),horizontal:brake*(bits&128?angledScale:1)}
}
export const recoil=(i,bits)=>guns[i].kick*recoilScale(bits).vertical
const meleeSounds=['blade','katana','pan','hammer']
export const gunSound=(i,bits,skin=0)=>i===3?meleeSounds[skin]||'blade':bits&32?'quiet':guns[i].id
export const capacity=(p,i=p.weapon)=>magazine(i,mask(p,i))
export function freshLoadout(){
 return {owned:guns.map((_,i)=>i===3),rack:[-1,-1],mods:guns.map(()=>0),bag:[],wraps:0,plates:0,heavyPlates:0,mags:guns.map((_,i)=>+(i===3)),ammo:guns.map(()=>0),med:0}
}
// Move a part atomically, returning any displaced part to the same backpack slot.
// Removal of a loaded extension is rejected if its overflow cannot be carried.
export function fit(p,i,t,remove){
 if(!Number.isInteger(i)||!Number.isInteger(t)||!has(p,i))return 'weapon'
 const a=part(t)
 if(!a?.allow.includes(i))return 'incompatible'
 const old=mask(p,i),j=p.bag.indexOf(t),other=old&slots[a.slot]
 if(remove?!(old&a.bit):j<0||other===a.bit)return 'missing'
 if(remove&&p.bag.length>=bagCap)return 'full'
 const bits=(old&~slots[a.slot])|(remove?0:a.bit)
 const overflow=Math.max(0,p.mags[i]-magazine(i,bits))
 if(p.ammo[i]+overflow>reserve[i])return 'reserve'
 if(remove)p.bag.push(t)
 else if(other)p.bag[j]=attachments.find(k=>k.bit===other).id
 else p.bag.splice(j,1)
 p.mags[i]-=overflow;p.ammo[i]+=overflow;p.mods[i]=bits
 return 'ok'
}
// A pickup can go straight to a weapon. Simulate the displacement first so
// full bags and magazine overflow never consume an item on failure.
export function mountPlan(p,i,t){
 const draft={owned:p.owned,bag:[...p.bag,t],mags:p.mags.slice(),ammo:p.ammo.slice(),mods:p.mods.slice()}
 const result=fit(draft,i,t,false)
 if(result!=='ok')return {result}
 if(draft.bag.length>bagCap)return {result:'full'}
 return {result:'ok',draft}
}
// Only exchange objects that the original drag still refers to. Build a
// complete replacement before committing so that a full reserve on the
// second gun cannot leave the first gun with a partially removed magazine.
export function arrange(p,m){
 const {i,j,kind}=m
 if(kind==='primary'){
  const rack=quickSlots(p).slice(0,2)
  if(!primaries.includes(i)||!rack.includes(i)||!rack.includes(j)||i===j)return 'changed'
  p.rack=rack.reverse()
  return 'ok'
 }
 if(kind==='bag'){
  if(!Number.isInteger(i)||!Number.isInteger(j)||i===j||i<0||j<0||
     i>=p.bag.length||j>=p.bag.length||p.bag[i]!==m.t||p.bag[j]!==m.other)return 'changed'
  const [item]=p.bag.splice(i,1)
  p.bag.splice(j,0,item)
  return 'ok'
 }
 if(kind==='sort'){
  p.bag.sort((a,b)=>part(a).slot-part(b).slot||a-b)
  return 'ok'
 }
 if(kind!=='mounted')return 'invalid'
 const a=part(m.t)
 if(i===j||!a?.allow.includes(i)||!a.allow.includes(j)||!has(p,i)||!has(p,j))return 'incompatible'
 const slot=slots[a.slot],before=mask(p,i),after=mask(p,j),back=after&slot
 if((before&slot)!==a.bit||back!==m.other||back===a.bit)return 'changed'
 const other=attachments.find(k=>k.bit===back)
 const toBag=other&&!other.allow.includes(i)
 if(toBag&&p.bag.length>=bagCap)return 'full'
 const updates=[[i,(before&~slot)|(toBag?0:back)],[j,(after&~slot)|a.bit]]
 for(const [gun,bits] of updates){
  const extra=Math.max(0,p.mags[gun]-magazine(gun,bits))
  if(p.ammo[gun]+extra>reserve[gun])return 'reserve'
 }
 if(toBag)p.bag.push(other.id)
 for(const [gun,bits] of updates){
  const extra=Math.max(0,p.mags[gun]-magazine(gun,bits))
  p.mods[gun]=bits;p.ammo[gun]+=extra;p.mags[gun]-=extra
 }
 return 'ok'
}
export function newPack(p){
 return {x:p.x,y:p.y,z:p.z,t:5,contents:{gun:-1,rounds:guns.map(()=>0),med:0,parts:[],wraps:0,plates:0,heavyPlates:0}}
}
export function discard(p,kind,i,t){
 if(!Number.isInteger(i))return
 const pack=newPack(p),c=pack.contents
 if(kind==='weapon'&&firearms.includes(i)&&has(p,i)){
  c.gun=i;c.rounds[i]=p.ammo[i]+p.mags[i]
  for(const a of attachments)if(mask(p,i)&a.bit)c.parts.push(a.id)
  if(primaries.includes(i))p.rack=quickSlots(p).slice(0,2).map(k=>k===i?-1:k)
  p.ammo[i]=p.mags[i]=p.mods[i]=0;p.owned[i]=false
 }else if(kind==='mounted'){
  const a=part(t)
  if(!a?.allow.includes(i)||!has(p,i)||!(mask(p,i)&a.bit))return
  const bits=mask(p,i)&~a.bit,extra=Math.max(0,p.mags[i]-magazine(i,bits))
  if(p.ammo[i]+extra>reserve[i])return
  p.mods[i]=bits;p.ammo[i]+=extra;p.mags[i]-=extra
  c.parts.push(t)
 }else if(kind==='part'&&p.bag.includes(i)){
  c.parts.push(i);p.bag.splice(p.bag.indexOf(i),1)
 }else if(suppliesKit.some(a=>a.key===kind||a.type===kind)){
  const k=suppliesKit.find(a=>a.key===kind||a.type===kind).key
  if(!p[k])return
  c[k]=1;p[k]--
 }
 else if(kind==='ammo'&&has(p,i)&&p.ammo[i]>0){
  c.rounds[i]=Math.min(guns[i].mag,p.ammo[i]);p.ammo[i]-=c.rounds[i]
 }else return
 return pack
}
