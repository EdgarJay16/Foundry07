import * as T from 'three/webgpu'
import {clamp} from './world.mjs'
import {itemAction} from './support.mjs'

const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
const turn=(x=0,y=0,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const smooth=(t,a,b)=>{const v=clamp((t-a)/(b-a),0,1);return v*v*(3-2*v)}
const span=(t,a,b,c,d)=>smooth(t,a,b)*(1-smooth(t,c,d))
const plateLeft=V(-.454,-.343,-.107),medLeft=V(-.459,-.201,-.24),outside=V(.481,-.385,-.032)
const up=V(0,1,0)
const armNames={L:['HumerusL','RadiusL','PalmL'],R:['HumerusR','RadiusR','PalmR']}

// Progress is from the authoritative use timer, not another local animation
// clock. A spectate cut, interruption or packet skip therefore has no queue
// to drain before the player can shoulder the weapon again.
const gripPlate={
 ThumbL0:[-.053,-.469,.153],ThumbL1:[-.081,-.149,.043],
 ThumbR1:[0,.374,0],IndexR1:[0,-.08,0],IndexR2:[0,-.072,0],
 MiddleR2:[0,-.744,0],RingR2:[0,-.81,0],LittleR2:[0,-.867,0]
}
const gripRoll={ThumbR0:[0,0,-.16],ThumbR1:[0,-.184,0],MiddleR2:[0,-.07,0],RingR2:[0,-.14,0],LittleR2:[0,-.26,0]}
const gripPouch={
 ThumbR1:[0,.41,0],MiddleR2:[0,-.78,0],RingR2:[0,-.84,0],LittleR2:[0,-.92,0],
 ThumbL0:[-.093,-.107,.056],ThumbL1:[-.075,.019,.083]
}
for(const [j,name] of ['Index','Middle','Ring','Little'].entries()){
 for(let k=0;k<3;k++){
  const tip=name+'L'+k
  gripPlate[tip]=[0,0,0]
  gripPouch[tip]=[0,k===0?.037*(j-2):0,[-.095,.02,.083][k]+.077*j]
 }
}
for(const [key,axis] of Object.entries(gripPouch))if(/L\d$/.test(key))gripRoll[key]=axis
export function aidMotion(model,kit,fp){
 if(!kit)return null
 const {root,rest,bones}=model
 const set=kit.clone(),tools=Object.fromEntries(set.children.map(o=>[o.name.slice(4),o]))
 const dressing=tools.dressing
 set.visible=false
 root.add(set)
 let prop=null,p=0,amount=0,heavy=false,plate=false
 let previous=null
 const compile=angles=>Object.entries(angles).map(([key,axis])=>{
  const {rot,local}=rest[key]
  return [bones[key],Q(),local.clone().multiply(rot.clone().invert()).multiply(turn(...axis)).multiply(rot)]
 })
 let grasping,dressingHand,rollingHand
 function release(){
  if(!previous)return
  for(const [bone,before] of previous)bone.quaternion.copy(before)
  previous=null
 }
 function clear(){
  release()
  if(prop)prop.visible=false
  set.visible=dressing.visible=false
  prop=null;amount=0
 }
 function lower(subject,gun){
  const use=subject.use
  const item=use&&itemAction(use)
  if(!item||!tools[use]||subject.healing===false||subject.hp<=0||subject.drop||!(subject.useProgress>=0||subject.heal>0)){
   if(prop)clear()
   gun.visible=true
   return
  }
  if(prop!==tools[use]){
   clear();prop=tools[use]
   heavy=use==='heavyPlate';plate=heavy||use==='plate'
  }
  p=clamp(Number.isFinite(subject.useProgress)?subject.useProgress:1-subject.heal/item.duration,0,1)
  const holster=span(p,0,.121,.881,1)
  amount=span(p,.065,.163,.835,.953)
  gun.position.y-=(fp?.347:.323)*holster
  gun.rotateX(-.42*holster)
  gun.visible=p<.116||p>.887
  set.visible=amount>0
  prop.visible=p>.121&&p<.857
  dressing.visible=false
 }
 function local(key){return root.worldToLocal(model.world(key))}
 function reach(side,wrist,rot){
  const chain=armNames[side],end=chain[2]
  const start=local(end)
  const pos=start.lerp(wrist,amount)
  const orient=root.quaternion.clone().invert().multiply(bones[end].getWorldQuaternion(Q())).multiply(rest[end].rot.clone().invert())
  orient.slerp(rot,amount).premultiply(root.quaternion)
  if(fp){
   // The same bind-space glove frames used on the weapon, but opposing
   // elbows on the draw. Keep the left wrist clear of the forearm watch.
   const target=side==='R'?outside:plate?plateLeft:medLeft
   const pole=amount===1?target.clone():local(chain[1]).lerp(target,amount)
   model.chain(chain,root.localToWorld(pos),root.localToWorld(pole),orient)
  }else model.arms.grasp(side,root.localToWorld(pos),orient)
 }
 function platePose(origin,tilt){
  const draw=smooth(p,.118,heavy?.355:.311)
  const align=smooth(p,.297,.526)
  const seat=smooth(p,.48,heavy?.749:.713)
  const push=span(p,.696,.737,.752,.792)
  const clear=smooth(p,.78,.894)
  const weight=heavy?1:.65
  const shift=weight*(Math.sin(draw*Math.PI)*.016+Math.sin(align*Math.PI)*.013)
  const offset=fp?V(.122-.129*draw+.021*align+shift,
   -.51+(heavy?.343:.371)*draw-.013*align-.128*seat-.033*push-.176*clear,-.23-.21*draw+.01*align+.143*seat):
   V(.216-.19*draw-.032*align+shift,-.321+.469*draw-.057*align-.143*seat-.028*push-.176*clear,
    -.173-.21*draw+.06*align+.118*seat)
  const angle=turn((fp?-.19:-.102)+.163*align-.197*seat+.062*push,
   -.63+.74*draw-.16*align+.09*seat,.47-.559*draw+.138*align-.094*seat+.055*push)
  prop.position.copy(origin).add(offset.applyQuaternion(tilt))
  prop.quaternion.copy(tilt).multiply(angle)
  const half=heavy?.116:.096,top=heavy?.053:.04
  const left=turn(1.38,.315,-.014),right=turn(.032,.152,-.014)
  for(const side of ['L','R']){
   const support=side==='L',grip=support?left:right
   const center=support?V(.08,.047,-.081):V(-.059,.004,-.107)
   const edge=V((support?-1:1)*(half-.004),top+(support?-.008:-.009),0)
   const wrist=edge.sub(center.applyQuaternion(grip)).applyQuaternion(prop.quaternion).add(prop.position)
   reach(side,wrist,prop.quaternion.clone().multiply(grip))
  }
 }
 function carePose(origin,tilt){
  const roll=prop===tools.wrap
  const draw=smooth(p,.089,.293),rest=smooth(p,.759,.892)
  const present=draw*(1-rest)
  const pull=span(p,.243,.391,.729,.848)
  const beat=span(p,.37,.401,.442,.492)+span(p,.557,.59,.638,.698)
  const tighten=span(p,.661,.714,.737,.785)
  const sweep=Math.sin(smooth(p,.319,.733)*Math.PI*(roll?4:2))
  const wrist=fp?V(-.131+.213*present,-.461+.349*present-.018*beat,-.258-.14*present):
   V(-.182+.239*present,-.244+.317*present-.01*beat,-.213-.174*present)
  const rotation=Q().setFromAxisAngle(V(.93,.24,-.26).normalize(),(.86+.243*pull+.124*sweep)*present)
  rotation.multiply(turn(.054,-.653+.094*sweep,-.135+.109*beat))
  reach('L',wrist.applyQuaternion(tilt).add(origin),tilt.clone().multiply(rotation))
  // Derive the dressing contact from the *solved* arm, not an ideal wrist.
  // This keeps it wrapped on the sleeve in a crouch, during a lean or at LOD.
  const elbow=local('RadiusL'),palm=local('PalmL')
  const axis=palm.clone().sub(elbow).normalize()
  const contact=elbow.clone().lerp(palm,.435)
  dressing.position.copy(contact)
  dressing.quaternion.setFromUnitVectors(up,axis)
  dressing.visible=p>(roll?.381:.46)&&p<.845
  // The moulded cuff is slimmer than the ripstop closer to the elbow.
  // At 43.5% along RadiusL the two meshes measure 91 and 78 mm.
  const radius=fp?1.393:1.258
  dressing.scale.set(radius,.34+.66*smooth(p,roll?.38:.46,roll?.687:.61),radius)
  const take=V(.19-.142*draw,-.376+.285*draw,-.205-.084*draw)
  if(!fp)take.y+=.099
  const start=take.applyQuaternion(tilt).add(origin)
  const normal=V(.045,.778,.63).applyQuaternion(tilt)
  normal.addScaledVector(axis,-normal.dot(axis)).normalize()
  normal.applyAxisAngle(axis,(roll?.695:.22)*sweep+.138*tighten)
  const squeeze=(roll?.127:.135)-.009*beat-.011*tighten-(fp?0:.01)
  prop.position.copy(start).lerp(contact.clone().addScaledVector(normal,squeeze).addScaledVector(axis,(roll?.029:.021)*sweep),pull)
  prop.position.y-=rest*.205
  prop.quaternion.copy(tilt).multiply(turn(-.206+.036*beat,.44-.293*pull,-.34+.49*pull+.09*sweep))
  if(roll){prop.scale.set(1.07,1.26,1.07);prop.quaternion.slerp(dressing.quaternion,pull)}
  const orientation=tilt.clone().multiply(turn(.06+.086*beat,.38+.136*pull,-.35-.33*pull))
  const hold=V(.067,-.011,.098).applyQuaternion(orientation)
  if(!roll)hold.add(V(.048,.006,0).applyQuaternion(prop.quaternion))
  reach('R',prop.position.clone().add(hold),orientation)
 }
 function pose(){
  if(!set.visible)return
  const origin=fp?V():local('Chest')
  const tilt=fp?Q():root.quaternion.clone().invert().multiply(bones.Chest.getWorldQuaternion(Q())).multiply(rest.Chest.rot.clone().invert())
  if(plate)platePose(origin,tilt)
  else carePose(origin,tilt)
  previous=plate?(grasping??=compile(gripPlate)):prop===tools.wrap?(rollingHand??=compile(gripRoll)):(dressingHand??=compile(gripPouch))
  for(const [bone,before,target] of previous){
   before.copy(bone.quaternion)
   bone.quaternion.slerp(target,amount)
  }
 }
 return {lower,pose,clear,release}
}
