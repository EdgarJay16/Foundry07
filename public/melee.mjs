// Visual variants of inventory slot 3. Reach and hit tests are independent
// of every mesh, wrist target and animation in this module.
import * as T from 'three/webgpu'

const cache=new WeakMap()
const names=['F07_weapon','F07_Sabre','F07_Skillet','F07_Squeak']
export const meleeId=value=>Number.isInteger(value)&&value>=0&&value<4?value:0

export function selectMelee(root,value,far=false){
 let list=cache.get(root)
 if(!list){
  list={nodes:[],heads:[],index:-1}
  for(const suffix of ['', '_LOD']){
   for(const name of names)list.nodes.push(root.getObjectByName(name+suffix))
   const pad=root.getObjectByName('F07_Pad'+suffix)
   const handle=list.nodes.at(-1)
   if(pad&&handle&&pad.parent!==handle)handle.add(pad)
   list.heads.push(pad)
  }
  for(const node of list.nodes)if(node)node.visible=false
  cache.set(root,list)
 }
 let index=meleeId(value)+(far?4:0)
 if(!list.nodes[index])index=list.nodes[index%4]?index%4:0
 if(list.index!==index){
  const old=list.nodes[list.index]
  if(old)old.visible=false
  const fresh=list.nodes[index]
  if(fresh)fresh.visible=true
  list.index=index
 }
 return list.nodes[index]||root
}

// Wrist-space tracks are keyed at wind-up, acceleration, contact, follow
// through, recovery and settling. The next permitted attack starts at 465 ms.
// Rest wrist, radial deviation, lateral deviation and forearm roll. A fixed
// handle frame below seats the prop against the first web of the closed fist.
const neutral=[
 [0,.232,-.152,-.325,-.318,.073,-.007],
 [0,.246,-.178,-.352,-.427,.05,.164],
 [0,.271,-.194,-.369,-.286,.071,.311],
 [0,.265,-.154,-.392,-.261,.036,.212]
]
const forward=[
 [.033,.036,-.003,.018,.154,-.174,-.148],
 [.091,-.046,.008,-.139,-.526,.316,.204],
 [.144,-.159,-.006,-.191,-.787,.739,.463],
 [.199,-.195,-.022,-.142,-.538,.866,.512],
 [.285,-.078,-.029,-.042,-.326,.327,.333],
 [.389,-.011,-.006,-.003,-.042,.047,.028]
]
const returnStroke=[
 [.041,-.054,-.013,.031,-.04,.22,.23],
 [.094,-.084,.016,-.131,-.61,-.124,.389],
 [.133,-.052,.014,-.181,-.548,-.714,.434],
 [.201,.026,.004,-.13,-.431,-.851,-.282],
 [.287,.045,-.019,-.025,-.14,-.324,-.221],
 [.402,.008,-.004,-.004,-.019,-.029,-.019]
]
const weight=[1,.72,1.07,.94]
const roll=[1,1.31,1.23,1.14]
const release=[.436,.46,.461,.453]
function track(data,skin){
 const peak=[1,.83,1.14,1.09][skin]
 const end=release[skin]
 return [[0,0,0,0,0,0,0],...data.map(([t,x,y,z,a,b,c])=>[
   t*(end/.447),x*peak,y*peak,z*weight[skin],
   a*weight[skin],b*roll[skin],c*peak
 ]),[end,0,0,0,0,0,0]]
}
// The toy hits with its end cap. Lift the elbow and drive down, then
// let the vinyl spring back before settling into the same grip.
const bonk=[
 [.038,.019,.032,.017,.19,-.067,-.088],
 [.081,-.034,.047,-.076,-.19,.164,.125],
 [.127,-.135,-.013,-.166,-.823,.475,.29],
 [.157,-.15,-.048,-.172,-.95,.53,.34],
 [.227,-.087,.004,-.112,-.41,.268,.155],
 [.318,-.017,-.015,-.029,-.15,.103,.082],
 [.409,.004,.002,.004,.03,.016,.012]
]
const variants=neutral.map((_,skin)=>skin===3?
 [track(bonk,skin),track(bonk.map(([t,x,y,z,a,b,c])=>[t,x*.78,y*.88,z,a,-b*.56,-c*.8]),skin)]:
 [track(forward,skin),track(returnStroke,skin)])
const zero=[0,0,0,0,0,0,0]
const result=zero.slice()
export function actionSample(skin,time,back){
 const frames=variants[skin][+!!back]
 if(!(time>0&&time<frames.at(-1)[0]))return zero
 let i=1
 while(time>frames[i][0])i++
 const a=frames[i-1],b=frames[i],prev=frames[i-2],next=frames[i+1]
 const dt=b[0]-a[0],k=(time-a[0])/dt,f=k*k*(3-2*k)
 // Time-aware Hermite tangents maintain velocity through the strike.
 for(let j=1;j<7;j++){
  const ma=prev?(b[j]-prev[j])/(b[0]-prev[0]):0
  const mb=next?(next[j]-a[j])/(next[0]-a[0]):0
  result[j]=a[j]+(b[j]-a[j])*f+dt*k*(1-k)*((1-k)*ma-k*mb)
 }
 return result
}
function compress(gun,far,age){
 const pad=cache.get(gun)?.heads[+far]
 if(!pad)return
 const since=age-.115
 const ring=since>0&&since<.31?Math.sin(48*since)*Math.exp(-15*since):0
 pad.scale.set(1-.164*ring,1+.087*ring,1+.083*ring)
 pad.rotation.z=.14*ring
 pad.position.y=.229-.0036*ring
}

const euler=new T.Euler(),angle=new T.Quaternion()
const orient=(x,y,z)=>angle.setFromEuler(euler.set(x,y,z,'YXZ'))
// The palm in the glove mesh closes around a slightly slanted axis through
// the thenar pad. Keep its transform rigid throughout the two strike tracks.
const seat=orient(.301,-.204,-.028).clone()
const axis=new T.Vector3(-.021,.018,-.095).normalize().applyQuaternion(seat)
export const palmSeat=new T.Vector3(.054,-.021,.107).applyQuaternion(seat)
const heading=new T.Vector3(),side=new T.Vector3(),offset=new T.Vector3()
const top=new T.Vector3(0,1,0)
export function alignGrip(hand,forearm,rotation){
 // Project the bend into the local forearm frame. Deviation stays small
 // throughout a slash: it is the elbow and shoulder driving the weapon.
 side.crossVectors(forearm,top).normalize()
 heading.crossVectors(side,forearm).multiplyScalar(hand.bend)
 heading.addScaledVector(side,hand.pan).add(forearm).normalize()
 const gun=hand.prop
 gun.quaternion.setFromUnitVectors(axis,heading)
 gun.quaternion.premultiply(angle.setFromAxisAngle(heading,hand.roll))
 // All handles share the same grip axis. Rotating the hammer head must
 // never offset the handle from the centre of the closed glove.
 gun.position.copy(hand.wrist).sub(offset.copy(palmSeat).applyQuaternion(gun.quaternion))
 rotation.copy(gun.quaternion).multiply(seat)
}
export function wield(gun,skin,elapsed,back,state,pose,tuck,inspect,hand){
 const prop=selectMelee(gun,skin)
 if(skin===3)prop.rotation.y=1.11
 const [,x,y,z,a,b,c]=neutral[skin]
 const [,dx,dy,dz,da,db,dc]=actionSample(skin,elapsed,back)
 const lower=Math.max(state.swap||0,state.healing?state.loading:0)
 const run=state.run&&!state.reduced?Math.min(1,Math.abs(pose.pitch)*2):0
 const glance=inspect.amount,w=inspect.arc
 const attack=T.MathUtils.smoothstep(elapsed,.015,.131)*(1-T.MathUtils.smoothstep(elapsed,.164,.375))
 const recoil=T.MathUtils.smoothstep(elapsed,.037,.158)*(1-T.MathUtils.smoothstep(elapsed,.192,.409))
 const cross=back?T.MathUtils.smoothstep(elapsed,.007,.091)*(1-T.MathUtils.smoothstep(elapsed,.111,.223)):0
 hand.prop=gun
 hand.wrist.set(x+dx*.866+pose.x*.46+tuck*.023+.008*run-.089*glance-.083*cross,
   y+dy*.74+pose.y*.57-.078*lower-.058*tuck+.023*glance+(back?.037:.074)*attack,
   z+dz*.94+pose.z*.56+.046*tuck-.043*glance)
 hand.bend=a+.243*da+.103*pose.pitch-.096*lower+.131*glance
 hand.pan=b-.23*db-.042*pose.yaw-.096*glance
 hand.roll=c-.716*db-.268*dc-.163*pose.roll+.112*lower-.26*glance+.392*w
 hand.twist=.64*hand.roll
 hand.guard=attack
 // Withdraw the guarded hand a fraction after the striking forearm begins
 // to move. Recover before the next attack so the tracks join continuously.
 hand.position.set(-.219+pose.x*.54-.049*recoil+.017*dx-.018*run,
   -.249+pose.y*.64-.071*recoil-.063*lower-.032*glance,
   -.384+.041*recoil+.031*attack)
 hand.rotation.copy(orient(.967+.33*pose.pitch-.177*recoil,
   .133+pose.yaw*.32+.144*recoil,-.897+pose.roll*.25-.269*recoil))
 if(skin===3)compress(gun,false,elapsed)
}
// Shoulder-space counterpart. The free arm balances the torso independently;
// no inverse reach target is ever attached to the far end of a swinging blade.
// The exterior glove wraps around the long axis of the handle, not the
// weapon's presentation plane. Turn a pan and a blade independently.
const handles=[
 [.144,1.166,-.477,-.05,-.594,-.154,.71],
 [.076,1.208,-.449,-.409,-.244,-.529,.786],
 [.161,1.148,-.457,.03,.415,-.17,-.27],
 [.196,1.108,-.434,-.23,.22,-.192,-.05]
]
export function carryMelee(gun,skin,age,back,portrait,tilt,hand,body){
 const far=!portrait
 const prop=selectMelee(gun,skin,far)
 if(skin===3)prop.rotation.y=portrait?.83:1.32
 const [,x,y,z,a,b,c]=actionSample(skin,age,back)
 hand.show=portrait
 hand.both=portrait&&skin===1
 hand.prop=gun
 if(portrait){
  const [px,py,pz,rx,ry,rz,twist]=handles[skin]
  gun.position.set(px,py,pz)
  gun.quaternion.copy(orient(rx+tilt*.026,ry,rz))
  hand.mount.copy(orient(skin===1?.03:.073,twist,.041))
 }else{
  // The third-person trajectory describes the wrist. The hilt follows it
  // once the elbow has been solved, including at maximum reach.
  gun.position.x+=.09+x*.85;gun.position.z+=z*.78
  gun.position.y+=-.094+y*.7
  hand.wrist.copy(gun.position)
  hand.wrist.x+=.036+x*.25
  hand.wrist.y-=.133+.07*a
  hand.wrist.z-=.051-.19*z
  body.localToWorld(hand.wrist)
  gun.quaternion.multiply(orient((skin===1?-.361:-.274)+a*.57,.181+b*.69,.017-.72*b+.34*c))
  hand.mount.copy(orient(.18,.086,.01))
 }
 hand.seat.set(.06,-.008,.113).applyQuaternion(hand.mount)
 hand.seat.x-=.004
 hand.seat.z-=skin===1?.006:.004
 hand.seat.y-=skin===1?.025:.031
 if(!portrait){
  hand.position.copy(gun.position)
  hand.position.x-=.462+x*.91;hand.position.y+=-.117-y*.77-.085*a;hand.position.z-=.013+z*.67
  hand.rotation.copy(body.quaternion).multiply(orient(.343+.35*tilt,.655,-.476))
 }else if(skin===1){
  // The secondary palm closes around the unoccupied end of the wrap.
  // Its target is computed in handle space so idle breathing cannot slip.
  const wrap=orient(1.31,.825,-.366)
  hand.position.set(-.108,-.03,.082).applyQuaternion(wrap)
  hand.position.x-=.004
  hand.position.y-=.158
  hand.position.z-=.019
  hand.position.applyQuaternion(gun.quaternion).add(gun.position)
  hand.rotation.copy(body.quaternion).multiply(gun.quaternion).multiply(wrap)
 }else{
  hand.position.set(-.303,.768,-.138)
  hand.rotation.copy(body.quaternion).multiply(orient(-1.12,.965,-.488))
 }
 body.localToWorld(hand.position)
 if(skin===3)compress(gun,far,age)
}

export function offhand(){
 return {position:new T.Vector3(),rotation:new T.Quaternion(),wrist:new T.Vector3(),
  seat:new T.Vector3(),mount:new T.Quaternion()}
}
