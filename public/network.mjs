import {clamp,mix} from './world.mjs'
// Measure the application round trip separately from server tick stalls.
export class LinkMeter{
 constructor(){this.clear()}
 clear(){this.samples=[];this.p95=this.loop=this.latest=this.gap=this.last=this.high=0}
 ping(ms){
  if(!Number.isFinite(ms)||ms<0||ms>30000)return
  this.latest=Math.round(ms)
  this.samples.push(this.latest)
  if(this.samples.length>24)this.samples.shift()
  const sorted=[...this.samples].sort((a,b)=>a-b)
  this.p95=sorted[Math.ceil(sorted.length*.95)-1]
  this.gap=Math.round(this.high);this.high=0
 }
 frame(now){
  if(this.last)this.high=Math.max(this.high,now-this.last)
  this.last=now
 }
}

// Render along the server's simulation timeline. Arrival intervals vary when the
// network queues two ordered snapshots together, even at a steady 30 Hz simulation.
export class MotionBuffer{
 constructor(){this.clear()}
 clear(){
  this.samples=[];this.clock=0;this.latest=0;this.jitter=0;this.lastNow=0
 }
 push(m,now){
  const prev=this.samples.at(-1)
  if(m.phase!=='play'||!prev||m.round!==prev.round||prev.time>m.time||m.time-prev.time>.45||now-this.latest>510){
   this.clear();this.clock=m.time-.058;this.lastNow=now
  }else{
   const variance=Math.abs((now-this.latest)*.001-(m.time-prev.time))
   const variation=Math.min(.105,variance)
   this.jitter=mix(this.jitter,variation,variation>this.jitter?.21:.072)
   if(prev.time===m.time)this.samples.pop()
  }
  this.latest=now;this.samples.push(m)
  if(this.samples.length>10)this.samples.shift()
 }
 frame(now,s){
  if(!this.samples.length)return s.players
  const ahead=clamp((now-this.latest)*.001,0,.094)
  const elapsed=clamp((now-this.lastNow)*.001,0,.125)
  const goal=s.time+ahead-clamp(.052+this.jitter*1.23,.052,.119)
  this.lastNow=now
  const error=goal-(this.clock+elapsed)
  this.clock=clamp(this.clock+elapsed*clamp(1+error*4.6,.69,1.24),s.time-.185,s.time)
  const j=this.samples.findIndex(v=>v.time>=this.clock)
  const a=this.samples[Math.max(j-1,0)],b=this.samples[j]||s
  const f=clamp((this.clock-a.time)/Math.max(.00001,b.time-a.time),0,1)
  return s.players.map(q=>{
   const l=a.players[q.id],r=b.players[q.id]
   if(!l||!r||l.hp<=0||Math.abs(r.x-l.x)+Math.abs(r.z-l.z)>3.5)return q
   const k={...q,load:Math.max(0,q.load-ahead)}
   for(let key of ['x','y','z','pitch','travel','peek','crouch','pace','speed','lateral','forward'])k[key]=mix(l[key]||0,r[key]||0,f)
   k.yaw=l.yaw+Math.atan2(Math.sin(r.yaw-l.yaw),Math.cos(r.yaw-l.yaw))*f
   return k
  })
 }
}

// Follow authoritative distance instead of counting frames. Keep the remainder:
// at 7 fps a sprint can advance over one metre between consecutive samples.
export function footfall(track,q,now){
 const travel=q.travel||0,vy=q.vy||0
 const stale=track.at===undefined||now-track.at>480||travel<track.travel
 const delta=stale?0:travel-track.travel
 track.at=now;track.travel=travel
 if(stale||q.drop||delta>4){
  track.stride=track.phase=0;track.falling=false
  return null
 }
 // Jump apex crosses zero velocity without touching the floor. Only a
 // descent followed by the server's grounded velocity can trigger landing.
 if(vy!==0){
  if(vy< -2.25)track.falling=true
  track.stride=0
  return null
 }
 if(track.falling){
  track.falling=false;track.stride=0
  return {phase:++track.phase,landing:true}
 }
 const length=q.speed>.78?1.78:q.ads?1.12:1.47
 track.stride+=delta/length
 if(track.stride<1)return null
 track.stride%=1
 return {phase:++track.phase,landing:false}
}
