// Regression sweep in the actual 30 Hz drill, including every legal combination.
import assert from 'node:assert/strict'
import {guns,dir,rng,eyePoint} from '../public/world.mjs'
import {supplies,transfer,ballisticRay,shotSpread,applyDamage} from '../public/arsenal.mjs'
import {bowId,fullDraw} from '../public/archery.mjs'
import {installDeck,createRange} from '../public/range.mjs'
import {attachments,slots,freshLoadout,fit,magazine,discard,reloadTime,mask,arrange,quickSlots,bagCap,reserve,part} from '../public/loadout.mjs'

installDeck()
const seed=rng(71703),reports=[],range=createRange(e=>reports.push(e),seed),p=range.player
let seq=0
const tick=(n,keys={})=>{
 for(let j=0;j<n;j++)range.step({x:0,z:0,yaw:0,pitch:0,fire:false,ads:false,...keys,seq:++seq})
}
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
const bounds=(p,draw=fullDraw)=>{
 const radius=shotSpread(p,draw),f=dir(p.yaw,p.pitch)
 let energy=0
 for(let j=0;j<96;j++){
  const r=ballisticRay(p,seed,draw)
  close(Math.hypot(...r),1)
  const slope=Math.sqrt(Math.max(0,1/r.reduce((a,v,i)=>a+v*f[i],0)**2-1))
  assert(slope<=radius+1e-7)
  energy+=slope**2
 }
 if(radius>0)close(energy/(96*radius**2),.5,.17)
 return radius
}
let accepted=0,rejected=0,configs=0,shots=0
close(reloadTime(6,0),3.25)
close(reloadTime(7,0),5.05)
for(const [i,g] of guns.entries()){
 range.select(i)
 assert.equal(p.weapon,i)
 for(const t of attachments){
  const ok=t.allow.includes(i),before=mask(p)
  assert.equal(range.mount(t.id),ok)
  const k={...freshLoadout(),weapon:i}
  k.owned[i]=true;k.bag=[t.id]
  const old=structuredClone(k)
  assert.equal(fit(k,i,t.id,false),ok?'ok':'incompatible')
  if(!ok){
   assert.deepEqual(k,old);assert.equal(mask(p),before);rejected++;continue
  }
  accepted++
  assert.equal(mask(k),mask(p));assert.equal(mask(p),t.bit)
  assert.equal(fit(k,i,t.id,true),'ok');assert.deepEqual(k,old)
  assert(range.mount(t.id));assert.equal(mask(p),before)
 }
 const all=slots.reduce((sets,slot)=>sets.flatMap(xs=>[xs,...attachments.filter(a=>a.allow.includes(i)&&(slot&a.bit)).map(a=>xs.concat(a))]),[[]])
 for(const parts of all){
  configs++;range.reset()
  const k={...freshLoadout(),weapon:i}
  k.owned[i]=true;k.bag=parts.map(t=>t.id)
  for(const t of parts){assert(range.mount(t.id));assert.equal(fit(k,i,t.id,false),'ok')}
  assert.equal(mask(k),mask(p))
  const capacity=magazine(i,mask(p))
  assert.equal(p.mags[i],capacity)
  tick(10)
  const hip=bounds(p)
  close(hip,g.spread*(i===bowId?1:g.pellets?1.22:1.52))
  tick(16,{ads:true})
  const still=bounds(p)
  close(still,g.ads*(mask(p)&2?.79:mask(p)&64?.87:1))
  if(i!==3){
   assert(hip>still)
   // No hip accuracy bonus can leak into ADS when handling attachments.
   let previous=hip
   for(const fraction of [.1,.35,.5,.7,.95,1]){
    const radius=shotSpread({...p,sight:fraction})
    assert(radius<=previous+1e-8)
    previous=radius
   }
   close(previous,still)
   const posture=fields=>shotSpread({...p,...fields})
   assert(posture({crouch:1})<still)
   assert(posture({heat:1})>still)
   assert(posture({lift:1,crouch:1})>still)
   assert(posture({moveCone:1})>posture({moveCone:.43}))
   for(const pitch of [-1.49,1.49])bounds({...p,pitch,moveCone:.8,crouch:.82,yaw:.7})
  }
  const cmd={ads:true,fire:true}
  reports.length=0
  if(i===bowId){tick(fullDraw,cmd);tick(1,{ads:true,loose:true})}
  else tick(1,cmd)
  assert.equal(reports.filter(e=>e.event==='shot').length,1)
  shots++
  const event=reports.find(e=>e.event==='shot')
  assert.equal(event.i,i);assert.equal(event.bits,mask(k))
  if(i!==3){
   assert.equal(p.mags[i],capacity-1)
   if(i!==bowId){
    range.reload();close(p.load,reloadTime(i,mask(k)))
    tick(Math.ceil(p.load*30)+1)
    assert.equal(p.mags[i],capacity)
   }
   k.mags[i]=p.mags[i]
   const pack=discard(k,'weapon',i).contents
   assert.equal(pack.rounds[i],p.mags[i])
   assert.deepEqual(pack.parts.sort(),parts.map(t=>t.id).sort())
  }
  for(const t of parts)assert(range.mount(t.id))
 }
}
{
 const k=freshLoadout()
 k.weapon=4;k.owned[4]=true;k.med=k.plates=k.ammo[4]=0
 const contents={gun:6,parts:[9],med:1,plates:2,rounds:guns.map(()=>10)}
 const box={t:5,contents}
 const refill=supplies(k,box,'restock')
 assert.deepEqual(refill.parts,[]);assert.equal(refill.gun,-1)
 assert(transfer(k,box,refill))
 assert.equal(k.med,1);assert.equal(k.plates,2);assert.equal(k.ammo[4],10)
 assert.equal(contents.rounds[6],10);assert.equal(contents.gun,6)
 assert.deepEqual(contents.parts,[9]);assert.equal(supplies(k,box,'restock'),null)
 k.bag=Array(bagCap).fill(9);k.mods[4]=1
 assert.equal(supplies(k,box,'p9'),null)
 k.mods[4]=0;transfer(k,box,supplies(k,box,'p9'));assert.equal(k.mods[4],2)
}
range.select(6)
for(const side of [-1,1]){
 range.reset();tick(16,{peek:side,crouch:true,ads:true,run:true})
 close(p.peek,side);close(eyePoint(p).x-p.x,.398*side)
 tick(14,{peek:-side,crouch:true});close(p.peek,-side)
 tick(10);close(p.peek,0)
}
tick(16,{ads:true})
const steady=shotSpread(p)
tick(1,{ads:true,jump:true})
let apex=false,hang=0
while(p.y>range.targets[0].y+.001&&hang++<40){
 if(Math.abs(p.vy)<.25)apex=true
 assert(shotSpread(p)>steady*10)
 tick(1,{ads:true})
}
assert(apex&&hang>=19&&hang<=22)
assert(shotSpread(p)>steady)
tick(4,{ads:true});assert(shotSpread(p)>steady)
tick(2,{ads:true});close(shotSpread(p),steady)
for(const armor of [0,25,50,100])for(const g of guns){
 const u={hp:100,armor}
 const d=applyDamage(u,Math.round(g.damage*g.head))
 assert.equal(d.amount,100+armor-u.hp-u.armor)
 assert.equal(d.armored,armor>u.armor)
 assert.equal(d.kill,u.hp===0)
 assert.equal(d.shield,armor>0&&!u.armor)
}
const layered={hp:100,armor:10}
assert.equal(applyDamage(layered,4,false).armored,false)
const chip=applyDamage(layered,4)
assert(chip.armored&&!chip.shield)
const broken=applyDamage(layered,15)
assert(broken.armored&&broken.shield)
assert.equal(applyDamage(layered,8).armored,false)
// Exercise every legal weapon pair with empty, identical, exchangeable
// and incompatible receiver parts. No payload can lose a round or a part.
let moves=0
for(const t of attachments)for(const i of t.allow)for(const j of t.allow){
 if(i===j)continue
 for(const b of [null,...attachments.filter(v=>v.slot===t.slot&&v.allow.includes(j))]){
  for(const full of [true,false]){
   const k=freshLoadout()
   k.owned[i]=k.owned[j]=true
   k.mods[i]=t.bit;k.mods[j]=b?.bit||0
   k.mags[i]=magazine(i,t.bit);k.mags[j]=magazine(j,k.mods[j])
   if(full)k.bag=Array(bagCap).fill(8)
   const old=structuredClone(k)
   const move={i,j,t:t.id,kind:'mounted',other:k.mods[j]}
   assert.equal(arrange(k,{...move,other:-1}),'changed');assert.deepEqual(k,old)
   const result=arrange(k,move)
   if(t===b||full&&b&&!b.allow.includes(i)){
    assert.equal(result,t===b?'changed':'full');assert.deepEqual(k,old);continue
   }
   assert.equal(result,'ok')
   assert.equal(k.mods[j],t.bit)
   assert.equal(k.mods[i],b?.allow.includes(i)?b.bit:0)
   for(const id of [i,j])assert.equal(k.mags[id]+k.ammo[id],old.mags[id])
   const items=h=>h.bag.concat(attachments.filter(a=>[i,j].some(id=>a.bit&h.mods[id])).map(a=>a.id)).sort()
   assert.deepEqual(items(k),items(old));moves++
  }
 }
}
{
 const k=freshLoadout()
 k.bag=[11,10,23,8,21];k.owned[0]=k.owned[4]=true
 assert.equal(arrange(k,{kind:'primary',i:4,j:0}),'ok');assert.deepEqual(quickSlots(k).slice(0,2),[4,0])
 assert.equal(arrange(k,{kind:'bag',i:4,j:1,t:21,other:10}),'ok');assert.deepEqual(k.bag,[11,21,10,23,8])
 assert.equal(arrange(k,{kind:'sort'}),'ok');assert.deepEqual(k.bag,[8,21,10,11,23])
 k.mods[0]=part(11).bit;k.mags[0]=magazine(0,k.mods[0]);k.ammo[0]=reserve[0]
 const old=structuredClone(k)
 assert.equal(arrange(k,{kind:'mounted',t:11,i:0,j:4,other:0}),'reserve')
 assert(!discard(k,'mounted',0,11));assert.deepEqual(k,old)
 k.ammo[0]=0;assert.deepEqual(discard(k,'mounted',0,11).contents.parts,[11])
 assert.equal(k.ammo[0]+k.mags[0],old.mags[0])
}
console.log('PASS',moves,'part transfers')
console.log('PASS',guns.length,'loadouts',accepted,'accepted',rejected,'rejected',configs,'legal sets',shots,'reports')
