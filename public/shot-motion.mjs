// Eye-space feedback is sampled after gameplay aim. Angles in the tables are
// degrees, time is milliseconds and a positive local Z moves toward the eye.
const rad=Math.PI/180
const mix=(a,b,x)=>a+(b-a)*x
const smooth=x=>(x<=0?0:x>=1?1:x*x*(3-2*x))

// Shape-preserving Hermite interpolation with unevenly spaced keyframes.
// Stop at direction changes so low frame rates cannot exaggerate reversals.
function slope(a,b,c,k){
 if(!a||!c)return 0
 const l=(b[k]-a[k])/(b[0]-a[0]),r=(c[k]-b[k])/(c[0]-b[0])
 return l*r>0?2*l*r/(l+r):0
}
function sample(keys,t,k){
 let i=0
 while(i+2<keys.length&&keys[i+1][0]<t)i++
 const a=keys[i],b=keys[i+1],span=b[0]-a[0],u=(t-a[0])/span
 if(u<=0)return a[k]
 if(u>=1)return b[k]
 const l=slope(keys[i-1],a,b,k),r=slope(a,b,keys[i+2],k)
 return mix(a[k],b[k],smooth(u))+span*u*(1-u)*(l*(1-u)-r*u)
}

// Fraction of a receiver's peak roll, hip and sighted. The belt system
// has a second positive pulse as the next round seats.
const roll={
 AK:[[0,0,0],[19,.42,.38],[40,1,1],[54,.72,.65],[71,.11,.12],[82,-.16,-.14],[99,0,0]],
 UMP45:[[0,0,0],[10,1,1],[19,.71,.56],[29,.06,-.08],[41,-.32,-.34],[60,.1,.09],[74,0,0]],
 M249:[[0,0,0],[9,.78,.74],[19,1,1],[32,.24,.19],[43,-.39,-.46],[51,-.13,-.1],[62,.5,.54],[71,.17,.14],[82,0,0]]
}
// Signed horizontal travel over one short firing cycle. A carbine leans
// and returns, a compact action snaps back early, and the belt feed checks
// once more. Values are normalized so each weapon sets its own peak in degrees.
const sightSwing={
 AK:[[0,0],[.32,1],[.53,.08],[.74,-.59],[1,0]],
 UMP45:[[0,0],[.24,1],[.48,.10],[.68,-.49],[1,0]],
 M249:[[0,0],[.27,1],[.46,.06],[.65,-.72],[.86,.20],[1,0]]
}
export function receiverView(out,g,h,ads,interval,reduced){
 const track=roll[g.family]
 if(!track)return
 const age=h.age*1000,free=1-ads
 const phase=age/Math.min(100,interval*1000)
 const hip=h.hip*free
 const side=h.side*h.horizontal
 if(h.sightYaw&&!reduced){
  const cycle=h.age/Math.max(.092,Math.min(interval,.15))
  const sight=smooth((Math.min(ads,h.ads)-.6)/.36)
  if(cycle<1&&sight){
   const swing=rad*h.sightYaw*side*sight*sample(sightSwing[g.family],cycle,1)
   // Shift the sight with the scene and let the muzzle lag slightly.
   // Only the rendered camera and weapon move, never the outgoing aim ray.
   out.cameraYaw+=swing
   out.x+=swing*.10
   out.yaw-=swing*.16
  }
 }
 if(age<track.at(-1)[0]){
  const tilt=mix(sample(track,age,1),sample(track,age,2)*.44,ads)
  out.bank+=rad*g.bank*tilt*side*(1-hip)*(h.repeat?.86:1)
 }
 if(g.family!=='AK')return
 if(phase<1){
  const pulse=16*phase**2*(1-phase)**2
  const pressure=1-smooth((h.rise/rad-.16)/1.22)
  out.cameraPitch+=rad*pulse*h.vertical*(1-.55*ads)*(.17+hip*(.16+.33*pressure))
  out.cameraYaw-=rad*pulse*hip*.36*side
 }
 if(!hip||age>300)return
 const t=Math.max(0,phase*.1-.028)
 const strike=Math.sin(54*t)*Math.exp(-12*t)*smooth(t/.021)
 const rock=Math.sin(10*h.age)*Math.exp(-7*h.age)*(1-Math.exp(-32*h.age))
 out.bank+=rad*hip*h.horizontal*(1.48*strike*h.drive+1.16*rock*h.side)*(1-smooth((age-210)/90))
}

// SG-8 and TW-2 share a shoulder impact. A pump has time to carry the
// sight up, lean over, then check back as the fore-end seats. The twin
// must be level for the next barrel and has no pump phase.
const hip=[
 [0,0,0,0],[32,-8.9,-1.1,-.25],[66,-4.55,1.55,-1],[96,-.84,2.56,-.47],
 [134,2.71,-.64,.17],[165,4.92,-1.53,-.32],[204,7.26,.31,-.38],
 [240,9.38,.81,-.06],[299,11.05,-.21,.04],[365,9.82,.1,-.03],
 [439,6.37,0,0],[522,1.85,-.09,.015],[571,.12,-.33,.03],
 [632,-1.37,-.09,-.14],[666,-1.48,.05,-.02],[705,-1.12,.19,.1],
 [769,-.24,.06,.02],[804,0,0,0]
]
const sight=[
 [0,0,0,0],[33,-4.21,4.02,-.15],[66,-10.02,.51,-.77],[101,-5.48,-2.38,.17],
 [133,.81,-.22,.57],[166,4.02,.85,-.12],[208,5.51,.31,-.26],
 [247,6.83,-.34,.06],[301,7.84,-.13,.02],[376,7.1,-.04,-.02],
 [463,4.32,-.06,0],[536,2.78,.12,.17],[599,1.53,-.29,-.16],
 [671,.88,.14,.1],[741,.35,.06,.04],[804,0,0,0]
]
// Alternate the early lateral check, never randomize time per rendered frame.
const reversals=[
 null,
 [[0,0,0,0],[34,-7.91,-.55,-.27],[66,-6.75,-2.17,.54],[107,2.11,.29,-.41],[141,4.36,1.5,-.42],[197,7.06,-1.48,.25],[260,10,-.75,.1]],
 [[0,0,0,0],[32,-5.24,.62,.81],[67,-7.16,1.61,-.45],[96,-5.86,.15,-.76],[132,1.28,-2.37,-.12],[170,5.38,-1.18,.19],[260,9.55,-1.12,.06]]
]
const sightReversals=[
 null,
 [[0,0,0,0],[33,-1.47,3.53,.26],[65,-2.77,.61,-.74],[101,-5.82,-2.83,-.22],[140,-3.36,-1.04,.24],[205,3.52,.4,-.11],[260,7.16,-1.08,-.18]],
 [[0,0,0,0],[32,-5.16,.1,.42],[65,-8.57,-.82,.47],[97,-6.39,-1,0],[138,.22,1.53,-.16],[196,3.21,-.53,.12],[260,7.04,.08,-.06]]
]
// Gun coordinates independent of the horizon: x/y in mm, normalized
// shoulder travel, normalized pitch, yaw in degrees and normalized roll.
const low=[
 [0,0,0,0,0,0,0],[32,20,-30,.64,.51,.68,.4],[68,31,-12,1,1,3.2,.83],
 [102,11,-28,.93,.94,-2.31,.8],[160,-1,9,.53,.61,-.35,1],
 [220,1,20,.36,.54,-1.64,.83],[298,-5,23,.21,.6,-2.77,.66],
 [387,-6,22,.14,.36,-2.1,.32],[491,-3,13,.07,.18,-1.61,.18],
 [551,7,1,.025,.03,-1.82,-.37],[604,17,-11,-.02,-.1,-.71,-.66],
 [663,10,-6,-.014,-.16,-1.18,-.41],[747,1,-1,0,-.02,-.1,-.04],[803,0,0,0,0,0,0]
]
const high=[
 [0,0,0,0,0,0,0],[33,4,-7,.76,.38,-1.23,.01],[67,10,17,.93,.58,-.39,.08],
 [99,1,7,.72,.55,.77,.29],[149,9,14,.32,.21,-.53,.02],
 [210,1,11,.2,.17,.07,.21],[306,4,7,.06,.13,-.18,-.01],
 [448,0,2,.01,.05,.1,.05],[504,7,0,0,0,.1,.3],
 [603,9,-4,-.07,-.04,.57,.92],[662,7,-3,-.04,-.04,.15,.69],
 [757,2,-1,0,0,-.01,.1],[803,0,0,0,0,0,0]
]

export function shotgunMotion(out,g,h,ads,period){
 if(h.age>=period)return
 const ms=h.age*1000,manual=g.pump,slot=h.variant
 const t=ms<=110?ms:110+(ms-110)*(manual?710:182)/(period*1000-110)
 const settle=manual?1-smooth((h.age-period+.05)/.025):1-smooth((ms-105)/(period*1000-119))
 const alt=slot?1-smooth((t-186)/101):0
 const sighted=smooth(ads)
 const camera=k=>{
  let a=sample(hip,t,k),b=sample(sight,t,k)
  if(alt){
   a=mix(a,sample(reversals[slot],t,k),alt)
   b=mix(b,sample(sightReversals[slot],t,k),alt)
  }
  return mix(a,b,sighted)*settle*(k===1?h.vertical:h.horizontal)*rad
 }
 out.cameraPitch+=camera(1)*g.shake
 out.cameraYaw+=camera(2)*g.shake
 out.bank+=camera(3)*g.bank
 const gain=1-smooth((t-110)/90)
 const tilt=mix(1,h.vertical,gain),side=mix(1,h.horizontal,gain),push=mix(1,h.axial,gain)
 const body=k=>mix(sample(low,t,k),sample(high,t,k),ads)*settle
 const snap=alt*Math.sin(Math.min(1,t/130)*Math.PI)
 out.x+=(body(1)+snap*(slot===1?4:-7))*.001*side
 out.y+=(body(2)-snap*(slot===1?9:4))*.001*tilt
 out.z+=body(3)*g.stroke*push
 out.pitch+=rad*g.lift*body(4)*tilt*(1+snap*(slot===1?.11:-.09))
 out.yaw+=rad*(body(5)+snap*(slot===1?-2.2:1.27))*side
 out.roll+=rad*g.twist*body(6)*side
 out.blur=Math.max(out.blur,Math.max(0,body(3))*g.stroke*push)
}

// Match angular screen travel across the different world FOV and optics.
// These rotations never feed back into the trigger, mouse or movement inputs.
export function applyViewKick(camera,pose,ads){
 if(!pose)return
 const ratio=Math.tan(camera.fov*rad/2)/Math.tan(mix(82,65,ads)*rad/2)
 if(pose.cameraYaw)camera.rotateY(Math.atan(Math.tan(pose.cameraYaw)*ratio))
 if(pose.cameraPitch)camera.rotateX(Math.atan(Math.tan(pose.cameraPitch)*ratio))
 if(pose.bank)camera.rotateZ(pose.bank)
}
