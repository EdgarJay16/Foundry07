// Dev.cmd node tools/armory-balance.mjs
// Runs the shared 30 Hz trigger and collision geometry with seeded dispersion.
import assert from 'node:assert/strict'
import {bowId,bowStep,fullDraw,nockTime} from '../public/archery.mjs'
import {guns,rng,clamp} from '../public/world.mjs'
import {quickSlots,has,mask,part,slots,freshLoadout,discard,fit,magazine,reloadTime,attachments,weaponTypes,gunFor,firearms,atlasRow,sightRate,recoil} from '../public/loadout.mjs'
import {lootFor} from '../public/distribution.mjs'
import {characterHit,ballisticRay,cycleDelay,decayDelay,fallen,transfer,supplies,cone} from '../public/arsenal.mjs'

const fresh=()=>({...freshLoadout(),x:0,y:0,z:0,hp:100,armor:0,weapon:3})
const give=(p,t)=>{const l={t},add=supplies(p,l);assert(add);transfer(p,l,add)}
const ready=fresh()
assert.deepEqual(quickSlots(ready),[-1,-1,2,3])
give(ready,24);give(ready,25)
assert.deepEqual(quickSlots(ready),[9,10,2,3])
assert(!supplies(ready,{t:6}))
assert.equal(ready.ammo[10],12)
discard(ready,'weapon',9)
assert.deepEqual(quickSlots(ready),[-1,10,2,3])
give(ready,0)
assert.deepEqual(quickSlots(ready),[0,10,2,3])
discard(ready,'weapon',0);discard(ready,'weapon',10)
give(ready,25);give(ready,24)
assert.deepEqual(quickSlots(ready),[10,9,2,3])
give(ready,15)
assert.deepEqual(quickSlots(JSON.parse(JSON.stringify(ready))),[10,9,2,3])
assert(!part(24)&&!part(25))
assert.equal(guns.length,13)
assert(!supplies(ready,{t:26}),'R-6 must compete with P-12 for one sidearm slot')
ready.weapon=2
give(ready,8);give(ready,13)
assert.equal(ready.mods[2],33)
const pistolPack=discard(ready,'weapon',2)
assert.deepEqual(pistolPack.contents.parts,[8,13])
give(ready,26)
assert.equal(ready.mags[11],6)
assert.deepEqual(quickSlots(ready),[10,9,11,3])
assert(!supplies(ready,pistolPack,'g2'))
assert(!supplies(ready,{t:15}))
assert.equal(fallen(ready).contents.extra.includes(11),true)
for(const a of attachments)assert.equal(fit(ready,11,a.id,false),'incompatible')
discard(ready,'weapon',11);transfer(ready,pistolPack,supplies(ready,pistolPack,'g2'))
assert.deepEqual(quickSlots(ready),[10,9,2,3])
let checks=0,layouts=0
for(let seed=142;seed<242;seed++){
 const valid=new Set(lootFor(seed).filter(p=>!p.inactive).map(p=>p.t))
 for(const t of weaponTypes)if(t>=0)assert(valid.has(t),'missing gun '+t)
 layouts++
}
for(let i of firearms){
 const t=weaponTypes[i],g=guns[i],p=fresh()
 assert.equal(gunFor(t),i);assert.equal(atlasRow(t),i)
 give(p,t)
 assert.equal(p.mags[i],g.mag);assert.equal(p.mods[i],0)
 const ammo=p.mags[i]+p.ammo[i]
 for(const a of attachments){
  assert.equal(atlasRow(a.id),guns.length+attachments.indexOf(a))
  const wasEmpty=!(mask(p,i)&slots[a.slot])
  give(p,a.id)
  const allowed=a.allow.includes(i)
  if(wasEmpty&&allowed){
   assert(mask(p,i)&a.bit);assert(!p.bag.includes(a.id))
   assert.equal(fit(p,i,a.id,true),'ok')
  }else assert(p.bag.includes(a.id))
  assert.equal(fit(p,i,a.id,false),allowed?'ok':'incompatible')
  if(allowed)assert(mask(p,i)&a.bit)
  assert(p.mags[i]<=magazine(i,mask(p,i)))
  assert.equal(p.mags[i]+p.ammo[i],ammo)
  assert([recoil,sightRate,magazine].every(f=>f(i,mask(p,i))>0))
  assert(i===12?reloadTime(i,mask(p,i))===0:reloadTime(i,mask(p,i))>0)
  checks++
 }
 const pack=fallen(p),other=fresh()
 transfer(other,pack,supplies(other,pack))
 assert(has(other,i))
 for(const slot of slots){
  const fitted=mask(other,i)&slot
  assert.equal(!!fitted,attachments.some(a=>a.allow.includes(i)&&a.bit&slot))
  assert.equal(fitted&(fitted-1),0)
 }
 for(const a of attachments){
  assert.equal(+!!(mask(other,i)&a.bit)+other.bag.filter(t=>t===a.id).length,1)
 }
 assert.equal(other.ammo[i]+other.mags[i]+pack.contents.rounds[i],ammo)
 const drop=discard(other,'weapon',i)
 assert(drop&&!has(other,i)&&drop.contents.gun===i)
}

function cadence(i){
 let cd=0,count=0
 if(i===bowId){
  const archer={},period=Math.ceil(nockTime*30)+fullDraw
  for(let tick=0;tick<2400;tick++){
   cd=decayDelay(cd,false)
   const loose=archer.drawTicks===fullDraw
   if(!bowStep(archer,{fire:!loose,loose,seq:tick},cd<=0))continue
   assert.equal(tick,fullDraw+period*count,'bow must nock before drawing')
   cd=cycleDelay(cd,i);count++
  }
  assert.ok(count>0)
  return count
 }
 for(let tick=0;tick<2400;tick++){
  cd=decayDelay(cd,true)
  if(cd>0)continue
  assert(Math.abs(tick/30-guns[i].delay*count)<=1/30+.001,guns[i].name+' trigger drift')
  cd=cycleDelay(cd,i);count++
 }
 return count
}
const interval=i=>i===bowId?(Math.ceil(nockTime*30)+fullDraw)/30:guns[i].delay
function spreadTest(i,d){
 const g=guns[i],random=rng(707*i+d),target={x:0,z:-d,y:0,yaw:0}
 const p={weapon:i,mods:[],yaw:0,pitch:0,sight:1,speed:0,vy:0,heat:0}
 const count=160,rounds=[]
 for(let trial=0;trial<count;trial++){
  let damage=0,shots=0
  p.heat=0
  while(damage<175&&shots<g.mag){
   let points=0
   for(let j=0;j<(g.pellets||1);j++){
    const hit=characterHit([0,1.22,0],ballisticRay(p,random),target,g.range)
    if(!hit)continue
    const start=g.pellets?.2:.42
    const falloff=g.falloff*clamp((hit.d/g.range-start)/(1-start),0,1)
    points+=g.damage*(hit.head?g.head:1)*(1-falloff)
   }
   damage+=Math.round(points)
   p.heat=Math.max(0,Math.min(1,p.heat+g.heat)-1.49*interval(i))
   shots++
  }
  if(damage>=175)rounds.push((shots-1)*interval(i))
 }
 rounds.sort((a,b)=>a-b)
 const pct=100*rounds.length/count
 return {pct,ttk:rounds.length?Math.round(rounds[rounds.length>>1]*1000):null}
}
const rows=[]
for(let [i,g] of guns.entries()){
 const shots=cadence(i)
 if(i===3)continue
 assert(cone(i,1,0,false,0)<cone(i,0,0,false,0))
 assert(cone(i,1,1,true,1)>cone(i,1,0,false,0))
 const short=spreadTest(i,3)
 assert(short.pct>=98,g.name+' missed too often at 3m')
 const record={gun:g.name,rpm:Math.round(60/interval(i)),shots}
 for(const d of [3,8,20,45,75]){
  if(d>g.range)continue
  const {pct,ttk}=spreadTest(i,d)
  record[d+'m']=ttk==null?'—':ttk+'ms / '+Math.round(pct)+'%'
 }
 rows.push(record)
}
console.table(rows)
console.log({checks,layouts,description:'Median body TTK / fraction finishing 175 HP within one magazine. Fixed aim, no recoil displacement.'})
