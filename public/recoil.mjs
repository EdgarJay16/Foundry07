// Recoil is measured in degrees in the catalogue and radians in commands.
// Family defines the mechanism. Each receiver has its own impulse and mass.
import {guns,clamp,mix} from './world.mjs'
import {receiverView,shotgunMotion} from './shot-motion.mjs'
import {recoilScale,sightSway} from './loadout.mjs'
import {wrap,maxPitch} from './controls.mjs'

const rad=Math.PI/180
export function ease(lo,hi,t){
 const u=clamp((t-lo)/(hi-lo),0,1)
 return u*u*(3-2*u)
}
export const pulse=(t,a,b,c)=>ease(a,b,t)*(1-ease(b,c,t))
const longPattern=[[-.15,.82],[.25,.9],[.45,1],[.7,1.05],[.55,1.08],[.15,1.12],[-.35,1.12],[-.65,1.12],[-.45,1.12],[.2,1.12]]
const shortPattern=[[-.25,1],[.30,1.04],[-.15,1.08],[.20,1.08]]

// Back stroke in metres, peak/return times in seconds. The bolt closes
// independently of aim recovery, including on a compensated shot.
const AK={family:'AK',mass:1,settle:.22,peak:.031,delay:.14,ads:.76,taper:3,sideCap:.66,
 // [attack, peak, end, travel in mm, muzzle rise, roll] in cycle fractions
 pulses:[[0,.26,.65,4.2,.22,-.38],[.42,.72,1,-4.6,-.12,.20]]}
const UMP={...AK,family:'UMP45',mass:.86,settle:.17,peak:.019,ads:.73,sideCap:.54,
 pulses:[[-.05,.12,.37,1.3,.56,-.36],[.22,.54,.92,-4.7,-.24,.62]]}
const belt={...AK,family:'M249',mass:1.28,settle:.34,peak:.024,ads:.79,sideCap:.98,taper:3.7,
 pulses:[[-.075,.20,.60,4.8,1.03,.72],[.29,.54,.78,-4,.32,-1.06],[.56,.78,1,4.9,.68,.63]]}
const M3={...AK,family:'M3',mass:1.07,settle:.25,delay:.14,ads:.76,pulses:[]}
const profiles={
 // Repeated impulses build towards cap, single shots can settle between reports.
 rifle:{...AK,climb:1.86,side:.29,ironYaw:1.12,cap:9.4,returnRate:6.9,stroke:.062,lift:2.1,bank:.38,settle:.26},
 carbine:{...AK,climb:1.10,side:.30,ironYaw:.84,cap:8.2,returnRate:6.4,stroke:.051,lift:1.72,bank:.34},
 heavy:{...AK,climb:1.59,side:.38,ironYaw:1.01,cap:10.2,returnRate:5.8,stroke:.061,lift:2.25,bank:.48,mass:1.12,settle:.27},
 smg:{...UMP,climb:.82,side:.21,ironYaw:.59,cap:5.4,returnRate:7.8,stroke:.033,lift:.78,bank:.37},
 pdw:{...UMP,climb:.71,side:.265,ironYaw:.49,cap:5.9,returnRate:8.4,stroke:.029,lift:.68,bank:.43,mass:.79,settle:.145},
 belt:{...belt,climb:.98,side:.42,ironYaw:1.16,cap:10.7,returnRate:5.2,stroke:.055,lift:1.13,bank:1.04},
 scatter:{...M3,climb:2.42,side:.14,cap:6.2,returnRate:8.7,stroke:.099,lift:13.4,twist:13.6,bank:4.8,shake:.98,pump:true},
 twin:{...M3,climb:3.08,side:.26,cap:7,returnRate:7.6,stroke:.103,lift:14.6,twist:14.1,bank:5.12,shake:1.05},
 // Independent manual action and sidearm, retaining the original bolt/slide rigs.
 bolt:{...AK,family:'bolt',climb:3.18,side:.16,cap:6,returnRate:6.6,stroke:.078,lift:4.15,bank:.89,mass:1.24,settle:.30,pulses:[]},
 pistol:{...UMP,family:'pistol',climb:1.08,side:.22,cap:5,returnRate:7.4,stroke:.036,lift:2.9,bank:.52,delay:.20,settle:.14,pulses:[]},
 revolver:{...UMP,family:'pistol',climb:2.28,side:.31,cap:6,returnRate:6.7,stroke:.056,lift:7.6,bank:.61,delay:.18,settle:.223,pulses:[]},
 bow:{...AK,family:'bow',climb:.31,side:.1,cap:.68,taper:.21,returnRate:9.8,stroke:.019,lift:.85,bank:.28,mass:.93,settle:.24,pulses:[]},
 blade:{family:'blade',mass:.9,settle:.1}
}
export const handling=guns.map(({id})=>Object.freeze(profiles[id]))

// Normalized post-collision speed. Independent rise/fall, separate from bloom.
// Shared by the server cone and the local gap while a new snapshot is in flight.
export function movementSpread(i,current,target,dt){
 const seconds=target>current?.07:handling[i].settle
 const left=(current-target)*Math.exp(-Math.log(20)*dt/seconds)
 return Math.abs(left)<.001?target:target+left
}
const consume=(input,kick)=>input*kick<0?Math.sign(input)*Math.min(Math.abs(input),Math.abs(kick)):0
const zeroPose=()=>({x:0,y:0,z:0,pitch:0,yaw:0,roll:0,cameraPitch:0,cameraYaw:0,bank:0,blur:0,age:Infinity})

// Guns with a manual action keep their action timing even with a brake fitted.
export function pumpPull(seconds){
 const t=seconds/guns[5].delay
 return .074*ease(.20,.44,t)*(1-ease(.50,.73,t))
}

export class WeaponRecoil {
 constructor(random=Math.random){
  this.random=random
  this.reset()
 }
 reset(weapon=-1){
  this.weapon=weapon
  this.age=Infinity
  this.pitch=this.yaw=this.count=this.brace=0
  this.history=[];this.hold=0
 }
 equip(i){
  if(i===this.weapon)return
  // Clear the mechanical action, settle the old aim over the draw animation.
  this.weapon=i;this.count=this.brace=0;this.age=Infinity;this.history.length=this.hold=0
 }
 advance(dt){
  if(dt<=0)return
  this.age+=dt
  const g=handling[this.weapon]
  const elapsed=this.count?clamp(this.age-g.delay,0,dt):dt
  const damping=Math.exp(-elapsed*(this.count?g.returnRate:27))
  this.pitch*=damping;this.yaw*=damping
  if(Math.abs(this.yaw)<1e-6)this.yaw=0
  if(this.pitch<1e-6)this.pitch=0
  this.brace*=Math.exp(-dt/.32)
  for(const h of this.history)h.age+=dt
  while(this.history.length&&this.history[0].age>(g.pump?guns[this.weapon].delay:.38))this.history.shift()
 }
 // Counter-steering consumes only opposing travel. Moving the mouse farther
 // than the kick moves the neutral point, so recovery can't pull below it.
 look(yaw,pitch,dx,dy){
  const x=consume(dx,this.yaw),y=consume(dy,this.pitch)
  this.yaw+=x;this.pitch+=y
  return {yaw:wrap(yaw+dx-x),pitch:clamp(pitch+dy-y,-maxPitch,maxPitch)}
 }
 // Outgoing commands and the sight sample this ray. The world camera
 // stays on the unmodified look angles.
 // Finish the eye follow before the earliest possible next shot, including
 // short cycles caused by fractional cadence. Never smooth mouse travel.
 aim(yaw,pitch){
  const h=this.history.at(-1)
  let x=this.yaw,y=this.pitch
  if(h&&h.age<h.follow){
   const t=h.age/h.follow
   const lag=(1-t)*(1+t-1.37*t*t)
   x-=h.turn*lag;y-=h.rise*lag
  }
  return {yaw:wrap(yaw+x),pitch:clamp(pitch+y,-1.51,1.51)}
 }
 // Called AFTER the trigger command leaves. Keep one record per actual
 // report, not per pellet, input sample or network acknowledgement.
 fire(i,bits,ads,pitch=0){
  this.equip(i)
  if(i===3)return
  const gun=guns[i],g=handling[i],interval=gun.delay
  const pistol=g.family==='pistol',ak=g.family==='AK'
  if(this.age>=Math.max(pistol?.32:.28,1.5*interval))this.count=0
  const steps=pistol?shortPattern:longPattern,loop=pistol?1:4,n=this.count++
  const [bias,gain]=steps[n<steps.length?n:loop+(n-loop)%(steps.length-loop)]
  const sample=this.random()*2-1,side=(sample<0?-1:1)*(.45+.55*Math.abs(sample))
  const {vertical,horizontal}=recoilScale(bits),brace=mix(1,g.ads,ads)
  // Capture the sight at trigger time. Changing optics or raising the gun
  // after a hip shot must not change the impulse already in progress.
  const sightYaw=ads&&g.ironYaw?g.ironYaw*sightSway(bits):0
  const cap=g.cap*rad*brace*vertical,space=Math.min(cap-this.pitch,1.51-pitch-this.pitch)
  const taper=1-ease(g.taper*rad*vertical,cap,this.pitch)
  const rise=clamp(g.climb*gain*brace*vertical*rad*taper,0,Math.max(0,space))
  const lateral=g.side*(side*.16-.38*bias)*(1-.45*ads)*horizontal*rad
  const sideCap=g.sideCap*rad*horizontal
  const turn=clamp(this.yaw+lateral,-sideCap,sideCap)-this.yaw
  const follow=Math.min(ak?.097:g.pump?.062:.043,Math.floor(interval*30)/30)
  const hip=ak&&n?(1-ease(.14,.25,this.age))*(1-ease(.04,.83,ads)):0
  const drive=clamp(1-.24*this.brace+.13*hip*side,.67,1.14)
  this.brace=clamp(this.brace+.29*hip,0,1)
  // Slow support-hand pressure during sustained hip fire. Capture its
  // starting value per shot so a stop or a new report cannot teleport it.
  this.hold=n?this.hold+this.age:0
  const previous=this.history.at(-1)
  const drift=previous?pressure(previous):0
  const target=hip*horizontal*ease(.16,1.02,this.hold)*Math.sin((this.hold+.16)*2*Math.PI/1.72)
  this.pitch+=rise;this.yaw+=turn
  this.history.push({age:0,variant:n%3,rise,turn,follow,side,hip,drive,drift,target,vertical,horizontal,ads,sightYaw,axial:.55+.45*vertical,repeat:n>0})
  if(this.history.length>10)this.history.shift()
  this.age=0
 }
 pose(ads,reduced=false){
  const out=zeroPose(),g=handling[this.weapon]
  out.age=this.age
  for(const h of this.history)applyImpulse(out,g,h,ads,guns[this.weapon].delay,reduced)
  if(this.history.length&&g.family==='AK'){
   const drift=pressure(this.history.at(-1))*(1-ads)
   out.x+=drift*.0027;out.yaw+=drift*rad*1.02;out.roll+=drift*rad*.34
   out.cameraYaw+=drift*rad*.42
  }
  // Leave room between the rear stock and the near clip plane.
  out.z=clamp(out.z,-.024,.104)
  const limit=(g?.family==='M3'?5.5:1.66)*rad
  out.bank=clamp(out.bank,-limit,limit)
  if(reduced){
   out.bank=out.cameraPitch=out.cameraYaw=0
   out.roll*=.36
  }
  return out
 }
}

const pressure=h=>mix(h.drift,h.target,1-Math.exp(-h.age*10.5))*(1-ease(.14,.32,h.age))
const decayPulse=(t,peak,shape=1)=>Math.pow(t/peak*Math.exp(1-t/peak),shape)
const wave=(t,speed,drag)=>Math.sin(speed*t)*Math.exp(-drag*t)

function applyImpulse(out,g,h,aim,period,reduced){
 const t=h.age,ak=g.family==='AK',heavy=g.family==='M249'
 if(g.family==='M3')return shotgunMotion(out,g,h,aim,period)
 const free=1-aim
 const release=1-ease(.26,.38,t),load=h.drive*(h.repeat?.84:1)*release
 const stock=decayPulse(t,g.peak,ak?2:1)
 const muzzle=decayPulse(t,ak?.056:g.peak*1.58,ak?2:1)
 const weight=h.hip*free,seat=pulse(t,0,.055,.20)
 const wrist=wave(t,32/g.mass,16/g.mass)
 // AK hip burst: shoulder compression carries through reports while the
 // bolt and barrel oscillate around the rear support on different clocks.
 const thrust=ak?(.76*stock+.4*seat-.056*pulse(t,.13,.19,.29)):stock
 const drive=mix(thrust,.40*wave(t,63,22)+1.06*wave(t,10,9),weight)
 const rise=mix(muzzle-.23*pulse(t,.124,.18,.275),3*wave(t,50,38)+.56*wave(t,14,9),weight)
 out.z+=g.stroke*drive*load*h.axial*(1-.49*aim)
 out.pitch+=rad*g.lift*rise*load*h.vertical*(1-.80*aim)
 out.y+=weight*.004*wave(t,14,9)*load
 const lateral=h.side*h.horizontal*load
 const swing=wave(t,heavy?27:38,heavy?14:18)
 out.x+=.008*swing*lateral*(1-.69*aim)
 out.yaw-=rad*(.28*swing+.23*weight*wave(t,14,9))*lateral*(1-.6*aim)
 out.roll+=rad*(1.42*wrist*free+.46*swing)*lateral
 if(ak||heavy||g.family==='UMP45')receiverView(out,g,h,aim,period,reduced)
 else out.bank+=rad*g.bank*wave(t,83,26)*lateral*(1-.56*aim)
 out.blur=Math.max(out.blur,stock*load*g.stroke)
 for(const [start,peak,end,mm,lift,roll] of g.pulses){
  const a=pulse(t/Math.min(period,.11),start,peak,end)*load
  out.z+=a*mm*.001*h.axial*(1-.32*aim)
  out.pitch+=a*lift*rad*h.vertical*(1-.73*aim)
  out.roll+=a*roll*rad*h.side*h.horizontal*(1-.55*aim)
 }
}
