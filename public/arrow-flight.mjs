// The range and the room share the same clock and collision test. Static
// obstructions cap the trajectory once. Moving actors are swept each tick.
import {guns,clamp} from './world.mjs'
import {mask} from './loadout.mjs'
import {arrowProfile,bowId} from './archery.mjs'
import {arrowTrace,ballisticRay,characterHit} from './arsenal.mjs'

export function launchArrow(p,from,draw,random=Math.random,rewind=0){
 const g=arrowProfile(guns[bowId],draw)
 const ray=ballisticRay(p,random,draw)
 const end=arrowTrace(from,ray,[],g)
 const shot={id:p.id,i:bowId,seq:p.seq,serial:p.shot,from,to:end.to,flight:end.d/g.arrowSpeed,bits:mask(p),draw}
 p.heat=clamp(p.heat+g.heat,0,1)
 return {shot,ray,end,g,rewind,at:from.slice(),distance:0}
}

// Subtract target movement in the same time interval. A fast crossing can
// otherwise slip between two samples on the 30 Hz room clock.
export function advanceArrow(a,dt,players,damage,eligible){
 const {shot,g,at,ray,end,rewind}=a
 const step=dt*g.arrowSpeed,next=Math.min(end.d,a.distance+step)
 const x=shot.from[0]+ray[0]*next
 const y=shot.from[1]+ray[1]*next-.5*g.gravity*(next/g.arrowSpeed)**2
 const z=shot.from[2]+ray[2]*next
 const dx=x-at[0],dy=y-at[1],dz=z-at[2],elapsed=(next-a.distance)/step
 let fraction=1,victim,head=false,region
 for(const q of players){
  if(!q.hp||q.id===shot.id||q.drop?.stage===1||eligible&&!eligible(q))continue
  const current=q.history?.at(-1-rewind)||q
  const prev=q.history?.at(-2-rewind)||q.previous||current
  if(Math.abs(current.x-at[0])>Math.abs(dx)+1.7||Math.abs(current.z-at[2])>Math.abs(dz)+1.7)continue
  const vx=current.x-prev.x,vy=current.y-prev.y,vz=current.z-prev.z
  const rx=dx-vx*elapsed,ry=dy-vy*elapsed,rz=dz-vz*elapsed
  const length=Math.hypot(rx,ry,rz)
  if(length<.00001)continue
  const h=characterHit([at[0]+vx,at[1]+vy,at[2]+vz],[rx/length,ry/length,rz/length],current,length*fraction)
  if(h){fraction=h.d/length;victim=q;head=h.head;region=h.region}
 }
 const {id,i,from,serial}=shot
 if(victim){
  const distance=a.distance+(next-a.distance)*fraction
  const to=[at[0]+dx*fraction,at[1]+dy*fraction,at[2]+dz*fraction]
  const falloff=g.falloff*clamp((distance/g.range-.42)/.58,0,1)
  const points=Math.round(g.damage*(head?g.head:1)*(1-falloff))
  const result=damage(victim,points,head,shot,region)
  if(!result)return {}
  const {kill,shield}=result
  const contact={victim:victim.id,to,head}
  const impact={id,i,from,serial,body:true,kill,shield,armored:!!result.armored,count:1,...contact}
  const hit={event:'hit',victim:victim.id,head,...result,marks:[{...contact,...result}]}
  return {hit,impact}
 }
 if(next>=end.d){
  const impact=end.surface.normal?{id,i,from,serial,body:false,to:end.to,...end.surface}:null
  return {impact}
 }
 a.distance=next;at[0]=x;at[1]=y;at[2]=z
 return null
}
