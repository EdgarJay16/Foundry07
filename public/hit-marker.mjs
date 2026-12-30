import {clamp} from './world.mjs'
import {ease} from './recoil.mjs'
import {spring} from './gun-motion.mjs'

// Store a world bearing per incoming burst. Re-project on every turn, including
// across the yaw seam. The nearest edge and inner arc use the same ray.
export function incomingRay(bearing,yaw,width,height){
 const theta=bearing-yaw,x=Math.sin(theta),y=-Math.cos(theta)
 const distance=.5/Math.max(Math.abs(x)/width,Math.abs(y)/height)
 return {theta,x:width*.5+x*distance,y:height*.5+y*distance}
}
export function incomingDisplay(root){
 const bursts=[]
 function clear(){while(bursts.length)bursts.pop().node.remove()}
 function add(event,player,now){
  if(!player||event.replay)return
  const dx=event.x-player.x,dz=player.z-event.z
  if(!(Math.hypot(dx,dz)>.01))return
  const angle=Math.atan2(dx,dz)
  const index=bursts.findIndex(b=>Math.cos(angle-b.angle)>.94)
  let b=index>=0?bursts.splice(index,1)[0]:bursts.length===3?bursts.shift():null
  if(!b){
   const node=document.createElement('div'),flare=document.createElement('i')
   node.appendChild(flare)
   root.appendChild(node)
   b={node,flare}
  }
  b.angle=angle;b.at=now;b.node.className=event.armor?'shield':''
  bursts.push(b)
 }
 function update(yaw,now,width,height){
  while(bursts.length&&now-bursts[0].at>880)bursts.shift().node.remove()
  for(const b of bursts){
   const {theta,x,y}=incomingRay(b.angle,yaw,width,height)
   const t=clamp((now-b.at)/880,0,1)
   b.node.style.opacity=1-ease(.22,1,t)
   b.node.style.setProperty('--incoming',theta+'rad')
   b.flare.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)'
  }
 }
 return {clear,add,update}
}

// The four arms share momentum. A fatal hit gets its own expanding layer,
// so the next target can register without cancelling the elimination.
export function strikeDelayMs(event,serial,contact,now,practice=false){
 // A practice hit arrives synchronously before its local swing begins.
 // On a slow link the hand will already be through contact by the reply.
 if(!Number.isInteger(event.swing))return 0
 if(practice)return 100
 return event.swing===serial?clamp(contact-now,0,100):0
}

export class HitMarker {
 constructor(){this.clear()}
 clear(){
  this.age=this.killAge=1
  this.alpha=this.chain=this.count=this.origin=0
  this.radius={x:0,v:0};this.turn={x:0,v:0}
 }
 push({amount,head,shield,kill}){
  if(!(amount>0))return
  this.chain=this.age<=.18?this.chain+1:1
  this.origin=this.alpha;this.age=0;this.count++
  this.head=head;this.shield=shield;this.fatal=kill
  const gain=Math.min(2,1+.16*(this.chain-1))
  this.radius.v=Math.min(900,this.radius.v+225*gain)
  this.turn.v=clamp(this.turn.v+400*gain*(this.count%2?1:-1),-1600,1600)
  if(kill){this.killAge=0;this.killHead=head}
 }
 step(dt,ads,reduced=false){
  this.age+=dt;this.killAge+=dt
  const drag=34*.56,frequency=Math.sqrt(34*34-drag*drag)
  spring(this.radius,0,drag,frequency,dt);spring(this.turn,0,drag,frequency,dt)
  this.alpha=(1-(1-this.origin)*Math.exp(-this.age/.012))*(1-ease(.135,.3,this.age))
  const radius=10+(reduced?0:clamp(this.radius.x,-3.75,15))
  const angle=reduced?0:clamp(this.turn.x,-22.5,22.5)*(1-.45*ads)
  const hit=!this.fatal&&this.alpha>0?{angle,radius,opacity:this.alpha,length:12,
   double:this.head,color:this.shield?'#9cd9ff':'#efe7d6'}:null
  const progress=clamp((this.killAge-.065)/.135,0,1)
  const travel=(reduced?6:60)*(1-(1-progress**2.4)**2)
  const kill=this.killAge<.2?{angle,radius:radius+travel,opacity:1-ease(.16,.188,this.killAge),
   length:12+3*ease(0,.05,this.killAge),double:this.killHead,color:'#ef9b52'}:null
  return {hit,kill}
 }
}

// World anchors are the shooter's confirmed contact points, never a live
// opponent transform. Group only adjacent hits on the same target and zone.
export class DamageLabels {
 constructor(){this.clear()}
 clear(){this.items=[];this.next=0}
 add(m,now){
  if(!(m.amount>0)||!m.to)return
  const found=this.items.findLast(a=>a.victim===m.victim)
  if(found&&!found.kill&&!m.kill&&!m.shield&&!found.shield&&found.head===m.head&&now-found.at<=150&&now-found.start<=240){
   found.amount+=m.amount;found.at=now;found.to=m.to
   return
  }
  if(this.items.length===24)this.items.shift()
  this.items.push({...m,at:now,start:now,lane:this.next++%4})
 }
 expire(now){
  for(let i=this.items.length-1;i>=0;i--)if(now-this.items[i].at>=650)this.items.splice(i,1)
 }
}

function damageDisplay(container,L){
 const labels=new DamageLabels(),pool=[]
 let visible=0
 function hideFrom(n){
  while(visible>n)pool[--visible].hidden=true
 }
 function draw(now,project,reduced){
  if(!labels.items.length)return
  labels.expire(now)
  let n=0
  const size=clamp(Math.min(innerWidth/76,innerHeight/48),13,27)
  for(const entry of labels.items){
   const p=project?.(entry.to)
   if(!p||Math.abs(p.z)>1||Math.abs(p.x)>=1||Math.abs(p.y)>=1)continue
   const t=clamp((now-entry.at)/650,0,1)
   const side=entry.lane%2?1:-1,offset=entry.shield||entry.head?3.1:2.2
   const x=(1+p.x)*innerWidth*.5+size*offset*side
   const y=(1-p.y)*innerHeight*.5-size*((entry.lane<2?1.4:3)+(reduced?0:2*t))
   const el=pool[n]??=container.appendChild(document.createElement('b'))
   const label=(entry.shield?L('破甲 ','BREAK '):entry.head?L('爆头 ','HEAD '):'')+entry.amount
   if(el.textContent!==label)el.textContent=label
   el.hidden=false;el.style.opacity=Math.min(1,(1-t)*3)
   el.style.color=entry.kill?'#ffd654':entry.shield?'#9cd9ff':entry.head?'#ff9767':'#fff'
   const pop=reduced?1:1+.23*(1-ease(0,.12,t))
   el.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+pop*(entry.kill?1.4:1.12)+')'
   n++
  }
  hideFrom(n);visible=n
 }
 return {draw,add:(entry,now)=>labels.add(entry,now),clear(){labels.clear();hideFrom(0)}}
}

export function hitDisplay(root,container,L){
 const numbers=damageDisplay(container,L)
 const marker=new HitMarker()
 const layer=()=>{
  const el=document.createElement('div')
  el.innerHTML='<i></i>'.repeat(4);el.hidden=true;root.append(el)
  return value=>{
   if(!value){if(!el.hidden)el.hidden=true;return}
   el.hidden=false
   el.className=value.double?'double':''
   el.style.color=value.color;el.style.opacity=value.opacity
   el.style.transform='rotate('+(45+value.angle)+'deg)'
   el.style.setProperty('--radius',value.radius+'px')
   el.style.setProperty('--length',value.length+'px')
  }
 }
 const hit=layer(),kill=layer()
 let active=false,last=0
 function render(now,ads,reduced,project){
  numbers.draw(now,project,reduced)
  if(!active)return
  const dt=Math.max(0,(now-last)*.001);last=Math.max(last,now)
  const frame=marker.step(dt,ads,reduced)
  hit(frame.hit);kill(frame.kill)
  if(marker.age>.38&&marker.killAge>.2)active=false
 }
 return {render,push(m,now){
  if(active)marker.step(Math.max(0,(now-last)*.001),0)
  else marker.clear()
  last=now;active=true;marker.push(m)
  for(const point of m.marks||[])numbers.add(point,now)
 },clear(){
  active=false;marker.clear();numbers.clear();hit(null);kill(null)
 }}
}
