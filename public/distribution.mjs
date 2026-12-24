// Stable world indices, per-round contents. All peers run the same integer RNG.
// Spatial stratification keeps a cold start viable in each of the 18 sectors.
import {school,levelOf,train} from './arena.mjs'
import {loot,rng} from './world.mjs'
import {attachments,weaponTypes,primaries,slots} from './loadout.mjs'

const cache=new Map()
function shuffle(items,r){
 for(let i=items.length-1;i>0;i--){
  const j=Math.floor(r()*(i+1))
  ;[items[i],items[j]]=[items[j],items[i]]
 }
 return items
}
function deck(types,r){
 const stack=[]
 return ()=>{if(!stack.length)stack.push(...shuffle(types.slice(),r));return stack.pop()}
}
export function duelStarts(seed){
 const random=rng((seed^0x9e3779b9)>>>0)
 const first=random()<.5?1:0
 return [first,1-first].map(side=>({side,roof:random()<.5,lane:Math.floor(random()*3)-1}))
}
function railLoot(seed,random){
 const layout=loot.map((l,i)=>i<24?{...l,inactive:true}:l)
 // Identical selection on both ends, independently shuffled rack positions.
 // A single sidearm may occupy the fourth stand. Both ends draw the
 // same receiver and the revolver never inherits a rifle attachment.
 const selection=shuffle([...primaries],random).slice(0,4)
 if(random()<.36)selection[3]=random()<.5?2:11
 const kits=selection.map(g=>{
  let bits=0
  for(const slot of slots){
   const choices=attachments.filter(a=>a.bit&slot&&a.allow.includes(g))
   if(choices.length)bits|=choices[Math.floor(random()*choices.length)].bit
  }
  return {t:weaponTypes[g],kit:bits}
 })
 for(const {side,roof} of duelStarts(seed)){
  const start=(side*2+Number(roof))*6
  const rack=shuffle([...kits],random)
  for(let i=0;i<6;i++)Object.assign(layout[start+i],{inactive:false},rack[i]||{t:2})
 }
 return layout
}
const sectors=new Map()
let anchors
function indexSectors(){
 anchors=loot
 sectors.clear()
 cache.clear()
for(let j=0;j<loot.length;j++){
 const {x,y,z}=loot[j],k=school?levelOf(y)*3+(x<-6?0:x>6?2:1):Math.floor((x+150)/50)+(z<-32?0:z<32?8:16)
 if(!sectors.has(k))sectors.set(k,[])
 sectors.get(k).push(j)
}
}
// Redistribute the seeded deck, preserving all weapons, anchor counts and meds.
// Common ammo replenishes any carried weapon. Pair some crates with an approach
// to a gun, rather than spawning them in a separate corner of the sector.
const lanes=[[0,6,9],[4,7,9],[1,2,5,8,10,11]]
const routeCost=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2+64*(a.y-b.y)**2
function stockFoundry(layout,r){
 const points=[],ammo=[],open=[]
 for(const l of layout){
  if(l.inactive)open.push(l)
  else if(l.t===2)ammo.push(l)
  else if(weaponTypes.includes(l.t))points.push(l)
 }
 const pool=points.map(l=>l.t),placed=new Map()
 for(const spot of shuffle(points,r)){
  const band=lanes[spot.z < -32?0:spot.z < 32?1:2]
  let best=-Infinity,index=0
  for(let i=0;i<pool.length;i++){
   const t=pool[i],near=placed.get(t)
   const score=r()+(band.includes(weaponTypes.indexOf(t))?.055:0)-
    (near?.some(v=>routeCost(v,spot)<196)?1.8:0)
   if(score>best){index=i;best=score}
  }
  spot.t=pool[index];pool[index]=pool.at(-1);pool.pop()
  if(!placed.has(spot.t))placed.set(spot.t,[])
  placed.get(spot.t).push(spot)
 }
 for(const crate of ammo){
  if(r()<.2||points.some(l=>routeCost(l,crate)<100))continue
  let slot=-1,score=0
  for(let i=0;i<open.length;i++){
   const candidate=open[i]
   if(Math.abs(candidate.z-crate.z)>26||Math.abs(candidate.x-crate.x)>26)continue
   const adjacent=points.filter(l=>routeCost(l,candidate)<121)
   if(!adjacent.length)continue
   const value=adjacent.length+r()-Number(ammo.some(a=>a!==crate&&routeCost(a,candidate)<100))
   if(value>score){score=value;slot=i}
  }
  if(slot<0)continue
  const target=open[slot]
  target.t=2;target.inactive=false
  crate.inactive=true;open[slot]=open.at(-1);open.pop()
 }
}
export function lootFor(seed){
 seed>>>=0
 if(!seed)return loot
 if(anchors!==loot)indexSectors()
 if(cache.has(seed))return cache.get(seed)
 const r=rng(seed),layout=train?railLoot(seed,r):new Array(loot.length)
 const weapon=deck(weaponTypes.filter(t=>t>=0),r)
 const part=deck(attachments.map(a=>a.id),r)
 const supply=deck([3,3,3,4,4,14,14,14,16,16,17],r)
 if(!train)for(const group of sectors.values()){
  const ids=shuffle(group.slice(),r)
  // Preserve the original medical / armor density. Thin each combat
  // category independently, leaving empty anchors rather than extra meds.
  const count=Math.max(1,Math.round(ids.length*(.185+.038*r())))
  const extras=Math.max(1,Math.round(ids.length*(.168+.047*r())))
  const ammo=Math.round(ids.length*(.042+.019*r()))
  const n=count+extras+ammo+Math.round(ids.length*(.261+.049*r()))
  for(let i=0;i<ids.length;i++){
   const j=ids[i],t=i<count?weapon():i<count+extras?part():i<count+extras+ammo?2:supply()
   layout[j]={...loot[j],t,inactive:i>=n}
  }
 }
 if(!train&&!school)stockFoundry(layout,r)
 // Bounded on clients and servers. Active rooms retain their own layout reference.
 if(cache.size>=12)cache.delete(cache.keys().next().value)
 cache.set(seed,layout)
 return layout
}
