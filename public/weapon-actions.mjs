import * as T from 'three/webgpu'
import {pumpPull} from './recoil.mjs'
import {sightHeight,aimDepth} from './sight-fit.mjs'
import {bowCant} from './archery.mjs'

// The first-person mount is reset every frame, before movement, reload,
// inspection and impulse. The optic centre is a real mesh-space dimension.
const handgun=id=>id===2||id===11
export function levelWeapon(gun,id,bits,ads,cant){
 const rest=1-ads,pistol=handgun(id)
 if(id===12){
  // Rotate the bow about its sight, not about the grip below the lens.
  const roll=-(cant??bowCant(0,ads)),h=sightHeight(id,bits)*ads
  gun.position.set(.15*rest+Math.sin(roll)*h,-.145*rest-Math.cos(roll)*h,-.479*rest-aimDepth*ads)
  gun.rotation.set(0,.125*rest,roll,'XYZ')
  return
 }
 gun.position.set((pistol?.151:.182)*rest,-(pistol?.152:.182)*rest-sightHeight(id,bits)*ads,
                  -.419+((bits&67?-aimDepth:-.362)+.419)*ads)
 gun.rotation.set(0,rest*.098,-.08*rest,'XYZ')
}

// The inspection track moves the held model and grip targets only.
// A trigger, aim transition, stow, reload or sprint always takes priority.
const smooth=(a,b,x)=>{
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
}
export class Inspection{
 constructor(){this.reset()}
 reset(){
  this.at=this.start=null;this.cancelled=true
  this.amount=this.arc=this.touch=this.check=0
 }
 step(state,t,dt,age){
  const at=state.inspectAt
  if(at!==this.at){
   this.at=at
   // Ignore key repeat instead of popping back to hip mid-inspection.
   if(this.cancelled||t-this.start>2.91){
    this.start=at
    this.cancelled=false
   }
  }
  if(!Number.isFinite(at)||at<=0||at>t+.04||t-this.start>3.1||state.reduced||state.spectating||state.ads>.02||
     state.run||state.loading||state.healing||state.swap>.1||state.loc?.climb||state.loc?.drop||age<.34)this.cancelled=true
  if(this.cancelled){
   const release=state.ads>.02||age<.24?60:24
   const settle=Math.exp(-release*dt)
   this.amount*=settle;this.arc*=settle
   this.touch*=settle;this.check=0
   if(this.amount<.0005)this.amount=this.arc=this.touch=0
  }else{
   // Lift, rotate toward the key light, roll to see the opposite side, settle.
   const x=t-this.start
   this.amount=smooth(0,.51,x)*(1-smooth(2.31,2.91,x))
   this.arc=(smooth(.49,1.08,x)-1.91*smooth(1.21,1.96,x)+.91*smooth(2.05,2.71,x))*this.amount
   // The BR-9 lever is on the opposite side of the receiver. Show it on
   // the second turn. Let the wrist arrive before any mechanism moves.
   const delay=state.weapon===6?.86:0
   this.touch=interval(x,.542+delay,.884+delay,1.292+delay,1.607+delay)
   this.check=interval(x,.88+delay,1.072+delay,1.169+delay,1.286+delay)
  }
  return this
 }
 pose(gun,id){
  if(!this.amount)return
  const short=id===2||id===11,heavy=id===7
  const a=this.amount,b=this.arc
  const right=Math.max(0,-b)
  gun.position.x-=(short?.117:heavy?.147:.134)*a-.071*b-.008*right
  gun.position.y+=(short?.122:heavy?.082:.107)*a+.016*b
  gun.position.z-=(short?-.018:heavy?.089:.064)*a+.019*b+(short?.065:0)*right
  gun.rotation.set(gun.rotation.x+.246*a+.078*b,gun.rotation.y+.378*a+.364*b-.32*right,
   gun.rotation.z-.31*a-.521*b+.216*right,'YXZ')
  // Break-action, pump and bolt-action guns stay in the support hand
  // through the turn. Let that elbow lead instead of rolling over its limits.
  if(id===5||id===6||id===10){
   const across=Math.max(0,b)
   gun.rotation.y-=.327*across
   gun.rotation.z+=.246*across
   gun.position.z-=.048*across
  }
  // Ease the small frames back upright before the free wrist reaches up.
  // The cylinder and slide remain visible above the knuckles.
  if(short){
   gun.rotation.z+=.891*this.touch
   gun.position.z-=.071*this.touch
   gun.position.x+=.027*this.touch
  }else if(id===7||id===10){
   gun.rotation.z+=.389*this.touch
   gun.position.z-=.024*this.touch
  }
 }
}

const interval=(v,a,b,c,d)=>smooth(a,b,v)*(1-smooth(c,d,v))
const emptyArm={pull:0,fan:0,hip:0,carry:0,rack:0,stroke:0,press:0,pump:0,latch:0,cover:0,belt:0}
// Time-normalized event curves are shared between local and network poses.
// The authoritative load time is external. Only the choreography changes.
export function reloadPhase(id,p,empty){
 if(!(p>0&&p<1))return emptyArm
 const belt=id===7,manual=id===6,pump=id===5,pistol=id===2
 // The belt pouch is retained even when no links remain. The box magazines
 // are retained for a tactical reload, released under gravity when empty.
 const release=empty&&!belt
 const pull=belt?interval(p,.25,.397,.483,.627)
  :release?interval(p,.077,.262,.416,.627):interval(p,.159,.353,.451,.697)
 const fan=belt?interval(p,.294,.421,.469,.573)
  :release?interval(p,.092,.232,.426,.561):interval(p,.215,.372,.441,.591)
 const hip=belt?interval(p,.342,.416,.47,.547)
  :release?interval(p,.104,.273,.397,.531):interval(p,.303,.407,.434,.54)
 const carry=belt?interval(p,.149,.242,.651,.739)
  :release?interval(p,.042,.182,.633,.726):interval(p,.02,.144,.712,.836)
 const rack=empty&&!manual&&!pump?(belt?interval(p,.806,.86,.947,.996)
  :interval(p,.677,.759,.874,.97)):0
 const stroke=!empty?0:belt?interval(p,.86,.912,.927,.957)
  :pump?interval(p,.757,.816,.847,.915)
  :manual?interval(p,.773,.819,.84,.894)
  :pistol?interval(p,.766,.818,.842,.872)
  :interval(p,.772,.832,.847,.889)
 const latch=manual&&empty?interval(p,.671,.754,.918,.988):0
 const press=empty?interval(p,.574,.62,.629,.682):interval(p,.65,.691,.696,.754)
 return {release,pull,fan,hip,carry,rack,stroke,press,latch,
  pump:pump?.074*stroke:0,cover:belt?interval(p,.041,.142,.741,.823):0,
  belt:belt?interval(p,.159,.225,.657,.719):0}
}

// All transform storage is local to one prop. In particular, assemblies do
// not share a spring clock or a magazine target with a spectator/other gun.
export function magazineCycle(root,mag,bolt){
 const origin=mag?.position.clone(),home=bolt?.position.clone()
 const lid=root.getObjectByName('F07_Lid'),belt=root.getObjectByName('F07_Belt')
 const beltSlot=belt?.position.clone()
 const shift=new T.Vector3(),pivot=new T.Vector3(),angle=new T.Quaternion(),e=new T.Euler()
 const result={shift,angle,travel:0,pump:0,cycle:0,lift:0,phase:emptyArm}
 return (id,p,fire,elapsed=10,rounds,empty=p>0&&rounds===0,inspect)=>{
  const heavy=id===7,manual=id===6,pistol=id===2
  const test=p||!inspect?0:inspect.check
  const phase=reloadPhase(id,p,empty)
  const {pull,hip,fan,stroke}=phase
  const down=pistol?.166:heavy?.234:.194
  shift.set(-(heavy?.117:.073)*fan-.039*hip,-pull*down-hip*.163+phase.press*.005,
    pull*(pistol?.041:-.039)+hip*(pistol?.016:.095))
  angle.setFromEuler(e.set((heavy?.14:pistol?.079:.188)*fan-.141*hip,
                         -.171*fan+.113*hip,-.173*fan+.23*hip,'YXZ'))
  if(mag){
   if(phase.release&&p<.345){
    // One magazine mesh, two non-overlapping visibility intervals. The spent
    // one clears the bottom of frame before the new one rises from the pouch.
    const u=smooth(.082,.36,p),gravity=Math.max(0,(p-.103)/.227)
    mag.visible=p<.314
    mag.position.copy(origin)
    mag.position.x+=.031*u
    mag.position.y-=.027*u+.721*gravity*gravity
    mag.position.z+=pistol?.046*u:-.07*u
    mag.rotation.set(-.51*u*u,.293*u,.21*u,'YXZ')
   }else{
    mag.position.copy(origin).add(shift);mag.quaternion.copy(angle)
    mag.visible=!phase.release||p>=.374
    if(test&&!pistol&&!heavy&&!manual&&id!==5)mag.position.y-=.004*test
   }
  }
  if(lid)lid.rotation.x=-1.164*phase.cover
  if(belt){
   // The first link is anchored to the moving fabric mouth. Lift the tail
   // out of the tray before pulling the pouch down. A short feed twitch is
   // tied to the shot, never accumulated from display frames.
   const feed=elapsed<.097&&!p?Math.sin(Math.PI*elapsed/.097):0
   pivot.copy(beltSlot).applyQuaternion(angle)
   belt.position.copy(shift).add(pivot)
   belt.quaternion.copy(angle)
   belt.rotateZ(.901*phase.belt+.056*feed+.069*test)
  }
  const cycle=manual?(p?phase.latch:Math.max(inspect?.touch||0,interval(elapsed,.126,.251,.631,.791))):0
  const lift=manual?(p?(empty?interval(p,.718,.768,.899,.947):0)
                      :Math.max(.482*test,interval(elapsed,.207,.293,.592,.672))):0
  const slide=p?stroke:manual?interval(elapsed,.29,.406,.457,.591):fire
  const pump=id===5?(p?phase.pump:pumpPull(elapsed)+.019*test):0
  // Pistol's slide stays open between the last shot and slide release.
  const lock=pistol&&rounds===0&&(p?empty&&p<=.842:elapsed>.035)
  const travel=id===5?pump:(manual?.085:pistol?.031:.046)*(lock?1:slide+(pistol?.42*test:0))
  if(bolt){
   bolt.position.copy(home);bolt.position.z+=travel
   if(manual)bolt.rotation.z=.877*lift
  }
  result.phase=phase;result.cycle=cycle;result.pump=pump;result.travel=travel;result.lift=lift
  return result
 }
}

export function presentAction(gun,state,motion){
 const {weapon:id,ads,loading,healing}=state
 const p=state.reload||0
 if(!(p>0)||id===12){
  if(healing){
   gun.position.y-=.256*loading;gun.position.z+=.045*loading
   gun.rotation.x-=.653*loading;gun.rotation.z-=.379*loading
  }
  return
 }
 const wheel=id===11,twin=id===10,light=id===2,heavy=id===7
 const phase=motion.phase||emptyArm
 const quick=state.emptyReload
 const take=interval(p,.004,heavy?.194:.228,quick?.839:.722,.993)
 const loft=interval(p,.091,.245,.512,quick?.714:.831)
 const cant=(quick?.832:.729)*take+.151*loft
 const small=state.reduced?.67:1
 // Occupy the lower-right quadrant throughout the turnover. A held aim
 // is blended out in this layer and restored exactly once the action seats.
 const x=(light||wheel?.151:.182)*(1-ads)
 const base=light||wheel?.152:.182
 const line=sightHeight(id,state.bits)
 gun.position.x+=((wheel?.146:light?.132:heavy?.191:.172)-x)*take+.011*loft
 gun.position.y+=(base*(1-ads)+line*ads-(wheel?.138:light?.081:heavy?.14:twin?.112:.098))*take+
                    (.036*loft+.011*phase.press-.012*phase.stroke)*small
 gun.position.z+=((state.bits&67?.008:-.057)*ads-(light?.012:wheel?.091:heavy?.109:.07))*take+.014*phase.press
 const pitchUp=(light?.139:wheel?.076:heavy?-.05:twin?.195:.102)
 gun.rotation.x+=(pitchUp*take+.061*loft+.024*phase.press-.051*phase.stroke)*small
 gun.rotation.y+=((light?.32:heavy?.197:.239)*take-.047*loft+.016*phase.rack)*small+.098*ads*take
 gun.rotation.z-=cant*(wheel?.526:heavy?.71:twin?.644:.906)*small+.08*ads*take
 if(phase.rack&&!light){
  // Counter-roll the receiver as the support hand comes over the rear.
  // Without this the watch and cuff pass directly through the aim line.
  gun.rotation.z+=.397*phase.rack*small
  gun.position.y-=.042*phase.rack
  gun.position.z-=.044*phase.rack
 }
 if(id===5&&quick){
  // Bring the fore-end into the shoulder plane before the chamber stroke.
  // Keeping the sideways magazine cant here rolls the supporting wrist back.
  const seat=interval(p,.663,.769,.863,.987)
  gun.rotation.z+=.482*seat*small
  gun.position.z-=.034*seat
  gun.position.y-=.027*seat
 }
}
