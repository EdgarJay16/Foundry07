import {twinRelease,extractorTravel,separateLiveRound} from './shot-shell.mjs'
import {GunMotion} from './gun-motion.mjs'
import {Inspection,magazineCycle,presentAction} from './weapon-actions.mjs'
import {selectMelee,meleeId,offhand,wield,carryMelee,alignGrip} from './melee.mjs'
import {WeaponRecoil} from './recoil.mjs'
import {impulse,flinch,createFall,looseArm} from './reaction.mjs'
import {aidMotion} from './aid-motion.mjs'
import {canopy} from './canopy.mjs'
import {mounts,walnut} from './furniture.mjs'
import * as T from 'three/webgpu'
import {bowAction} from './bow.mjs'
import {bowRoll} from './bow-feedback.mjs'
import {clone} from './vendor/SkeletonUtils.js'
import {clamp,floor,distance,guns,trace,dir,eyePoint} from './world.mjs'
import {normalizeLook,dyes,lenses,piping} from './outfit.mjs'
import {fieldWeave} from './field-weave.mjs'
import {magnification,reloadTime} from './loadout.mjs'
const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion(),X=V(1,0,0),Y=V(0,1,0)
const turn=(x=0,y=0,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const windowed=(p,a,b,c,d)=>smooth(a,b,p)*(1-smooth(c,d,p))
const sides=['L','R']
const palm={L:V(-.108,-.077,-.185),R:V(.065,-.102,.16)}
const gunPivot=V(.092,1.371,-.338)
// Vertex recipes live on the rest mesh. Skinning, UV and normal buffers stay
// shared, while dye, body profile and the selected triangles are per operator.
// Base dye colours are matched to the offline swatches, in linear space.
const linear=list=>list.map(hex=>new T.Color(hex))
const fabric=linear(dyes),glass=linear(lenses),signal=linear(piping)
const dyed=[null,fabric,fabric,fabric,glass,signal]
const reference=linear(['#ffffff','#5e6558','#655d4c','#746e58','#8b6f48','#cb662a'])
const gains=dyed.map((palette,i)=>palette?.map(c=>['r','g','b'].map(k=>c[k]/reference[i][k])))
// A mesh may be reused by all players and several cached stages. Bin
// each source triangle once by feature width and attachment, in stable order.
// Changing distance only shortens the draw range. No vertex data or buffers
// are copied on a camera cut or when a player crosses a level boundary.
const wardrobe=new WeakMap()
function detailBands(source,recipes){
 if(wardrobe.has(source))return wardrobe.get(source)
 const ids=source.index.array,offsets=new Uint32Array(21)
 const slot=tag=>((tag*4)&3)*5+(tag>>6)
 for(let i=0;i<ids.length;i+=3)offsets[1+slot(recipes[ids[i]])]+=3
 for(let j=1;j<offsets.length;j++)offsets[j]+=offsets[j-1]
 if(offsets[1]===ids.length){wardrobe.set(source,null);return null}
 const ordered=new ids.constructor(ids.length),next=offsets.slice()
 for(let i=0;i<ids.length;i+=3){
  const k=slot(recipes[ids[i]]),j=next[k]
  ordered[j]=ids[i];ordered[j+1]=ids[i+1];ordered[j+2]=ids[i+2]
  next[k]+=3
 }
 const bins=Array.from({length:20},(_,i)=>ordered.subarray(offsets[i],offsets[i+1]))
 wardrobe.set(source,bins)
 return bins
}
function wardrobeLevel(previous,range,state){
 // Use the projected size, so magnification brings the same details back as
 // approaching on foot. Hysteresis prevents changes during head bob.
 const height=(globalThis.innerHeight||1080)*Math.min(1.5,globalThis.devicePixelRatio||1)
 const zoom=state.ads&&guns[state.weapon]?magnification(state.weapon,state.bits):1
 const fov=68*(1-(state.ads||0)*(1-1/zoom))
 const pixels=height/(2*Math.tan(fov*Math.PI/360)*Math.max(.01,range))
 if(pixels<(previous===3?33:28))return 3
 if(pixels<(previous>=2?82:70))return 2
 return pixels<(previous>=1?175:150)?1:0
}
function tailoring(root){
 const pieces=[]
 let wearing='',level=-1
 root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const source=o.geometry,attrs=source.attributes,recipes=attrs._gear?.array
  if(!recipes)return
  const g=new T.BufferGeometry()
  for(const [k,a] of Object.entries(attrs)){
   if(k==='_gear')continue
   g.setAttribute(k,k==='position'||k==='color'?a.clone():a)
  }
  const bins=detailBands(source,recipes),limits=bins&&new Uint32Array(4)
  g.setIndex(bins?source.index.clone():source.index)
  o.geometry=g
  const colors=g.attributes.color,xyz=g.attributes.position
  const width=colors.itemSize,base=attrs.color.array,vertices=attrs.position.array
  const peak=colors.normalized?2**(8*colors.array.BYTES_PER_ELEMENT)-1:1

  pieces.push((code,prev,tier)=>{
   if(bins){
    if(prev[5]!==code[5]||prev[6]!==code[6]){
     const dst=g.index.array
     let count=0
     for(let j=0;j<4;j++){
      for(let k=0;k<5;k++){
       if(k&&k!==(k<=2?+code[5]:2+(+code[6])))continue
       const band=bins[5*j+k]
       dst.set(band,count);count+=band.length
      }
      limits[3-j]=count
     }
     g.index.needsUpdate=true
    }
    g.setDrawRange(0,limits[tier])
   }
   const tint=prev.slice(0,5)!==code.slice(0,5)
   const morph=prev.slice(7)!==code.slice(7)
   if(!tint&&!morph)return
   const head=(code[7]-4)*.018,jaw=(code[8]-4)*.025,build=(code[9]-4)*.016
   const rgb=gains.map((colors,i)=>colors?.[code[i-1]])
   for(let j=0;j<recipes.length;j++){
    const region=recipes[j]&7,body=(recipes[j]>>3)&7
    if(tint&&region){
     const f=rgb[region],idx=j*width
     for(let k=0;k<3;k++)colors.array[idx+k]=Math.min(peak,base[idx+k]*f[k])
    }
    if(morph&&body){
     const i=j*3,x=vertices[i],y=vertices[i+1],z=vertices[i+2]
     // Change the silhouette of the mandible and cheeks together with the
     // fitted mask. Keep the eye line, reach, bone lengths and hit volume fixed.
     const face=body===2?jaw*(1-smooth(1.5,1.608,y)):0
     const torso=body===1?build*smooth(.88,1.15,y):0
     if(body===2){
      // Keep every mounted piece on the same fitted shell. Taper the temples
      // and ease the upper crown into a shallower fabric-covered dome.
      xyz.array[i]=x*(.953+head+face)
      xyz.array[i+1]=y-.011*smooth(1.726,1.803,y)
      xyz.array[i+2]=-.045+(z+.045)*(.964+face*.36)
     }else{
      xyz.array[i]=x*(1+torso)
      xyz.array[i+2]=z*(1+torso*.64)
     }
    }
   }
   if(tint)colors.needsUpdate=true
   if(morph)xyz.needsUpdate=true
  })
 })
 return (value,index,tier=0)=>{
  if(value===wearing&&wearing&&tier===level)return
  const look=normalizeLook(value,index)
  if(look===wearing&&tier===level)return
  for(const style of pieces)style(look,wearing,tier)
  wearing=look;level=tier
 }
}
function rig(asset){
 const root=clone(asset.scene),bones={},rest={},mixer=new T.AnimationMixer(root)
 root.updateMatrixWorld(true)
 root.traverse(o=>{
  if(o.isSkinnedMesh){o.frustumCulled=false;o.receiveShadow=true}
  if(!o.isBone)return
  bones[o.name]=o
  rest[o.name]={pos:o.getWorldPosition(V()),rot:o.getWorldQuaternion(Q()),local:o.quaternion.clone(),offset:o.position.clone()}
 })
 // Retain the authored additive motion under the IK layer. No sampling of constant channels.
 const clip=asset.animations[0]
 if(clip){
  const tracks=clip.tracks.filter(t=>/^(Spine|Chest|Neck|Head|ThumbL1|MiddleL1|IndexR1|Harness)\.quaternion/.test(t.name))
  if(tracks.length)mixer.clipAction(new T.AnimationClip('breath',clip.duration,tracks)).play()
 }
 function orient(k,q){
  let b=bones[k],parent=b.parent.getWorldQuaternion(Q()).invert()
  b.quaternion.copy(parent).multiply(q).multiply(rest[k].rot)
  b.updateWorldMatrix(false,false)
 }
 function world(k){return bones[k].getWorldPosition(V())}
 function bend(k,q){
  bones[k].quaternion.copy(rest[k].local).multiply(q)
 }
 function chain(names,target,pole,endRotation,grip){
  // The law of cosines solves the intersection circle of the two fixed length segments.
  let [a,b,c]=names,start=world(a),aim=target.clone().sub(start)
  const bindU=rest[b].pos.clone().sub(rest[a].pos),bindL=rest[c].pos.clone().sub(rest[b].pos)
  const upper=bindU.length(),lower=bindL.length()
  const reach=clamp(aim.length(),Math.abs(upper-lower)+.001,upper+lower-.0001)
  if(aim.lengthSq()<1e-10)aim.copy(bindU).applyQuaternion(root.quaternion)
  aim.normalize()
  const along=(upper*upper-lower*lower+reach*reach)/(2*reach)
  const cross=Math.sqrt(Math.max(0,upper*upper-along*along))
  let normal=pole.clone().sub(start)
  normal.addScaledVector(aim,-normal.dot(aim))
  if(normal.lengthSq()<1e-10)normal.crossVectors(aim,Math.abs(aim.y)<.9?Y:X)
  normal.normalize()
  const elbow=aim.clone().multiplyScalar(along).addScaledVector(normal,cross)
  const wrist=aim.clone().multiplyScalar(reach).sub(elbow)
  const frame=root.getWorldQuaternion(Q()),inverse=frame.clone().invert()
  if(grip)alignGrip(grip,wrist.normalize(),endRotation)
  const solve=(name,axis,v,twist=0)=>{
   const rot=Q().setFromUnitVectors(axis.normalize(),v.normalize().applyQuaternion(inverse))
   if(twist)rot.premultiply(Q().setFromAxisAngle(v,twist))
   orient(name,frame.clone().multiply(rot))
  }
  solve(a,bindU,elbow);solve(b,bindL,wrist,grip?.twist);orient(c,endRotation)
 }
 return {root,rest,bones,world,mixer,orient,bend,chain,dress:tailoring(root)}
}
export function prepareMaterials(models,textures){
 const fixed=new Set()
 for(const m of models)if(m.scene.getObjectByName('F07_Sabre'))selectMelee(m.scene,0)
 for(let [index,g] of models.entries())g.scene.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=index===4||index===6;o.receiveShadow=o.castShadow
  const m=o.material
  if(fixed.has(m))return
  fixed.add(m)
  if(m.name==='walnut'){
   const [color,normal,orm]=walnut()
   m.map=color;m.normalMap=normal;m.normalScale.setScalar(.52)
   m.roughnessMap=m.aoMap=orm;m.metalness=0;m.roughness=.81;m.color.multiplyScalar(1.084)
   return
  }
  const printed=m.name==='FieldWeave'
  const textile=printed||['Ripstop','coat','tape','cloth','indigo','bone','Weave'].includes(m.name),rubber=['Nitrile','grip','GripSkin'].includes(m.name)
  const glass=m.name==='Quartz',k=4+3*(textile?3:rubber?4:5)
  m.map=printed?fieldWeave():textures[k];m.normalMap=textures[k+1];m.normalScale.setScalar(textile?.61:glass?.026:rubber?.47:.32)
  m.roughnessMap=textures[k+2]
  m.roughness=glass?.20:clamp(m.roughness*(textile?1.38:rubber?1.24:1.29),textile?.8:rubber?.68:.48,1)
  m.aoMap=textures[k+2]
  if(!textile&&!rubber&&!glass){m.metalnessMap=textures[k+2];m.metalness=Math.min(.98,m.metalness*1.21)}
  m.color.multiplyScalar(index===4?1.75:1.45)
  if(['blade','weld','edge','Grind'].includes(m.name)){
   m.roughness=m.name==='blade'?.47:.34;m.normalScale.setScalar(.092);m.envMapIntensity=1.47
  }
  if(['vinyl','banana','ink','cream','Varnish'].includes(m.name)){
   m.roughness=.36;m.metalness=0;m.normalScale.setScalar(.064);m.envMapIntensity=1.52
  }
  if(m.name==='baffle'||m.name==='Bore'){m.envMapIntensity=.026;m.roughness=1;m.normalScale.setScalar(.023)}
  if(glass){m.envMapIntensity=3.18;m.color.multiplyScalar(1.46)}
 })
}
function equip(g){
 if(g.name==='F07_Compound')return bowAction(g)
 let mag=g.getObjectByName('F07_Magazine'),bolt=g.getObjectByName('F07_Bolt')
 const origin=mag?.position.clone()
 const drum=g.getObjectByName('F07_Drum')
 if(drum){
  const hammer=g.getObjectByName('F07_Hammer')
  const crane=g.getObjectByName('F07_Crane')
  const centre=drum.position.clone()
  let indexed=false,step=0
  return (id,p,fire,elapsed=10,rounds,empty,inspect)=>{
   // Rotate once per report, even at low frame rates. The yoke carries
   // both chamber and rims. The hammer settles on each indexed chamber.
   const recent=elapsed<.19
   if(recent&&!indexed)step=(step+1)%6
   indexed=recent
   const angle=(step-1+smooth(.012,.132,elapsed))*Math.PI/3
   const swing=p?windowed(p,.098,.224,.717,.836):.427*(inspect?.check||0)
   const theta=1.72*swing
   crane.rotation.z=theta
   const axle=centre.clone().sub(crane.position)
   const shift=axle.clone().applyQuaternion(crane.quaternion).sub(axle)
   drum.position.copy(centre).add(shift)
   drum.rotation.z=angle+theta
   hammer.rotation.x=.51*windowed(elapsed,.018,.086,.114,.18)
   const extract=.068*smooth(.235,.307,p)
   const insert=.092*(1-smooth(.53,.664,p))
   const reach=windowed(p,.337,.436,.486,.587)
   mag.visible=p<.326||p>=.435
   mag.rotation.z=drum.rotation.z
   mag.position.copy(origin).add(shift)
   mag.position.z+=p<.326?extract:insert
   if(reach)mag.position.add(V(-.134*reach,-.212*reach,.046*reach))
   return {wheel:true,angle:turn(.13,.025,-.28),shift:mag.position.clone().sub(origin),travel:0,cycle:0}
  }
 }
 const hinge=g.getObjectByName('F07_Barrels')
 let retained
 if(hinge)return (id,p,fire,elapsed,rounds,empty,inspect)=>{
  const opening=p?windowed(p,.16,.31,.72,.839):.442*(inspect?.check||0)
  const lever=p?windowed(p,.065,.147,.771,.858):.696*(inspect?.touch||0)
  const angle=turn(-.698*opening,0,0)
  hinge.quaternion.copy(angle)
  bolt.rotation.y=-.57*lever
  // The extractor holds the spent shell until the hinge opens. From release
  // on, only the effects pass owns its flight. Keep a live round in its bore.
  const shift=hinge.position.clone().negate().applyQuaternion(angle).add(hinge.position)
  const handShift=shift.clone()
  if(p<.676){
   const lift=1-smooth(.372,.535,p)
   handShift.add(V(0,.003,.108).multiplyScalar(1-smooth(.525,.676,p)).applyQuaternion(angle))
   handShift.add(V(-lift*.188,-lift*.218,lift*.048))
  }
  if(p>0&&rounds===1&&!retained)retained=separateLiveRound(mag)
  if(retained&&rounds===1){
   retained.visible=true
   retained.position.copy(origin).add(shift);retained.quaternion.copy(angle)
  }
  if(p<twinRelease)shift.add(V(0,0,extractorTravel*smooth(.24,twinRelease,p)).applyQuaternion(angle))
  else shift.copy(handShift)
  mag.visible=p<twinRelease||p>=.399
  mag.position.copy(origin).add(shift);mag.quaternion.copy(angle)
  if(retained&&rounds!==1){
   retained.visible=mag.visible
   retained.position.copy(mag.position);retained.quaternion.copy(angle)
  }
  return {angle,shift,handShift,cycle:0,travel:0,hinge:hinge.position,single:rounds===1}
 }
 return magazineCycle(g,mag,bolt)
}
// The exported index finger is extended to rest on a trigger. Finish the
// wrap around a continuous grip about each segment's authored bend axis.
function curlIndex(model,grip,flex){
 if(!model.curls)model.curls=[0,1,2].map(i=>{
  const key='IndexR'+i
  const axis=Y.clone().applyQuaternion(model.rest[key].rot.clone().invert())
  return turn=>model.bend(key,Q().setFromAxisAngle(axis,turn))
 })
 const [base,mid,tip]=model.curls
 base(grip*.09)
 if(grip)mid(grip*(.312+.019*flex))
 else model.bend('IndexR1',turn(flex*.236,.014,0))
 tip(grip?grip*(.733+.025*flex):0)
}
const wrapAxis=V(0,0,1)
function gloveFlex(model,side,guard,flex,wrap,brace,rack,hold,wheel,single,bow=0){
 if(!model.flex){
  model.flex={}
  for(const key of ['ThumbR0','ThumbR1','MiddleR2','RingR2','LittleR2']){
   const axis=(key==='ThumbR0'?wrapAxis:Y).clone().applyQuaternion(model.rest[key].rot.clone().invert())
   const q=Q()
   model.flex[key]=turn=>model.bend(key,q.setFromAxisAngle(axis,turn))
  }
  const digit=Q(),euler=new T.Euler(0,0,0,'YXZ')
  for(const key of ['ThumbL0','IndexL0','MiddleL0','RingL0','LittleL0','IndexL1','MiddleL1','RingL1','LittleL1','ThumbL1',
             'IndexL2','MiddleL2','RingL2','LittleL2']){
   const inverse=model.rest[key].rot.clone().invert(),q=Q(),frame=model.rest[key].rot
   model.flex[key]=(pitch,yaw,roll)=>model.bend(key,q.copy(inverse)
    .multiply(digit.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'))).multiply(frame))
  }
 }
 const f=model.flex
 if(side==='R'){
  f.ThumbR0(guard?.135+.022*flex:0)
  f.ThumbR1(guard?-.258-.021*flex:-.074)
  f.MiddleR2(guard?.401+.061*flex:.131+.014*flex)
  f.RingR2(guard?.439+.048*flex:.162+.009*flex)
  f.LittleR2(guard?.508+.024*flex:.184+.008*flex)
  return
 }
 if(guard){
  f.ThumbL0(-.013,-.512+.147*flex,.192)
  f.ThumbL1(-.112,.121,.042)
  f.IndexL0(0,.145,-.209+.24*flex)
  f.MiddleL0(0,.116,-.041+.177*flex)
  f.RingL0(0,.079,-.041+.174*flex)
  f.LittleL0(-.045,.089,.059+.17*flex)
  f.IndexL1(0,-.171,.091+.182*flex)
  f.MiddleL1(0,.02,-.026+.157*flex)
  f.RingL1(0,.009,.134+.104*flex)
  f.LittleL1(0,.004,.279+.118*flex)
  // The resting cascade closes from the fifth digit toward the index.
  // Let the tips converge into the palm as the guarding forearm retreats.
  f.IndexL2(0,.013,.065+.035*flex)
  f.MiddleL2(0,.025,.196+.046*flex)
  f.RingL2(0,.016,.238+.058*flex)
  f.LittleL2(0,.015,.338+.056*flex)
  model.guarding=true
 }else{
  if(model.guarding){
   f.IndexL0(0,0,0);f.MiddleL0(0,0,0);f.RingL0(0,0,0);f.LittleL0(0,0,0)
   model.guarding=false
  }
  // A support hand closes across the palm for a magazine but curls all
  // the way around the latch for a rearward pull. Release in reverse.
  const pinch=Math.max(hold,rack*.94)
  f.ThumbL0(-.291*wrap-.178*brace-.122*rack+.26*wheel,.141*wrap+.063*brace-.461*rack-.031*wheel,
   -.036*wrap-.063*brace-.157*rack+.076*hold+.099*wheel)
  f.ThumbL1(-.084*pinch,-.127*hold,.104*pinch)
  f.IndexL1(0,.043*pinch,.158*pinch+.26*single+.17*bow);f.IndexL2(0,.01*pinch,.171*pinch+.22*single+.53*bow)
  f.MiddleL1(0,.021*pinch,.216*pinch+.21*single+.12*bow);f.MiddleL2(0,.011*pinch,.247*pinch+.19*single+.37*bow)
  f.RingL1(0,-.019*pinch,.294*pinch);f.RingL2(0,.017*pinch,.283*pinch+.2*bow)
  f.LittleL1(0,-.042*pinch,.335*pinch);f.LittleL2(0,.013*pinch,.348*pinch)
 }
}
const wristYaw=turn(0,.56,0)
// The exterior glove is skinned in a rifle grip. Rotate the individual
// phalanges around their authored axes when the showroom camera can orbit
// a bare hilt. The support thumb opposes the fingers at the sword's pommel.
const hiltPose={
 ThumbR0:[-.056,-.169,.172],ThumbR1:[-.081,.307,.052],
 IndexR0:[-.221,.092,-.015],IndexR1:[-.046,.307,-.043],IndexR2:[-.213,.454,-.022],
 MiddleR0:[.016,.016,.013],MiddleR1:[-.145,.043,-.033],MiddleR2:[-.149,-.115,.013],
 RingR0:[.024,-.027,-.026],RingR1:[-.077,.071,.002],RingR2:[-.065,-.151,-.086],
 LittleR0:[.045,-.108,-.077],LittleR1:[.017,.147,-.006],LittleR2:[-.013,-.183,-.013]
}
const pommelPose={
 ThumbL0:[-.188,-.033,.123],ThumbL1:[.061,-.116,.156],
 IndexL0:[.036,-.077,.195],IndexL1:[.04,-.043,.124],IndexL2:[.026,.013,.226],
 MiddleL0:[.016,-.051,.093],MiddleL1:[0,-.068,.119],MiddleL2:[0,-.021,.286],
 RingL0:[-.03,-.072,.041],RingL1:[0,-.06,.105],RingL2:[0,-.104,.437],
 LittleL0:[-.11,-.11,.004],LittleL1:[-.012,-.088,.094],LittleL2:[0,-.105,.511]
}
const hangingPose={
 ThumbL0:[-.105,-.193,-.379],ThumbL1:[.164,-.076,-.182],
 IndexL0:[.058,.076,-.936],IndexL1:[.025,.027,-.211],IndexL2:[0,.09,-.181],
 MiddleL0:[.015,.017,-.835],MiddleL1:[0,.014,-.146],MiddleL2:[0,.023,-.144],
 RingL0:[-.017,-.058,-.767],RingL1:[0,-.064,-.026],RingL2:[0,-.063,-.096],
 LittleL0:[-.067,-.174,-.759],LittleL1:[-.018,-.091,.054],LittleL2:[0,-.111,-.037]
}
function palmCast(model){
 const compile=values=>Object.entries(values).map(([key,angles])=>{
  const {local,rot}=model.rest[key]
  const offset=rot.clone().invert().multiply(turn(...angles)).multiply(rot)
  return [model.bones[key],local,local.clone().multiply(offset)]
 })
 const right=compile(hiltPose),free=compile(hangingPose)
 const guard=free.map(([bone,base,pose])=>[bone,base,pose.clone().slerp(base,.54)])
 const poses=[[...right,...free],[...right,...compile(pommelPose)],[...right,...guard]]
 let applied=false
 return {
  show(hand){
   for(const [bone,,angle] of poses[hand.show?+hand.both:2])bone.quaternion.copy(angle)
   applied=true
  },
  clear(){
   if(!applied)return
   for(const [bone,angle] of poses[0])bone.quaternion.copy(angle)
   applied=false
  }
 }
}
const closedWrist=V(.058,-.033,.115).applyQuaternion(wristYaw)
const targets=new WeakMap()
const freePalm=V(-.226,-.248,-.373),freeWrist=turn(1.05,.166,-1.204)
// Heights of the receiver shoes and wood fore-ends vary by almost 2 cm.
// Index the palm by the contact plane and keep the moving barrels relative
// to that point. Values describe the view mitt, not the exterior glove.
const shoe=[.043,.043,0,0,.043,.053,.034,.039,.035,.034,.042,0]
function reach(model,side,gun,id,pull,motion,fp,flex){
 const left=side==='L',s=left?-1:1,p=palm[side].clone()
 let rotate=Q(),take=0,rack=0,wrapRail=0,brace=0,hold=0
 if(left){
  if(!targets.has(gun))targets.set(gun,{stop:gun.getObjectByName('F07_Stop'),angled:gun.getObjectByName('F07_Angle')})
  const {stop,angled}=targets.get(gun)
  if(stop?.visible){p.y-=.031;p.z+=.013;rotate=turn(.11,-.18,-.43)}
  if(angled?.visible){p.y-=.014;p.z+=.004;rotate=turn(.07,-.08,-.16)}
  if(fp&&shoe[id]&&!stop?.visible&&!angled?.visible){
   p.set(-.1,-shoe[id]-.014,id===5||id===10?-.218:-.2)
   wrapRail=1
  }
  if(id===2||id===11){
   // A short frame needs a crossed palm under the trigger hand. Let the
   // radius and the first row of knuckles travel along the same line.
   if(fp){p.set(-.11,-.178,.074);rotate=turn(.841,.043,.034);brace=1}
   else{p.set(-.057,-.118,.132);rotate=turn(-.095,.23,.27)}
  }
  if(motion.pump){p.z+=motion.pump;rotate.multiply(turn(-motion.pump*.78,0,motion.pump*.52))}
  const twin=!!motion.hinge
  if(twin){
   p.sub(motion.hinge).applyQuaternion(motion.angle).add(motion.hinge)
   rotate.premultiply(motion.angle)
  }
  take=motion.wheel?windowed(pull,.077,.223,.692,.828):twin?windowed(pull,.171,.308,.678,.807):motion.phase.carry
  rack=motion.phase?.rack||0
  if(motion.touch&&!pull){
   if(id===2)rack=motion.touch
   else if(id!==5&&id!==6&&id!==7&&id!==10)take=motion.touch
  }
  if(take){
   hold=(twin ? .13 : motion.wheel ? .128 : id===7 ? .19 : .43)*take
   const feel=motion.wheel&&motion.touch
   // As the magazine passes below the waist rotate the wrist toward the
   // pouch. Preserve contact by counter-rotating around the magazine body.
   const scoop=motion.phase?.hip||0
   const wrap=feel?turn(.62,-.1,.16):motion.wheel?turn(.443,-.106,.058)
      :twin?turn(.228,-1.317,.793)
      :turn((id===2?1.03:.779)-scoop*(id===2?.67:.454),.086+.159*scoop,.114)
   const grip=feel?V(-.003,-.03,-.019):motion.wheel?V(.0065,-.03,.0283)
      :twin?V(-.015,.0018,-.155)
      :id===2?V(0,-.169,.08):V(0,id===7?-.173:-.145,-.099)
   const offset=V(.105,id===2?.046:.052,-.082).applyQuaternion(wrap)
   // The revolver's carrier moves parallel to the open cylinder and
   // stays indexed in the hand as the cylinder itself turns.
   const axle=motion.wheel&&!feel?Q():motion.angle.clone()
   p.lerp(grip.sub(offset).applyQuaternion(axle).add(motion.handShift||motion.shift),take)
   rotate.slerp(axle.multiply(wrap),take)
   // Wind the wrist while it is free of the broken-open barrels. As
   // soon as the fingers hold the rims, the hand follows the cases.
   if(twin&&fp)rotate.premultiply(turn(0,0,.399*Math.sin(Math.PI*take)))
  }
  let release=Math.max(take,rack,motion.glance||0)
  if(id===7&&(pull||motion.touch)){
   // Lead the free end of the belt into the tray, then follow the actual
   // hinged cover back down to the latch before reaching for the bolt.
   const open=Math.max(windowed(pull,.009,.047,.137,.194),windowed(pull,.692,.751,.818,.887))
   const feed=pull?Math.max(windowed(pull,.126,.171,.203,.264),windowed(pull,.603,.657,.746,.813)):motion.touch
   release=Math.max(release,open,feed)
   hold=Math.max(hold,.628*open,.828*feed)
   if(feed){
    const guide=pull?turn(.604,.107,.377):turn(.63,.24,-.09)
    const lift=motion.phase.belt
    const link=pull?V(-.054-.063*lift,.019-.008*lift,-.094).sub(V(.121,.035,-.096).applyQuaternion(guide)):V(-.174,-.136,-.017)
    p.lerp(link,feed)
    rotate.slerp(guide,feed)
   }
   if(open){
    const close=pull>.5
    const lift=motion.phase.cover,angle=1.164*lift
    const lid=close?turn(.614+.18*lift,.164-.176*lift,.158-.437*lift):turn(.726,.164,.375)
    const lever=close?.178:.209
    const latch=V(close?-.041:-.05,.026+lever*Math.sin(angle),-.166+lever*Math.cos(angle))
    p.lerp(latch.sub((close?V(.115,.048,-.092):V(.108,.052,-.081)).applyQuaternion(lid)),open)
    rotate.slerp(lid,open)
   }
  }
  if(rack){
   const pinch=id===2?turn(.81,.13,.354):turn(.647,-.123,.13)
   const tab=id===2?V(-.036,.014,.044):id===7?V(-.083,-.014,.033):
      id===8||id===9?V(-.07,.013,.042):V(-.064,.013,.014)
   if(id===2&&motion.touch)tab.set(-.034,.005,.017)
   tab.z+=motion.travel
   tab.sub(V(.14,.047,-.111).applyQuaternion(pinch))
   p.lerp(tab,rack)
   rotate.slerp(pinch,rack)
  }
  p.y-=.027*Math.sin(take*Math.PI)+.028*Math.sin(rack*Math.PI)
  p.x-=.034*Math.sin(take*Math.PI)
  wrapRail*=1-release;brace*=1-release
 }else if(id===3){
  if(!fp){p.copy(motion.hand.seat);rotate.copy(motion.hand.mount)}
  else{p.copy(closedWrist);rotate.copy(wristYaw)}
 }
 else if(motion.cycle){
  const twist=turn(0,0,.877*motion.lift)
  const handle=V(.079,-.043,.096+motion.travel).applyQuaternion(twist)
  handle.y+=.009
  const grasp=turn(.137,-.203,-.37+.434*motion.lift)
  handle.add(V(.064,-.013,.102).applyQuaternion(grasp))
  p.lerp(handle,motion.cycle)
  p.x+=.047*Math.sin(motion.cycle*Math.PI)
  rotate.slerp(grasp,motion.cycle)
 }
 if(id===12){
  if(left){
   // The fore-end grip points along the barrel. Roll the wrist so the
   // knuckles stack along the vertical riser and the thumb opposes them.
   if(fp){
    p.set(-.086,-.118,.005)
    rotate=turn(1.132,-.10,-.932)
    hold=1
   }else{
    p.set(-.079,-.084,.004)
    rotate=turn(.239,-.146,-.87+.08*motion.extend)
   }
  }else{
   p.set(.128+.047*motion.fetch+.0018*motion.tremble,-.052-.168*motion.fetch,motion.grasp+.083)
   rotate=turn(.09-.10*motion.fetch,.08+.078*motion.extend,-.13-.16*motion.extend)
   // The string hand does not inherit the full roll of the bow. Rotate
   // about the pinched shaft, keeping its contact with the glove fixed.
   if(fp){
    const unwind=turn(0,0,-gun.rotation.z*.32)
    const point=V(.053+.044*motion.fetch+.0018*motion.tremble,.01-.168*motion.fetch,motion.grasp)
    p.sub(point).applyQuaternion(unwind).add(point)
    rotate.premultiply(unwind)
   }
  }
 }
 const guard=left&&id===3&&motion.hand
 const grip=!left&&id===3&&(fp||!motion.hand.show)?motion.hand:null
 const dest=grip?grip.wrist:guard?guard.position.clone():gun.localToWorld(p)
 const orientation=guard?guard.rotation:gun.getWorldQuaternion(Q()).multiply(rotate)
 if(fp){
  if(left&&motion.glance){
   dest.lerp(freePalm,motion.glance)
   orientation.slerp(freeWrist,motion.glance)
  }
  // The shoulder rolls forward during a crossed strike. Reaching with a
  // fixed clavicle lets the wrist fall away from the grip at full extension.
  const extension=dest.distanceTo(model.rest['Humerus'+side].pos)
  const reach=left?smooth(.651,.748,extension):smooth(.55,.775,extension)
  model.orient('Clavicle'+side,turn(-.041*reach,(left?-.387:.711)*reach,0))
  const pole=model.root.localToWorld(grip?V(.637,-.366,.052):V(s*.411,-.516,.008))
  model.chain(['Humerus'+side,'Radius'+side,'Palm'+side],dest,pole,orientation,grip)
 }else model.arms.grasp(side,dest,orientation,guard?.show&&!guard.both,grip||(guard&&!guard.show?guard:null))
 if(fp)gloveFlex(model,side,id===3,id===3?motion.hand.guard:flex,wrapRail,brace,rack,hold,
                  motion.wheel&&!motion.touch?take:0,motion.single?take*(1-smooth(.547,.634,pull)):0,id===12?1:0)
 if(!left)curlIndex(model,id===12?motion.clasp:id===3,id===12?motion.pull:flex)
 else if(!fp)for(let f of ['Middle','Ring','Little','Index'])model.bend(f+'L1',turn(-.16*Math.sin(take*Math.PI)-.11*rack,.04*rack,0))
}
export function firstPerson(scene,asset,weapons,kit){
 const model=rig(asset),mechanics=weapons.map(equip)
 const aid=aidMotion(model,kit,true)
 scene.add(model.root)
 const carry=new GunMotion(),inspection=new Inspection(),hand=offhand()
 let back=false,pending=-1
 let press=0,tuck=0,elapsed=10,owner=-1,weapon=-1
 const parts=weapons.map(mounts)
 function shot(id=weapon){press=1;pending=id;elapsed=0;if(id===3)back=!back}
 function update(state,dt,t,gun){
  aid?.release()
  const {weapon:id,ads,play,loading,impulse}=state
  model.root.visible=play&&!state.loc?.drop&&!state.replay
  if(!model.root.visible){if(owner!==-1){carry.clear();inspection.reset();aid?.clear()}owner=weapon=pending=-1;return}
  if(owner!==state.id||weapon!==id){
   owner=state.id;weapon=id
   tuck=0;inspection.reset()
   if(pending!==id){press=0;elapsed=10;back=false}
  }
  pending=-1
  model.dress(state.look??state.loc.look,state.id)
  const p=state.reload||0
  parts[id](state.bits)
  const pose=carry.step(state,dt,t)
  const age=elapsed
  const inspect=inspection.step(state,t,dt,age)
  const motion=mechanics[id](id,p,press,impulse?.age??age,state.rounds,state.emptyReload,inspect,state.drawTicks,dt)
  elapsed+=dt
  press=Math.max(0,press-dt*17)
  const aim=dir(state.yaw,state.pitch)
  const eye=eyePoint(state.loc,state.yaw)
  const d=trace(eye.x,eye.y,eye.z,...aim,1.08)
  tuck+=(clamp((.84-d)*2,0,1)*(1-ads)-tuck)*(1-Math.exp(-dt*19))
  const lower=state.swap||0
  motion.touch=id===12||p?0:inspect.touch
  motion.glance=id===2||id===11?inspect.amount*(1-motion.touch):0
  if(id===3){
   const skin=meleeId(state.melee??state.loc.melee)
   wield(gun,skin,age,!back,state,pose,tuck,inspect,hand)
   motion.hand=hand
   aid?.lower(state,gun)
   model.mixer.update(dt)
   for(let side of sides)reach(model,side,gun,id,0,motion,true,press)
   aid?.pose()
   gun.updateMatrixWorld(true)
   return
  }
  gun.position.x+=pose.x
  gun.position.y+=pose.y-.062*lower-tuck*.052-.017*motion.cycle
  gun.position.z+=pose.z+tuck*.12
  gun.rotation.x+=pose.pitch-.33*lower-.41*tuck
  gun.rotation.y+=pose.yaw+tuck*.37
  gun.rotation.z+=pose.roll+.087*motion.cycle
  if(id===12){
   const extension=(1-ads)*motion.extend
   gun.position.x-=.037*extension
   gun.position.y+=.026*extension
   gun.position.z-=.042*extension
  }
  presentAction(gun,state,motion)
  inspect.pose(gun,id)
  // Apply all hand, stock and action motion before resolving the palms.
  if(impulse){
   const release=1-Math.max(loading,lower)
   gun.position.x+=impulse.x*release;gun.position.y+=impulse.y*release
   if(id===5||id===10){
    // Shotgun poses are in eye space, independent of current muzzle rise.
    gun.position.z+=impulse.z*release
    gun.rotateY(impulse.yaw*release);gun.rotateX(impulse.pitch*release)
   }else{
    gun.translateZ(impulse.z*release)
    gun.rotateX(impulse.pitch*release);gun.rotateY(impulse.yaw*release)
   }
   gun.rotateZ(impulse.roll*release)
  }
  aid?.lower(state,gun)
  gun.updateMatrixWorld(true)
  model.mixer.update(dt)
  for(let side of sides)reach(model,side,gun,id,p,motion,true,press)
  aid?.pose()
 }
 return {update,shot}
}


// The authored support hand reaches far down the rifle. The two forearms
// consequently have different bind lengths. Retarget the exterior rig to
// equal anatomical lengths, keeping the glove and sleeve widths intact.
// Each joint gets its own absolute transform so its parent's non-uniform scale
// cannot skew the child or rotate a glove off the wrist.
function operatorArms(model){
 const {bones,rest,root}=model
 const basis=(axis,across)=>{
  const y=axis.clone().normalize(),x=y.clone().cross(across).normalize()
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
 }
 const parts={}
 for(const side of sides){
  const upper='Humerus'+side,lower='Radius'+side,hand='Palm'+side
  const shoulder=rest[upper].pos,elbow=rest[lower].pos,wrist=rest[hand].pos
  const fore=rest['Middle'+side+'2'].pos.clone().sub(wrist)
  const fingers=rest['Index'+side+'0'].pos.clone().sub(rest['Little'+side+'0'].pos)
  const s=side==='L'?-1:1
  const palm=basis(V(-.145*s,-1,-.18),V(0,0,-1)).multiply(basis(fore,fingers).invert()).multiply(rest[hand].rot)
  const segment=(name,delta)=>{
   const bind=basis(delta,X).invert().multiply(rest[name].rot)
   const length=delta.length()
   const axis0=delta.clone().normalize()
   return (a,b,relaxed=false)=>{
    const axis=b.clone().sub(a)
    const ratio=axis.length()/length
    const rotation=relaxed?basis(axis,X).multiply(bind):Q().setFromUnitVectors(axis0,axis.normalize()).multiply(rest[name].rot)
    place(name,a,rotation,ratio)
   }
  }
  const up=segment(upper,elbow.clone().sub(shoulder)),down=segment(lower,wrist.clone().sub(elbow))
  const anchor=()=>root.worldToLocal(bones[upper].parent.localToWorld(rest[upper].offset.clone()))
  const axis=rest['Middle'+side+'0'].pos.clone().sub(wrist).normalize()
  parts[side]={upper,lower,hand,s,up,down,palm,anchor,axis}
 }
 let active=false
 const local=new T.Matrix4()
 function place(key,p,rotation,length=1){
  const b=bones[key]
  local.compose(p,rotation,V(1,length,1))
  b.matrixAutoUpdate=false
  b.matrix.copy(b.parent.matrixWorld).invert().multiply(root.matrixWorld).multiply(local)
  b.matrixWorldNeedsUpdate=true
  b.updateWorldMatrix(false,false)
 }
 function release(){
  if(!active)return
  active=false
  for(const side of sides){
   const {upper,lower,hand}=parts[side]
   for(const key of [upper,lower,hand]){
    const b=bones[key]
    b.matrixAutoUpdate=true
    b.position.copy(rest[key].offset)
    b.quaternion.copy(rest[key].local)
    b.updateMatrix()
   }
  }
 }
 function neutral(breath){
  active=true
  for(const side of sides){
   const {anchor,hand,s,up,down,palm}=parts[side]
   const a=anchor()
   // Let the forearms fall in towards the belt, with the forearm
   // rotating out a little as the chest fills. Keep segment lengths.
   const b=a.clone().add(V((.077+breath*.003)*s,-.3,.013).setLength(.31))
   const c=b.clone().add(V(.018*s,-.238,-.132-.008*breath).setLength(.2775))
   up(a,b,true);down(b,c,true);place(hand,c,palm)
  }
 }
 function clearance(gun){
  // Pitch and crouch can put the trigger almost inside the shoulder. Keep
  // the receiver clear of the chest before solving both hands against it.
  const wrist=palm.R.clone()
  wrist.applyQuaternion(gun.quaternion).add(gun.position).sub(parts.R.anchor())
  const z=Math.sqrt(Math.max(.0036,.204**2-wrist.x*wrist.x-wrist.y*wrist.y))
  gun.position.z-=Math.max(0,wrist.z+z)
 }
 function grasp(side,world,rotation,resting=false,hilt=null){
  active=true
  const {anchor,s,up,down,hand}=parts[side]
  const a=anchor(),c=root.worldToLocal(world)
  const support=s<0?smooth(.4,.58,a.distanceTo(c)):0
  a.x-=.027*support;a.z-=.055*support
  const aim=c.clone().sub(a),span=aim.length()
  if(span<.0001)aim.set(0,0,-1)
  else aim.multiplyScalar(1/span)
  // A reaching clavicle advances with the supporting hand, while the elbow
  // pole stays on its own side of the torso during a lean.
  const extend=clamp(span-.619,0,.074)
  a.addScaledVector(aim,extend)
  const length=clamp(span-extend,.041,.6349)
  const d=(.329**2-.306**2+length*length)/(2*length)
  const lateral=resting?V(-.096,-.196,.273):V(s*(.121+.29*support),-.347+.1*support,.067)
  lateral.addScaledVector(aim,-lateral.dot(aim))
  if(lateral.lengthSq()<1e-9)lateral.crossVectors(aim,X)
  const b=a.clone().addScaledVector(aim,d).addScaledVector(lateral.normalize(),Math.sqrt(Math.max(0,.329**2-d*d)))
  c.copy(a).addScaledVector(aim,length)
  up(a,b);down(b,c)
  // The grip target describes the prop's orientation. As in the view
  // rig's orient(), the authored palm axes must be applied afterwards.
  const local=root.getWorldQuaternion(Q()).invert().multiply(rotation)
  if(hilt){
   // Constrain the back of the hand against the solved forearm instead
   // of forcing the wrist to reverse during the crossing strike.
   const axis=parts[side].axis.clone().applyQuaternion(local)
   const correction=Q().setFromUnitVectors(axis,c.clone().sub(b).normalize())
   const limit=s>0?.327:.379
   if(correction.w<Math.cos(limit*.5))local.premultiply(correction.rotateTowards(Q(),limit))
   if(s>0){
    const gun=hilt.prop
    gun.quaternion.copy(local).multiply(hilt.mount.clone().invert())
    gun.position.copy(c).sub(hilt.seat.clone().applyQuaternion(gun.quaternion))
    gun.updateWorldMatrix(false,false)
   }
  }
  place(hand,c,local.multiply(rest[hand].rot))
 }
 function relax(side,c,pole,ground,palm0,release){
  active=true
  const {anchor,hand,up,down}=parts[side]
  const a=anchor(),b=looseArm(a,c,pole,ground,release)
  up(a,b);down(b,c)
  const grip=rest['Middle'+side+'2'].pos.clone().sub(rest[hand].pos).normalize()
  const axis=c.clone().sub(b).normalize()
  axis.y=Math.max(-.11,axis.y)
  const palm=Q().setFromUnitVectors(grip,axis.normalize()).multiply(rest[hand].rot)
  place(hand,c,palm0.clone().slerp(palm,release))
 }
 return {neutral,release,clearance,grasp,relax}
}
export function actor(scene,asset,weapons,index,cloth,cullBody=false,kit){
 const model=rig(asset),{root,bones,rest,mixer}=model
 // Unlike an animated bind-pose AABB, this envelope contains crouching,
 // leaning and fallen bodies. Transform it into each mesh's bind space once.
 // The player, each light and the mirror can now reject a rig independently.
 if(cullBody)root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  o.boundingSphere=new T.Sphere(V(0,.91,0),2.65).applyMatrix4(o.matrixWorld.clone().invert())
  o.frustumCulled=true
 })
 model.arms=operatorArms(model)
 const aid=aidMotion(model,kit,false)
 const wing=cloth?canopy(cloth):null
 if(wing){wing.visible=false;root.add(wing)}
 const driven=['Spine','Chest','Neck','Head','Harness'].map(k=>bones[k])
 const authored=driven.map(b=>b.quaternion.clone())
 let gaze=0,bank=0,held,heading=0,turnLag=0,elapsed=10,landing=0,flying=false,descent=0,compression=0
 const neckPose=Q(),torsoPose=Q()
 let detail=0
 const arms=weapons.map(w=>{
  const o=w.clone()
  o.traverse(p=>{if(p.isMesh){p.castShadow=true;p.receiveShadow=true}})
  return o
 })
 const animate=arms.map(equip),parts=arms.map(mounts)
 const hand=offhand()
 let back=false
 scene.add(root)
 let gait=0,shot=0,fall=0,dead=false,travel=0,last=null,drive=0,loadShift=0,cant
 let impact=null,age=0,body=null
 const response=new WeaponRecoil(()=>shotSide)
 let shotSide=.5
 const onImpact=(hit={})=>{
  impact=hit;age=0
 }
 const onShot=m=>{
  shot=1;elapsed=0
  if(m?.i===3)back=!back
  if(m){
   shotSide=((m.serial||1)*.618+index*.23)%1
   response.fire(m.i,m.bits,0)
  }
 }
 function hide(){
  root.visible=false;last=null;flying=false
  if(response.weapon!==-1)response.reset()
  model.arms.release();aid?.clear()
  if(model.contact)model.contact.visible=false
  shot=landing=turnLag=gait=descent=compression=drive=loadShift=0
  elapsed=10
 }
 function update(state,dt,t,culled=false){
  const q=state.players?.find(p=>p.id===index)
  if(!q||!state.play){hide();fall=0;dead=false;body=impact=null;return}
  if(impact&&((age+=dt)>.52||state.replay?.victim===index&&q.hp>0))impact=null
  if(q.hp>0){
   if(dead){hide();dead=false;body=impact=null;fall=0;travel=0}
  }else{
   dead=true
   // The replay already expresses fall in recorded seconds, including 0.44x.
   fall=state.replay?.victim===index?state.replay.fall:Math.min(5,fall+dt)
  }
  if(state.id===index||q.drop?.stage===1){hide();return}
  const range=distance(q,state.loc)
  root.visible=!culled&&range<91&&fall<4.2
  if(!root.visible){hide();return}
  const updateRate=range>51?1/20:range>21?1/40:0
  if(last!==null&&t>last&&t-last<updateRate)return
  const yaw=q.yaw||0,pitch=clamp(q.pitch||0,-.88,.83),lean=clamp(q.peek||0,-1,1)
  const fresh=last===null||t-last>.35
  if(fresh){
   gaze=pitch;bank=lean;heading=yaw;turnLag=0;flying=!!q.drop
  }
  dt=last!==null&&t>last?Math.min(.09,t-last):dt;last=t
  detail=state.portrait||q.fitting||state.replay?0:wardrobeLevel(detail,range,state)
  model.dress(q.look,index,detail)
  const force=!body&&impact?impulse(impact,q):null
  // Start from the last visible pose, even if a fatal packet cancelled a
  // supply action or already cleared the loadout. Only synthesize a pose
  // from the snapshot when there was no preceding visible frame.
  if(!dead||(!body&&fresh))pose(q,state,dt,t,fresh,yaw,pitch,lean,force)
  if(!dead)return
  if(!body){
   aid?.clear()
   root.position.set(q.x,q.y,q.z)
   body=createFall(model,q,force)
   if(wing)wing.visible=false
  }
  if(held&&fall>=.085){root.remove(held);held=null}
  root.position.set(q.x,q.y,q.z)
  body(fall,fresh)
 }
 function pose(q,state,dt,t,fresh,yaw,pitch,lean,force){
  aid?.release()
  // Integrate the short arc across +/- pi. Only the pelvis trails quick turns,
  // never the eyes. Keep turn momentum out of the menu's turntable.
  const delta=Math.atan2(Math.sin(yaw-heading),Math.cos(yaw-heading))
  heading+=delta
  turnLag=state.portrait?0:clamp(turnLag*Math.exp(-dt*15)+delta*.62,-.17,.17)
  if(fresh)descent=compression=landing=0
  if(q.vy<0&&!q.drop)descent=Math.max(descent,-q.vy)
  if(flying&&!q.drop||!q.vy&&descent>2.6){
   compression=flying?.39:clamp((descent-2.6)*.051,0,.27)
   landing=1
  }
  if(!q.vy||q.drop)descent=0
  flying=!!q.drop
  landing=Math.max(0,landing-dt*2.16)
  const injury=force&&!dead?flinch(age,force):0
  // The distance accumulator on the server drives a common left/right foot phase.
  const pace=clamp(q.pace||0,0,1.16)
  gait+=(pace-gait)*(1-Math.exp(-dt*17))
  travel=q.travel??travel+dt*pace*5
  let theta=travel*2.17,footfall=Math.sin(theta),stride=gait
  const airborne=flying||Math.abs(q.vy||0)>.55||!!q.vy&&q.y>floor(q.x,q.z,q.y)+.22
  // Filter the run transition separately from the step cycle. The vest
  // follows the shoulders with a short, damped delay as weight transfers.
  const runGoal=airborne||q.ads||q.load||q.heal?0:smooth(.48,.87,q.speed||0)
  drive+=(runGoal-drive)*(1-Math.exp(-dt*13))
  loadShift+=(Math.sin(theta-.22)*stride-loadShift)*(1-Math.exp(-dt*11))
  const recoil=shot
  shot*=Math.exp(-dt*13)
  const pushX=injury*(force?.x||0),pushZ=injury*(force?.z||0)
  const shock=injury*(.5+.5*(force?.height||0))
  const crouch=Math.max(q.crouch||0,compression*Math.sin(landing*Math.PI))
  const bob=.025*Math.cos(theta*2)*stride-.061*stride-.426*crouch
  const sink=.031*Math.max(0,injury-shock*.62)
  root.position.set(q.x,q.y,q.z)
  root.quaternion.copy(turn(0,-heading,0))
  // PropertyMixer skips unchanged samples. Restore its last unmodified pose,
  // then save this frame's animation before adding aim, impact and lean.
  if(q.weapon!==3||q.fitting||q.drop||dead)model.cast?.clear()
  for(let i=0;i<driven.length;i++)driven[i].quaternion.copy(authored[i])
  mixer.update(dt)
  for(let i=0;i<driven.length;i++)authored[i].copy(driven[i].quaternion)
  const ease=1-Math.exp(-dt*24)
  // A missed packet or distant LOD step can reverse pitch and lean at
  // once. Limit the *change* as well as the final pose. Ordinary small
  // movements still use the original time-based response.
  const rise=Math.min(.245,dt*6.8),shift=Math.min(.48,dt*11)
  gaze+=clamp((pitch-gaze)*ease,-rise,rise)
  bank+=clamp((lean-bank)*ease,-shift,shift)
  const focus=q.use&&q.heal>0?windowed(q.useProgress||0,.085,.309,.713,.941):0
  const angle=gaze*(flying?.42:1)
  if(wing){
   wing.visible=q.drop?.stage===3
   wing.rotation.z=.042*Math.sin(t*2.1+index)
  }
  const peek=bank
  const studio=!!state.portrait||!!q.fitting
  const ready=studio&&q.readyPose&&!q.fitting
  const breath=studio?Math.sin(t*1.73)+.2*Math.sin(t*3.46):
   Math.sin(t*1.66+(q.id??0)*1.82)*(q.ads?.24:.56)*(1-.65*stride)
  const balance=ready?Math.sin(t*.763):0
  const hips=V(.128*peek+.029*footfall*stride+.026*pushX,.9+bob-sink,
   .026*pushZ+.031*crouch-.072*angle)
  if(ready)hips.set(.012+.007*balance,.879+.002*Math.cos(t*1.51),.021+.004*balance)
  else if(studio)hips.set(.012+.003*breath,.902,-.002+.002*breath)
  bones.Hips.position.copy(bones.Hips.parent.worldToLocal(root.localToWorld(hips)))
  const lag=turnLag
  model.bend('Hips',ready?turn(-.049,-.064,.014+.009*balance):studio?turn(.009,-.025,.009):turn(.036*stride,lag-.069*footfall*stride,-.042*peek-.035*pushX))
  bones.Spine.rotateZ(-.237*peek-.054*pushX+.017*loadShift+.004*breath)
  bones.Spine.rotateX(angle*.145-.046*stride-.142*crouch+.061*pushZ)
  // The bind axes of Neck and Head lean by different amounts. Applying local
  // yaw after roll used to compound across both links, steering the eyes away
  // from the barrel in a low lean. Solve a bounded sight pose in body space,
  // then convert each link through its actual parent and the GLB bind basis.
  const carry=q.fitting?.022:ready?.124+.016*balance:.131
  const chest=turn(angle*.547-.069*stride-.044*drive-.13*crouch+pushZ*.143-(ready?.081:0)-.011*breath,
   carry+.05*footfall*stride+.41*lag+.113*shock*(force?.twist||0),
   -.408*peek-.019*stride-.149*pushX)
  chest.multiply(rest.Chest.local.clone().invert().multiply(authored[1]))
  // A small independent scan over the shoulder. The standard sight-arc
  // limiter below still applies and a weapon inspection stays centred.
  const scan=ready?.153+.063*Math.sin(t*.486)+.031*Math.sin(t*.939):0
  const nod=force?.head?.123:.052
  const view=turn(angle*.90+nod*pushZ-.243*focus,scan,-.144*peek-nod*pushX-.046*focus)
  // Solve in the rib cage frame so turning the whole character never
  // becomes neck motion. Keep the last safe pose across skipped samples.
  if(fresh||studio||dead)torsoPose.copy(chest)
  else torsoPose.rotateTowards(chest,Math.min(.25,dt*9))
  chest.copy(torsoPose)
  const relative=chest.clone().invert().multiply(view)
  const arc=relative.angleTo(Q())
  if(arc>.45)relative.slerp(Q(),1-.45/arc)
  if(fresh||studio||dead)neckPose.copy(relative)
  else neckPose.rotateTowards(relative,Math.min(.218,dt*6.4))
  view.copy(chest).multiply(neckPose)
  const collar=chest.clone().slerp(view,.43)
  model.orient('Chest',root.quaternion.clone().multiply(chest))
  model.orient('Neck',root.quaternion.clone().multiply(collar))
  model.orient('Head',root.quaternion.clone().multiply(view))
  bones.Harness.rotateX(.047*Math.cos(theta*2-.42)*stride-.031*drive+.006*breath)
  bones.Harness.rotateZ(-.023*loadShift)
  for(let side of sides){
   const s=side==='L'?-1:1,u=s*footfall
   const swing=Math.max(0,-Math.cos(theta)*s)
   const raise=airborne?(flying?.154:(.17+.035*s)*(.22+.78*smooth(-5.3,-1.1,q.vy))):(.112+.042*drive-.025*crouch)*swing*stride
   if(studio){
    // The showroom lives in the near camera's coordinates. Querying the map
    // floor here used to lift both boots by 22 cm at some camera depths.
    const ground=root.localToWorld(ready?V(.186*s,.1085,.108*s):V(.172*s,.1085,.049*s))
    const pole=root.localToWorld(V(.212*s,.464,-.58))
    const flat=root.quaternion.clone().multiply(turn(0,(ready?-.154:-.117)*s))
    model.chain(['Thigh'+side,'Calf'+side,'Boot'+side],ground,pole,flat)
    continue
   }
   // Foot travelling opposite the actual displacement is in its support
   // phase. Lateral steps widen the stance and retain toe clearance.
   const across=q.lateral||0,forward=q.forward??1,wide=Math.abs(across)
   // Flatten the stance part of the sine to keep the sole planted
   // longer, returning to the original footprint at full extension.
   const step=u*(1+.22*(1-u*u))
   let p=V(s*(.143+(.032+wide*.051)*stride+.05*crouch)-step*.128*stride*across,
    .109+raise,.015+step*.302*stride*forward+.13*s*(1-stride)+.062*s*wide*stride)
   const world=root.localToWorld(p)
   if(!airborne)world.y+=clamp(floor(world.x,world.z,q.y+.01)-q.y,-.164,.22)
   const pole=root.localToWorld(V(s*(.173+.092*crouch),.49,-.57))
   const pitch=airborne?-.18+.125*s:(-u*(.19+.094*drive)*stride*forward-.054*swing)*smooth(0,.062,raise)
   const rot=root.quaternion.clone().multiply(turn(pitch,-.087*s-.152*across*stride))
   model.chain(['Thigh'+side,'Calf'+side,'Boot'+side],world,pole,rot)
  }
  let id=q.weapon??3,gun=arms[id]
  const next=q.drop||q.fitting?null:gun
  if(next!==held){if(held)root.remove(held);held=next;if(held)root.add(held)}
  if(q.drop||q.fitting)aid?.clear()
  if(q.fitting){
   model.arms.neutral(breath)
   return
  }
  if(q.drop){
   model.arms.release()
   for(let side of sides){
    const s=side==='L'?-1:1,open=q.drop.stage===3
    const grip=root.localToWorld(open?V(.33*s,1.77,-.135):V(.65*s,1.38,-.21))
    const elbow=root.localToWorld(V(.59*s,1.35,.18))
    model.chain(['Humerus'+side,'Radius'+side,'Palm'+side],grip,elbow,root.quaternion.clone().multiply(turn(open?1.08:.22,-s*.25,s*.57)))
   }
   return
  }
  parts[id](q.bits)
  let progress=q.load&&guns[id]?.load?clamp(1-q.load/reloadTime(id,q.bits),0,1):0
  response.equip(id);response.advance(dt)
  const kick=response.history.length?response.pose(q.ads?1:0):null
  // Carry pitch and elbows ease with the same acceleration as the feet.
  const sprint=drive*stride*(1-recoil)
  let lower=Math.sin(Math.PI*progress),tilt=angle+(kick?kick.pitch*.83:0)-.337*lower-.187*(q.ads?0:stride)-.102*sprint
  gun.position.copy(gunPivot)
  gun.position.y+=bob+.005*breath+(q.ads?.087:0)+.205*Math.sin(tilt)-lower*.118-sink+.027*pushZ
  gun.position.z+=(kick?.z||0)*.74-.026*crouch+.132*lower+.098*Math.abs(tilt)
  gun.position.y-=.042*peek*peek
  gun.position.x+=.274*peek+.017*footfall*stride+.045*pushX
  if(state.portrait){gun.position.y-=.098;gun.position.z-=.004;tilt=-.412+.011*Math.sin(t*1.9)}
  gun.quaternion.copy(turn(tilt,-.082*stride+.28*lower+.16*sprint,-.16*peek-.6*lower-.071*pushX+(kick?.roll||0)*.62))
  if(id===12){
   cant=bowRoll(q.drawTicks,Number(!!q.ads),cant,dt)
   gun.rotateZ(-cant)
  }else cant=undefined
  if(id===3)carryMelee(gun,meleeId(q.melee),elapsed,!back,!!state.portrait,tilt,hand,root)
  const wristY=gun.position.y
  aid?.lower(q,gun)
  if(id===3&&!state.portrait)hand.wrist.y+=gun.position.y-wristY
  if(!dead&&id!==3)model.arms.clearance(gun)
  gun.updateWorldMatrix(true,false)
  let motion=animate[id](id,progress,recoil,elapsed,q.rounds,false,null,q.drawTicks,dt)
  if(id===3)motion.hand=hand
  elapsed+=dt
  for(let side of sides)reach(model,side,gun,id,progress,motion,false,recoil)
  if(id===3){
   if(gun.visible)(model.cast??=palmCast(model)).show(hand)
   else model.cast?.clear()
  }
  aid?.pose()
 }
 return {update,onShot,onImpact,root}
}
