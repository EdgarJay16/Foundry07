// Weapon-space motion only. Never feed the wrist or bob back into the aim ray.
import {clamp,mix} from './world.mjs'
import {ease,handling} from './recoil.mjs'
import {wrap} from './controls.mjs'

const tau=2*Math.PI
const follow=(value,target,k,dt)=>mix(value,target,1-Math.exp(-k*dt))

// Closed form of a damped spring. Retain both position and velocity when
// the player reverses direction, even with irregular display intervals.
export function spring(s,target,drag,frequency,dt){
 const x=s.x-target,v=s.v,t=frequency*dt,decay=Math.exp(-drag*dt)
 const c=Math.cos(t),w=Math.sin(t)/frequency
 s.x=target+decay*(x*c+(v+drag*x)*w)
 s.v=decay*(v*c-(v*drag+x*(drag*drag+frequency*frequency))*w)
}

export class GunMotion {
 constructor(){this.clear()}
 clear(){
  this.owner=null;this.weapon=-1
  this.phase=this.gait=this.forward=this.trail=this.run=this.raised=0
  this.climb=this.fall=this.impact=this.pan=this.nod=this.still=0
  this.breath=this.effort=0
  this.landAge=1
  this.lean={x:0,v:0}
 }
 step(state,dt,time){
  const {id,weapon,loc:p,ads,loading=0,swap=0,impulse}=state
  const g=handling[weapon],rate=1/g.mass,compact=g.family==='UMP45'
  const yaw=state.turnYaw??state.yaw,pitch=state.turnPitch??state.pitch
  const delta=Math.hypot(p.x-this.x,p.z-this.z)
  if(this.owner!==id||this.weapon!==weapon||delta>Math.max(.65,dt*18)||dt>.2||dt<0||p.drop||p.climb){
   this.clear();this.owner=id;this.weapon=weapon
   this.yaw=yaw;this.pitch=pitch;this.height=p.y
   this.x=p.x;this.z=p.z
   dt=0
  }
  const age=impulse?.age??Infinity,grounded=!p.vy&&!p.drop&&!p.climb
  // Foundry resolves collisions into vx/vz. Spectators get interpolated
  // coordinates instead. Walking into a wall cannot advance the gait.
  const vx=p.vx??(dt?(p.x-this.x)/dt:0),vz=p.vz??(dt?(p.z-this.z)/dt:0)
  const speed=grounded?Math.min(7.6,Math.hypot(vx,vz)):0
  const sn=Math.sin(yaw),cs=Math.cos(yaw),norm=speed>.06?1/Math.max(5.15,Math.hypot(vx,vz)):0
  const side=(cs*vx+sn*vz)*norm,ahead=(sn*vx-cs*vz)*norm
  const busy=Math.max(loading,swap,p.climb?1:0)
  const sprint=state.run&&grounded&&!busy&&ads<.12&&age>.09
  const goal=sprint?ease(0,6.71,speed):0
  if(dt>0){
   // Integrate the phase so a change in energy never snaps the wrists.
   const fatigue=clamp(1-(p.stamina??100)/100,0,1)
   this.effort=follow(this.effort,fatigue,fatigue>this.effort?3:1.6,dt)
   this.breath=(this.breath+dt*(1.66+1.86*this.effort))%tau
   this.forward=follow(this.forward,ahead,16*rate,dt)
   this.trail=follow(this.trail,ahead,6.5*rate,dt)
   spring(this.lean,side,21*rate,18.7*rate,dt)
   this.gait=follow(this.gait,Math.min(1,speed/5.15),16*rate,dt)
   this.run=follow(this.run,goal,(goal>this.run?18:8.5)*rate,dt)
   // Complete a single sprint exit even if the next SMG round lands
   // during the lift. A second shot must not pull the gun down again.
   if(this.run<.001)this.raised=0
   else if(sprint)this.raised=Math.max(0,this.raised-dt/.09)
   else if(this.raised||age<.09)this.raised=Math.min(1,this.raised+dt/.115)
   const stride=3.1+(compact?1.1:.65)*this.run
   this.phase=(this.phase+tau*dt*Math.min(2.15,speed/stride))%tau
   const height=p.y-this.height
   const grade=Math.abs(height)<.45?clamp(height/dt/5,-1,1):0
   this.climb=follow(this.climb,grade,14*rate,dt)
   if(!grounded)this.fall=Math.max(this.fall,-(p.vy||0))
   else if(this.fall){
    this.impact=clamp((this.fall-1.5)/6,0,1);this.fall=this.landAge=0
   }
   this.landAge+=dt*rate
   this.pan=follow(this.pan,clamp(wrap(yaw-this.yaw)/dt,-3,3),18*rate,dt)
   this.nod=follow(this.nod,clamp((pitch-this.pitch)/dt,-3,3),18*rate,dt)
   this.still=grounded&&speed<.06&&age>.42&&ads<.15&&!busy&&Math.abs(this.pan)+Math.abs(this.nod)<.15?this.still+dt:0
  }
  this.yaw=yaw;this.pitch=pitch;this.height=p.y;this.x=p.x;this.z=p.z
  const scale=(state.reduced?.24:1)*(1-busy),free=scale*(1-ease(0,.9,ads))
  const sight=scale*ease(.6,1,ads)*(g.family==='M249'?.84:1)
  const ready=this.raised*this.raised*(2.28-1.28*this.raised)
  const run=Math.min(ease(0,1,this.run),1-ready)*free
  const lean=this.lean.x,brake=this.forward-this.trail
  const sway=Math.sin(this.phase+.22),step=Math.cos(2*this.phase+.45)
  const settle=.55+.45*ease(.09,.23,age)
  const walk=this.gait*(1-this.run)*free*settle
  const land=2.2*this.impact*Math.exp(-10.8*this.landAge)*Math.sin(17.6*this.landAge)
  const idle=free*(.46+.54*ease(.18,.94,this.still))*(1-.55*this.gait)*(1+.9*this.effort)
  const rise=Math.sin(this.breath)+.16*Math.sin(2*this.breath+.36)
  const x=(.014*walk+.023*run)*sway+free*(-.016*lean-.004*this.pan)+.0022*idle*Math.sin(this.breath-.84)
  const y=(.009*walk+.012*run)*step+free*(-.017*land-.013*this.climb-.003*this.nod)+.0037*idle*rise
  // Counter-rotate about a point down the bore. Sights follow a much
  // shorter arc at full ADS. The compact low-ready crosses the chest.
  return {
   x:x-(compact?.198:.046)*run+.002*sight*(this.gait*sway-lean),
   y:y-(compact?.032:.053)*run+.0012*sight*this.gait*step,
   z:run*(compact?.067:.041)+free*(.019*brake+.009*land)+.007*run*Math.sin(2*this.phase+.8),
   pitch:-y*.52+run*(-.225+.041*step+.023*sway)-free*(.042*land+.017*this.climb+.004*this.nod),
   yaw:x*.52+run*((compact?.25:.234)-.059*sway)+.003*free*this.pan+.0015*sight*lean,
   roll:run*((compact?.281:-.25)-.093*Math.sin(this.phase-.38))+
    free*(-.056*lean+.026*brake-.01*this.pan)+.018*walk*sway+.006*sight*lean
  }
 }
}
