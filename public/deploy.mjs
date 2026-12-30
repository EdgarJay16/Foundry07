import {expedition,school,train} from './arena.mjs'
import {duelStarts} from './distribution.mjs'
import * as railway from './train.mjs'
import {blocked,floor,contacts,roadY,trace,clamp,move,loot,spawns,towers,stacks} from './world.mjs'
import {gunFor} from './loadout.mjs'
import {inReach} from './arsenal.mjs'

// The initial paths avoid vents, gantries, overhead pipes, power lines and
// the cooling tower shell. Near the surface use ordinary player contacts.
// A raised landing is allowed only on substantial, walkable structures.
function approach(x,z){
 if(Math.abs(x)>148||Math.abs(z)>98)return false
 if(towers.some(X=>Math.hypot(x-X,z+70)<21)||stacks.some(X=>Math.hypot(x-X,z+91)<4.2))return false
 if(Math.abs(x-38)<3.8&&Math.abs(z)<56)return false
 if(Math.abs(Math.abs(z)-29)<.68)return false
 let safe=true
 contacts(x,z,.48,b=>{
  if(b.hi>12.01||b.tag==='rail'||b.tag==='ladle'||b.tag==='step'||b.tag==='pole')safe=false
 })
 return safe
}
export function landing(x,z){
 return floor(x,z,65)
}
const safeGround=(x,z)=>approach(x,z)&&roadY(x,z)===0&&!blocked(x,z,0,.7,3)&&landing(x,z)===0
let sites
// Joining players only integrate their own descent. Cache the set of possible
// flight corridors once on the authority, never on a remote guest.
export function warmDeployment(){
 if(expedition||train||school||sites)return
 sites=spawns.map(s=>{
 const all=[]
 for(let z=-86;z<=94;z+=3)for(let x=s.x-13;x<s.x+14;x+=3){
  if(!safeGround(x,z)||loot.some(l=>!l.y&&Math.hypot(x-l.x,z-l.z)<2.96))continue
  // Precompute unoccluded loot anchors, not the frozen types of a prior match.
  const nearby=[]
  for(let j=0;j<loot.length;j++){
   const l=loot[j],dx=l.x-x,dz=l.z-z,d=Math.hypot(dx,dz,1.36)
   if(l.y||d>15.7)continue
   if(trace(x,1.48,z,dx/d,-1.36/d,dz/d,d)>d-.08)nearby.push({d,j})
  }
  if(!nearby.length)continue
  nearby.sort((a,b)=>a.d-b.d)
  for(let [ax,az] of [[1,0],[-1,0],[0,1],[0,-1]]){
   let free=true
   for(let i=0;i<=18;i++)if(!approach(x-ax*i,z-az*i)){free=false;break}
   if(free)all.push({x,z,ax,az,nearby})
  }
 }
 if(!all.length)throw Error('No safe drop site in sector '+s.x)
 return all
 })
}
if(typeof document==='undefined')warmDeployment()
// A visible gun across a low barrier can still be out of reach. Only
// check promising bearings, and memoize the fixed terrain/anchor pair.
function walkUp(s,l){
 const yaw=Math.atan2(l.x-s.x,s.z-l.z)
 const p={x:s.x,z:s.z,y:0,vy:0,yaw},u={yaw,x:Math.sin(yaw),z:-Math.cos(yaw)}
 let ticks=0
 for(let j=0;j<87;j++){
  move(p,u,1/30)
  if(inReach(p,l,2.38)){
   if(++ticks>=8)return true
  }else ticks=0
 }
 return false
}
export function flightPlan(random=Math.random,players=null,layout=loot,seed=1){
 if(expedition)return spawns.map(s=>({...s}))
 if(train)return duelStarts(seed).map(({side,roof,lane})=>railway.trainSpawn(side,roof,lane))
 if(school){
  const seats=spawns.map(p=>({...p,vy:0,vx:0,vz:0,drop:null,pitch:p.pitch??-.13}))
  for(let j=seats.length-1;j>0;j--){
   const i=Math.floor(random()*(j+1));[seats[i],seats[j]]=[seats[j],seats[i]]
  }
  return seats
 }
 warmDeployment()
 const shuffled=sites.slice(),occupied=[]
 for(let j=shuffled.length-1;j>0;j--){
  const i=Math.floor(random()*(j+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]
 }
 return shuffled.map((list,seat)=>{
  const air=!players||players[seat]?.air
  const offset=Math.floor(random()*list.length)
  let best=Infinity,site,first
  for(let n=0;n<list.length;n++){
   const s=list[(n+offset)%list.length]
   const firearm=s.nearby.find(({j})=>!layout[j].inactive&&gunFor(layout[j].t)>=0)
   if(!firearm)continue
   // Favor different approaches. A nearby gun does not help if two seats
   // spawn at opposite ends of the same unobstructed firing lane.
   let penalty=100*Math.max(0,4-firearm.d,firearm.d-10)
   for(const o of occupied){
    const dx=o.x-s.x,dz=o.z-s.z,r=Math.hypot(dx,dz)
    penalty+=Math.max(0,46-r)
    if(r<65&&trace(s.x,1.5,s.z,dx/r,0,dz/r,r)>=r-.1)penalty+=18
   }
   if(penalty>=best)continue
   if(!air&&!(firearm.walkable??=walkUp(s,layout[firearm.j])))continue
   best=penalty;site=s;first=layout[firearm.j]
   if(!penalty)break
  }
  const {x,z,ax,az}=site||list[offset]
  occupied.push({x,z})
  if(!air)return {x,z,y:0,vy:0,vx:0,vz:0,drop:null,
   yaw:first?Math.atan2(first.x-x,z-first.z):Math.atan2(ax,-az),pitch:-.125}
  const wait=2.3+random()*2.2
  // The automatic drop has a short coast after leaving the aircraft.
  // Sum its 30 Hz damped velocity so the default endpoint stays on the
  // checked ground site, not on the far lip of an isolated container.
  // Player steering and early exit still use the full flight dynamics.
  const cruise=16/(wait+.32/(30*Math.expm1(2.5/30)))
  return {x:x-ax*16,y:43,z:z-az*16,vy:0,yaw:Math.atan2(ax,-az),pitch:-.51,
   drop:{stage:1,left:wait,vx:ax*cruise,vz:az*cruise,ground:0,age:0}}
 })
}
// The same integration is used for predicted client input, replay and room authority.
export function advance(p,u,dt){
 const f=p.drop
 if(!f){move(p,u,dt);return}
 if(f.stage===1){
  const step=Math.min(dt,f.left)
  p.x+=f.vx*step;p.z+=f.vz*step;f.left-=step
  if(!u.jump&&f.left>.00001)return
  f.stage=2;f.vx*=.32;f.vz*=.32;p.vy=-2
  return
 }
 f.age+=dt
 const open=f.stage===3,m=Math.max(1,Math.hypot(u.x,u.z))
 const k=1-Math.exp(-dt*(open?3.5:2.5)),speed=open?7.8:5.4
 f.vx+=(speed*u.x/m-f.vx)*k;f.vz+=(speed*u.z/m-f.vz)*k
 const ok=(x,z)=>approach(x,z)&&!blocked(x,z,p.y,.4,1.82)&&landing(x,z)<p.y+.21
 let x=p.x+f.vx*dt,z=p.z+f.vz*dt
 if(ok(x,p.z))p.x=x;else f.vx=0
 if(ok(p.x,z))p.z=z;else f.vz=0
 f.ground=landing(p.x,p.z)
 const height=p.y-f.ground
 if(!open&&((u.jump&&f.age>.18)||height<18.5))f.stage=3
 const sink=height<2.4?2.6:4.6
 p.vy=f.stage===3?p.vy+(-sink-p.vy)*(1-Math.exp(-dt*5.7)):Math.max(-21,p.vy-12.8*dt)
 p.y+=p.vy*dt
 if(p.y<=f.ground){
  p.y=f.ground;p.vy=0;p.drop=null;p.cd=.18
 }
}
export function predicted(q){
 return {...(q.climb?{climb:{...q.climb}}:{}),x:q.x,y:q.y,z:q.z,vx:q.vx||0,vz:q.vz||0,vy:q.vy,lift:q.lift||0,crouch:q.crouch||0,peek:q.peek||0,drop:q.drop?{...q.drop}:null,
  stamina:q.stamina??100,staminaWait:q.staminaWait||0,winded:!!q.winded}
}
