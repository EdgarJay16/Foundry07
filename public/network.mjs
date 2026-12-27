import {clamp,mix} from './world.mjs'
// Sparse input keeps angular precision (including 0.01 mouse sensitivity).
// Authority restores omitted zero/false fields and derives treatment from its own state.
export function inputPacket(u,seen){
 const packet={type:'input',round:u.round,seq:u.seq,yaw:u.yaw,pitch:u.pitch}
 if(u.x)packet.x=u.x
 if(u.z)packet.z=u.z
 if(u.peek)packet.peek=u.peek
 if(u.crouch)packet.crouch=true
 if(u.run)packet.run=true
 if(u.fire)packet.fire=true
 if(u.loose)packet.loose=true
 if(u.jump)packet.jump=true
 if(u.ads)packet.ads=true
 if(u.gather)packet.gather=true
 if(seen?.round===u.round)packet.ack=seen.at
 return packet
}
// Measure the application round trip separately from server tick stalls.
export class LinkMeter{
 constructor(){this.clear()}
 clear(){
  this.samples=[];this.p95=this.loop=this.latest=this.gap=this.last=this.high=0
  this.sent=new Map();this.acks=[];this.gaps=[]
  this.ack95=this.gap95=this.step95=0
 }
 // A foreground client normally gets a world frame every 50 ms (200 in lobby).
 // Allow several observed round trips on slow links without waiting for TCP to time out.
 stallLimit(playing){
  const budget=Math.max(this.p95,this.ack95,this.gap95)
  return Math.min(playing?7500:6400,(playing?2600:3300)+budget*5)
 }
 input(seq,at){
  if(this.sent.size>=64)this.sent.delete(this.sent.keys().next().value)
  this.sent.set(seq,at)
 }
 ping(ms){
  if(!Number.isFinite(ms)||ms<0||ms>30000)return
  this.latest=Math.round(ms)
  this.samples.push(this.latest)
  if(this.samples.length>24)this.samples.shift()
  const sorted=[...this.samples].sort((a,b)=>a-b)
  this.p95=sorted[Math.ceil(sorted.length*.95)-1]
  const tail=a=>a.length?Math.round([...a].sort((a,b)=>a-b)[Math.ceil(.95*a.length)-1]):0
  this.ack95=tail(this.acks);this.gap95=tail(this.gaps)
  this.gap=Math.round(this.high);this.high=0
 }
 frame(now,seq){
  if(this.last){
   this.high=Math.max(this.high,now-this.last)
   this.gaps.push(now-this.last)
   if(this.gaps.length>100)this.gaps.shift()
  }
  if(this.sent.has(seq)){
   this.acks.push(now-this.sent.get(seq))
   if(this.acks.length>100)this.acks.shift()
   for(const key of this.sent.keys()){if(key>seq)break;this.sent.delete(key)}
  }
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
   if(q.drawTicks&&r.drawTicks&&l.weapon===r.weapon)k.drawTicks=mix(l.drawTicks||0,r.drawTicks,f)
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
 // A quiet walk never erases a hard landing or an ongoing sprint.
 if(q.weapon===3&&q.ads&&q.speed<=.41){track.stride=0;return null}
 const length=q.speed>.78?1.78:q.ads?1.12:1.47
 track.stride+=delta/length
 if(track.stride<1)return null
 track.stride%=1
 return {phase:++track.phase,landing:false}
}
