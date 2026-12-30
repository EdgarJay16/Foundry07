// Shared pickup and ballistics rules. Network matches are authoritative on the room server.
import {movementSpread} from './recoil.mjs'
import {arrowProfile,arrowSpread,bowId,bowStep,fullDraw,nockTime} from './archery.mjs'
import {lootFor} from './distribution.mjs'
import {suppliesKit,itemLabel,isPlate} from './support.mjs'
import {guns,loot,dir,clamp,trace,eyeHeight,eyePoint} from './world.mjs'
import {sightRate,slots,magazine,reserve,armorCap,medCap,bagCap,has,slotFull,firearms,gunFor,part,attachments,mask,newPack,primaries,quickSlots} from './loadout.mjs'
export {reserve,armorCap,medCap,has}
export const searchTime=.72
// 30 Hz, indexed by weapon ID. Keep the real equip lock synchronized with
// the view weapon even if the last shot still has a longer cooldown.
export const switchTicks=Object.freeze([26,20,15,13,24,28,34,38,18,28,23,17,26])
export function beginSwitch(p){
 p.swapTicks=Math.max(switchTicks[p.weapon],Math.ceil((p.cd||0)*30-1e-7))
 p.cd=p.swapTicks/30;p.ads=false
}
export function advanceSwitch(p,u){
 if(!p.swapTicks)return
 p.swapTicks--
 u.fire=u.loose=u.ads=false
}
// Selection keys are generated from live contents on both sides. A key never
// addresses a mutable row position (another player can loot this bag too).
export function entries(c){
 const rows=[]
 for(const i of [c.gun,...(c.extra||[])])if(i>=0)rows.push({key:'g'+i,gun:i})
 for(const [i,n] of c.rounds.entries())if(n&&i!==12)rows.push({key:'a'+i,ammo:i,n})
 for(const t of new Set(c.parts))rows.push({key:'p'+t,part:t,n:c.parts.filter(i=>i===t).length})
 for(const a of suppliesKit)if(c[a.key])rows.push({key:a.key,supply:a,n:c[a.key]})
 return rows
}
// Prefer the held gun, then the rack in the player's chosen order.
// A free compatible slot can be used even if the backpack is already full.
export function autoMount(p,t,planned=[],incoming=-1){
 const a=part(t)
 if(!a||!p.mods||!p.owned)return -1
 for(const id of [p.weapon,...quickSlots(p).slice(0,3),incoming]){
  if(a.allow.includes(id)&&(has(p,id)||id===incoming)&&!(mask(p,id)&slots[a.slot])&&
     !planned.some(m=>m.i===id&&part(m.t).slot===a.slot))return id
 }
 return -1
}
export function supplies(p,l,key='',automatic=true){
 const t=l.t,g=gunFor(t),free=bagCap-(p.bag?.length||0)
 const add={ammo:guns.map(()=>0),med:0,wraps:0,plates:0,heavyPlates:0,gun:-1,parts:[]}
 const store=(a,qty)=>{add[a.key]=Math.max(0,Math.min(a.limit-(p[a.key]||0),qty))}
 const rounds=(i,n)=>{add.ammo[i]=Math.max(0,Math.min(reserve[i]-(p.ammo[i]||0),n||0))}
 if(g>=0){
  if(!has(p,g)){
   if(slotFull(p,g))return null
   add.gun=g
  }
  rounds(g,(g===10?6:guns[g].mag)*(add.gun===-1?1:2))
 }else if(t===2){
  for(let i=0;i<guns.length;i++)if(has(p,i))rounds(i,i===10?6:guns[i].mag)
 }else if(itemLabel(t))store(itemLabel(t),1)
 else if(part(t))add.parts.push(t)
 else if(t===5){
  const {rounds:bank,gun,parts=[],extra=[]}=l.contents
  // One atomic restock. Both gun and part selection require their own explicit keys.
  const restock=key==='restock'
  add.gun=[gun,...extra].find(i=>i>=0&&(!key||key==='g'+i)&&!slotFull(p,i)&&!has(p,i))??-1
  for(let i=0;i<guns.length;i++){
   if(i===add.gun||has(p,i)&&(restock||!key||key==='a'+i))rounds(i,bank[i])
  }
  for(const a of suppliesKit)if(restock||!key||key===a.key)store(a,l.contents[a.key]||0)
  add.parts=key?parts.filter(t=>key==='p'+t).slice(0,1):parts.slice()
 }
 if(add.parts.length){
  const planned=[]
  let space=free
  add.parts=add.parts.filter(t=>{
   const i=automatic?autoMount(p,t,planned,add.gun):-1
   if(i>=0){planned.push({i,t});return true}
   return space-- > 0
  })
  if(planned.length)add.mounted=planned
 }
 return (add.gun>=0||suppliesKit.some(a=>add[a.key])||add.parts.length||add.ammo.some(Boolean))?add:null
}
export function transfer(p,l,add){
 if(add.gun>=0){
  if(primaries.includes(add.gun)){
   const slots=quickSlots(p).slice(0,2),n=slots.indexOf(-1)
   if(n>=0)slots[n]=add.gun
   p.rack=slots
  }
  p.owned[add.gun]=true
  if(p.mods)p.mods[add.gun]=l.kit||0
  // A bow and its quiver travel as one item. Re-looting a dropped bow
  // must preserve even an empty quiver without creating spare arrows.
  if(add.gun===12&&l.t===5){
   p.mags[12]=clamp(l.contents.rounds[12]||0,0,guns[12].mag)
   l.contents.rounds[12]=0
  }else p.mags[add.gun]=l.t===5?0:magazine(add.gun,l.kit||0)
 }
 for(let [i,n] of add.ammo.entries())if(n)p.ammo[i]=(p.ammo[i]||0)+n
 for(const a of suppliesKit)p[a.key]=(p[a.key]||0)+(add[a.key]||0)
 const mounts=add.mounted?.slice()||[]
 for(const t of add.parts){
  const j=mounts.findIndex(m=>m.t===t)
  if(j<0)(p.bag??=[]).push(t)
  else{const {i}=mounts.splice(j,1)[0];p.mods[i]|=part(t).bit}
 }
 if(l.t!==5)return false
 const c=l.contents
 for(const a of suppliesKit)c[a.key]=(c[a.key]||0)-add[a.key]
 if(add.gun>=0){
  if(add.gun===c.gun)c.gun=c.extra?.shift()??-1
  else c.extra.splice(c.extra.indexOf(add.gun),1)
 }
 for(const t of add.parts)c.parts.splice(c.parts.indexOf(t),1)
 for(let [i,n] of add.ammo.entries())if(n)c.rounds[i]-=n
 return !!(suppliesKit.some(a=>c[a.key])||c.gun>=0||c.parts?.length||c.rounds.some(Boolean))
}
export function fallen(p){
 const pack=newPack(p),c=pack.contents
 const weapons=firearms.filter(i=>has(p,i)).sort((a,b)=>Number(b===p.weapon)-Number(a===p.weapon))
 c.gun=weapons.shift()??-1;c.extra=weapons
 c.rounds=reserve.map((_,i)=>i===3?0:(p.ammo[i]||0)+(p.mags[i]||0))
 c.parts=[...(p.bag||[])]
 for(const i of firearms)for(const a of attachments)if(mask(p,i)&a.bit)c.parts.push(a.id)
 for(const a of suppliesKit)c[a.key]=p[a.key]||0
 return pack
}
const reach=2.65,cell=6
// Static anchors never move during a deal. Expand their X/Z bounds by
// reach so an exact lookup only needs one cell, even on negative edges.
// Recycled player drops stay in the dynamic tail and are never cached.
const layouts=new WeakMap(),none=[]
function nearby(loot,p){
 if(loot.length<72)return null
 let grid=layouts.get(loot)
 if(!grid){
  grid=new Map();layouts.set(loot,grid)
  for(let i=0;i<loot.length;i++){
   const l=loot[i]
   if(!l)continue
   const x1=Math.floor((l.x+reach)/cell),z1=Math.floor((l.z+reach)/cell)
   for(let x=Math.floor((l.x-reach)/cell);x<=x1;x++)
    for(let z=Math.floor((l.z-reach)/cell);z<=z1;z++){
     const k=x*4096+z
     let ids=grid.get(k)
     if(!ids)grid.set(k,ids=[])
     ids.push(i)
    }
  }
 }
 return grid.get(Math.floor(p.x/cell)*4096+Math.floor(p.z/cell))||none
}
export function inReach(p,l,range=reach){
 if(!l||Math.abs(l.y-p.y)>1.28)return false
 if((l.x-p.x)**2+(l.z-p.z)**2>range*range)return false
 const eye=eyePoint(p)
 const dx=l.x-eye.x,dz=l.z-eye.z,dy=l.y+(gunFor(l.t)>=0?.086:.194)-eye.y+.1
 const d=Math.hypot(dx,dy,dz)
 return d<.001||trace(eye.x,eye.y-.1,eye.z,dx/d,dy/d,dz/d,d)>=d-.047
}
// Underfoot supplies are selectable looking level. Beyond arm's length favor the
// reticle direction, with a narrow hysteresis to avoid swapping prompts mid-stride.
export function options(p,inventory,items,drops=[],prior=-1,loot=lootFor(inventory.seed),all=false){
 let arr=[]
 const [a,b,c]=dir(p.yaw,p.pitch),eye=eyePoint(p)
 const indices=nearby(loot,p),n=indices?indices.length:loot.length
 for(let j=0;j<n+drops.length;j++){
  const i=j>=n?loot.length+(j-n):indices?indices[j]:j
  if(+items[i]!==1)continue
  const l=i<loot.length?loot[i]:drops[i-loot.length]
  if(!inReach(p,l))continue
  const dx=l.x-eye.x,dz=l.z-eye.z,dy=l.y+.15-eye.y
  const d=Math.hypot(dx,dz),dot=(a*dx+b*dy+c*dz)/Math.max(.001,Math.hypot(dx,dy,dz))
  if(!all&&d>1.61&&dot<-.31)continue
  const add=supplies(inventory,l)
  const boost=isPlate(l.t)&&d<2.24&&(p.armor??inventory.armor)===0&&p.pitch>-.55?1.38:0
  const rank=d*.56-dot*1.65-boost-(i===prior?.112:0)+(add?0:12)
  arr.push({i,l,add,d,rank})
 }
 return arr.sort((a,b)=>a.rank-b.rank||a.i-b.i)
}
// Cone in radians. First shot after settling is the most accurate.
// Movement at full speed, airborne angular floor (milliradians), sustained
// bloom and the benefit of planting the stock. Indexed by the weapon table.
const dispersion=[
 [1.18,36,.62,.19], [.46,19,.57,.12], [.56,21,.43,.12], [0,0,0,0],
 [.82,27,.68,.17], [.72,43,.19,.09], [1.52,54,.64,.22], [1.16,37,.92,.27],
 [.37,16,.68,.11], [.94,32,.80,.20], [.44,30,.15,.08], [.86,27,.63,.16],
 [1.02,33,.24,.16]
]
export function cone(i,sight=0,speed=0,air=false,heat=0,bits=0,crouch=0){
 const g=guns[i],[motion,leap,bloom,brace]=dispersion[i]
 const a=clamp(sight,0,1),ads=a*a*(3-2*a),v=clamp(speed,0,1)
 const lift=clamp(+air,0,1),support=clamp(crouch,0,1)*(1-lift)
 // Widen hip fire only. Keep the existing movement error at full ADS,
 // and a smaller adjustment for weapons already firing a pellet pattern.
 const hip=i===bowId?1:g.pellets?1.10:1.20
 const still=(g.spread+(g.ads-g.spread)*ads)*(1+(hip-1)*(1-ads))*(1-(bits&2?.21*ads:bits&64?.13*ads:0))
 // Heavy rifles need a steady platform even when their optic is aligned.
 // Sight magnification cannot cancel the error of firing during a jump.
 const walking=still*(1+v*motion)+ads*v*motion*g.spread*.39
 const grip=bits&16?1-.2*clamp(v*2.3,0,1):1
 const grounded=walking*grip*(1+clamp(heat,0,1)*bloom)*(1-support*brace)
 return Math.hypot(grounded,leap*.001*lift)
}
export function shotSpread(p,draw=fullDraw){
 const lift=p.lift??(Math.abs(p.vy)>0)
 return cone(p.weapon,p.sight,p.moveCone??p.speed,lift,p.heat,mask(p),p.crouch)
  +(p.weapon===bowId?arrowSpread(draw):0)
}
export function ballisticRay(p,random=Math.random,draw=fullDraw){
 // A disk in the tangent plane avoids collapsing horizontal spread as the
 // view approaches vertical. Preserve two random draws per pellet.
 const r=Math.sqrt(random())*shotSpread(p,draw),th=random()*Math.PI*2
 const h=Math.cos(th)*r,v=Math.sin(th)*r,k=1/Math.sqrt(1+r*r)
 const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw),up=Math.sin(p.pitch),flat=Math.cos(p.pitch)
 const f=flat-up*v
 return [(sn*f+cs*h)*k,(up+flat*v)*k,(sn*h-cs*f)*k]
}
import {capsule} from './precision.mjs'
export {capsule}
export function characterHit(from,ray,target,limit,blade=false){
 let [x,y,z]=from,[a,b,c]=ray
 x-=target.x;y-=target.y;z-=target.z
 const t=clamp(-x*a-(y-.93)*b-z*c,0,limit)
 if((x+t*a)**2+(z+t*c)**2+(y+t*b-.93)**2>1.65)return
 // Work in the target's space, facing -Z. Paired shins, thighs, shoulders and arms.
 const sn=Math.sin(target.yaw),cs=Math.cos(target.yaw)
 ;[x,z,a,c]=[cs*x+sn*z,cs*z-sn*x,cs*a+sn*c,cs*c-sn*a]
 const crouch=target.crouch||0,sink=.426*crouch+(target.sink||0)
 // The rewind history stores pace*sin(phase). Apply the same stance
 // timing as the foot solver so the shins follow the visible boot arc.
 const gait=target.stride||0,phase=target.pace?clamp(gait/target.pace,-1,1):0
 const stride=gait*(1+.22*(1-phase*phase)),lean=(target.lean||0)+.072*crouch
 let region
 const test=(part,r,...s)=>{
  let d=capsule(x,y,z,a,b,c,...s,r+(blade?.187:0))
  if(d<limit){limit=d;region=part}
 }
 const side=target.peek||0,drop=.064*side*side
 // Fit to helmet centre and cap axis measured from the posed skeleton.
 const pitch=clamp(target.pitch||0,-.88,.83),pace=target.pace||0,sq=side*side
 const hx=.3175*side+.021*pitch
 const hy=1.61-sink-drop+.055*pitch-.087*pitch*pitch+.032*sq+crouch*(.024*pitch-.006)+pace*(.01*pitch-.004)
 const hz=-.0655-lean+.215*pitch+.018*pitch*pitch+.04*crouch+.022*pace-.016*sq
 // Fit the smaller helmet and ear cups while keeping one hit volume
 // for every cosmetic. Neither the lamp nor the folded optic adds a target.
 const hs=.056*Math.sin(.9*pitch)-.0085*Math.cos(.9*pitch),hc=.056*Math.cos(.9*pitch)+.0085*Math.sin(.9*pitch)
 test('head',.134,hx-.009*side,hy-hc,hz-hs,hx+.009*side,hy+hc,hz+hs)
 test('torso',.205,0,.88-sink,.067*crouch,.204*side,1.285-sink-.59*drop,-lean)
 for(let s of [-1,1]){
  const lateral=target.lateral||0,along=target.forward??1
  const offset=Math.abs(lateral)*pace*.051-stride*.128*lateral
  const ahead=.302*stride*along+.062*Math.abs(lateral)*pace
  const knee=[s*(.129+.054*crouch+offset*.48),.48-.17*crouch,-.078+s*ahead*.47-.222*crouch]
  test('leg',.101,s*.104,.85-sink,.067*crouch,...knee)
  test('leg',.083,...knee,s*(.143+.032*pace+offset+.05*crouch),.109,s*(ahead+.13*(1-pace)))
  test('arm',.095,s*.19+.224*side,1.353-sink-.68*drop-.057*s*side,-lean,s*.274+.18*side,1.1-sink-drop,-.13-lean)
  test('arm',.078,s*.274+.18*side,1.1-sink-drop,-.13-lean,s*.112+.239*side,1.286-sink-drop,(s>0?-.32:-.52)-lean)
 }
 // Keep the original shared torso capsule. Split the contact point along
 // its posed axis only after the closest arm, leg and head have competed.
 if(region==='torso'){
  const dx=.204*side,dy=.405-.59*drop,dz=-lean-.067*crouch
  const along=(x+limit*a)*dx+(y+limit*b-.88+sink)*dy+(z+limit*c-.067*crouch)*dz
  region=along<(dx*dx+dy*dy+dz*dz)*.5?'abdomen':'chest'
 }
 return region?{d:limit,head:region==='head',region}:null
}

export function advanceHandling(p,dt){
 p.moveCone=movementSpread(p.weapon,p.moveCone,p.speed,dt)
 p.sight=clamp(p.sight+(p.ads?1:-1)*dt*(p.ads?sightRate(p.weapon,mask(p)):9),0,1)
 p.heat=Math.max(0,p.heat-dt*1.49)
}

export function applyDamage(p,amt,armored=true){
 const prior=p.hp
 const absorb=armored?Math.min(p.armor,Math.ceil(amt*.7)):0
 p.armor-=absorb;p.hp=Math.max(0,p.hp-amt+absorb)
 return {amount:prior-p.hp+absorb,kill:p.hp<=0,armored:absorb>0,shield:absorb>0&&!p.armor}
}

// Trace a parabola in short chords. At 86 m/s a 3 m chord misses the
// analytic curve by less than 1.5 mm. Each chord tests both solids and
// rewound poses so that arrows clear low cover but cannot pass through walls.
export function arrowTrace(from,ray,targets,g=guns[12]){
 const [x,y,z]=from,[dx,dy,dz]=ray
 const drop=g.gravity/(2*g.arrowSpeed*g.arrowSpeed)
 let a=from
 for(let s=0;s<g.range;s+=3){
  const t=Math.min(s+3,g.range),b=[x+t*dx,y+t*dy-drop*t*t,z+t*dz]
  const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2],length=Math.hypot(vx,vy,vz)
  const chord=[vx/length,vy/length,vz/length],surface={}
  let d=trace(...a,...chord,length,surface),target,head=false,region
  for(const [q,pos] of targets){
   const h=characterHit(a,chord,pos,d)
   if(h){d=h.d;target=q;head=h.head;region=h.region}
  }
  if(target||surface.normal||d<length||t===g.range){
   const range=s+(t-s)*d/length
   return {d:range,target,head,region,surface,to:a.map((v,i)=>v+chord[i]*d)}
  }
  a=b
 }
}

// A target is paired with its pose at shot time. Rooms rewind this pose to
// compensate for latency, while an offline drill uses the current pose.
export function resolveShot(p,targets,from,damage,report=true,random=Math.random,draw=fullDraw){
 const i=p.weapon,g=i===bowId?arrowProfile(guns[i],draw):guns[i],[x,y,z]=from
 const hits=new Map(),solids=[]
 let miss,flight
 for(let n=0;n<(g.pellets||1);n++){
  const ray=ballisticRay(p,random,draw),[dx,dy,dz]=ray
  let d,target,head=false,region,to,surface={}
  if(g.arrowSpeed){
   ;({d,target,head,region,surface,to}=arrowTrace(from,ray,targets,g))
   flight=d/g.arrowSpeed
  }else{
   d=trace(x,y,z,dx,dy,dz,g.range,surface)
   for(let [q,pos] of targets){
    const h=characterHit(from,ray,pos,d,i===3)
    if(h){d=h.d;target=q;head=h.head;region=h.region}
   }
   to=[x+d*dx,y+d*dy,z+d*dz]
  }
  if(target){
   const falloff=g.falloff*clamp((d-g.range*(g.pellets?.2:.42))/(g.range*(g.pellets?.8:.58)),0,1)
   const h=hits.get(target)||{damage:0,head:false,to,region,count:0}
   // Place a critical spray at the actual head pellet, not the first graze.
   if(head&&!h.head){h.to=to;h.region=region}
   h.head||=head;h.count++;h.damage+=g.damage*(head?g.head:1)*(1-falloff)
   hits.set(target,h)
  }else if(surface.normal)solids.push({to,body:false,...surface})
  else miss??={to,body:false}
 }
 p.heat=clamp(p.heat+g.heat,0,1)
 // One damage application per victim and one HUD/audio confirmation per
 // trigger. Share contact geometry, keep damage totals private to the shooter.
 const contacts=[],marks=[]
 let amount=0,head=false,kill=false,shield=false
 for(const [target,h] of hits){
  const result=damage(target,Math.round(h.damage),h.head,h.region)
  amount+=result.amount;head||=h.head;kill||=result.kill;shield||=result.shield
  if(report)marks.push({victim:target.id,to:h.to,head:h.head,...result})
  contacts.push({body:true,victim:target.id,to:h.to,head:h.head,kill:result.kill,shield:result.shield,armored:!!result.armored,count:h.count})
 }
 const hit=amount?{event:'hit',head,kill,shield,armored:contacts.some(c=>c.armored),amount,marks,victim:hits.size===1?contacts[0].victim:null}:null
 // Only send this to the shooter. A client may synchronize a confirmed
 // close hit with its predicted swing, but cannot influence the hit test.
 if(hit&&i===3)hit.swing=p.shot
 contacts.push(...solids)
 const main=contacts.shift()||miss
 const shot={id:p.id,i,seq:p.seq,serial:p.shot,from,bits:mask(p),...main,extra:contacts.length?contacts:undefined}
 if(flight!==undefined){shot.flight=flight;shot.draw=draw}
 return {hit,shot}
}

// The local view rig and authoritative room consume the same 30 Hz trigger.
// Keep fractional time on sustained fire so an 84 ms interval alternates 3 and 2 ticks.
export const decayDelay=(cd,held)=>cd>0?Math.max(held?-1/30:0,cd-1/30):0
export const cycleDelay=(cd,i)=>i===bowId?nockTime:guns[i].delay+Math.max(-1/30+.0001,cd)
export class Trigger {
 reset(){
  this.waiting=[]
  this.count=this.confirmed=this.remaining=this.cd=0
  this.drawTicks=this.drawSeq=this.released=0
 }
 constructor(){this.reset()}
 sync(m,p,pending){
  this.count=this.confirmed=m.report.shots
  this.remaining=m.mags[p.weapon]
  this.cd=m.cd
  this.weapon=p.weapon
  this.drawTicks=p.drawTicks||0;this.drawSeq=m.seq
  this.locked=!!(p.drop||p.load||p.heal||!p.hp||m.time<=0)
  for(const cmd of pending)this.step(cmd,false)
  // A rejected trigger must not suppress the next valid shot. Ordered WebSocket
  // events arrive before the state which acknowledges the corresponding input.
  if(this.locked)this.waiting=[]
  while(this.waiting.length&&this.waiting[0]+3<m.seq)this.waiting.shift()
 }
 step(cmd,emit=true){
  this.cd=decayDelay(this.cd,cmd.fire)
  const ready=this.cd<=0&&!this.locked&&this.remaining
  if(this.weapon===bowId){
   this.released=bowStep(this,cmd,ready)
   if(!this.released)return false
  }else if(!cmd.fire||!ready)return false
  this.cd=cycleDelay(this.cd,this.weapon)
  if(this.weapon!==3)this.remaining--
  this.count++
  if(!emit||this.count<=this.confirmed+this.waiting.length)return false
  this.waiting.push(cmd.seq)
  return true
 }
 accept(serial){
  if(serial<=this.confirmed)return false
  this.confirmed=serial
  return this.waiting.shift()===undefined
 }
}
