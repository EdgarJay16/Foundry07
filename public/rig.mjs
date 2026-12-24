import {twinRelease,extractorTravel,separateLiveRound} from './shot-shell.mjs'
import {GunMotion} from './gun-motion.mjs'
import {pumpPull,WeaponRecoil} from './recoil.mjs'
import {canopy} from './canopy.mjs'
import {mounts,walnut} from './furniture.mjs'
import * as T from 'three/webgpu'
import {clone} from './vendor/SkeletonUtils.js'
import {clamp,floor,distance,guns,trace,dir,eyePoint} from './world.mjs'
import {normalizeLook,dyes,lenses,piping} from './outfit.mjs'
import {reloadTime} from './loadout.mjs'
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
function tailoring(root){
 const pieces=[]
 let wearing=''
 root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const source=o.geometry,attrs=source.attributes,recipes=attrs._gear?.array
  if(!recipes)return
  const g=new T.BufferGeometry()
  for(const [k,a] of Object.entries(attrs)){
   if(k==='_gear')continue
   g.setAttribute(k,k==='position'||k==='color'?a.clone():a)
  }
  // Sleeves have no optional geometry. Exclude the variant index buffer there.
  const options=recipes.some(v=>v>=64)
  g.setIndex(options?source.index.clone():source.index)
  o.geometry=g
  const colors=g.attributes.color,xyz=g.attributes.position
  const width=colors.itemSize,base=attrs.color.array,vertices=attrs.position.array
  const peak=colors.normalized?2**(8*colors.array.BYTES_PER_ELEMENT)-1:1
  // Four lining vertices behind each heel sat below the rubber tread.
  // Recess them into the sole without raising the entire foot off the floor.
  if(o.skeleton.bones.some(b=>b.name==='BootL')){
   for(let i=0;i<xyz.count;i++)if(xyz.getY(i)<.00048)xyz.setY(i,.015)
  }
  pieces.push((code,prev)=>{
   if(options&&(prev[5]!==code[5]||prev[6]!==code[6])){
    const ids=source.index.array,dst=g.index.array
    let count=0
    for(let i=0;i<ids.length;i+=3){
     const group=recipes[ids[i]]>>6
     if(group&&group!==(group<=2?+code[5]:2+(+code[6])))continue
     dst[count++]=ids[i];dst[count++]=ids[i+1];dst[count++]=ids[i+2]
    }
    g.index.needsUpdate=true
    g.setDrawRange(0,count)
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
 return (value,index)=>{
  if(value===wearing&&wearing)return
  const look=normalizeLook(value,index)
  if(look===wearing)return
  for(const style of pieces)style(look,wearing)
  wearing=look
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
 function chain(names,target,pole,endRotation){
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
  const solve=(name,axis,v)=>{
   const rot=Q().setFromUnitVectors(axis.normalize(),v.normalize().applyQuaternion(inverse))
   orient(name,frame.clone().multiply(rot))
  }
  solve(a,bindU,elbow);solve(b,bindL,wrist);orient(c,endRotation)
 }
 return {root,rest,bones,world,mixer,orient,bend,chain,dress:tailoring(root)}
}
export function prepareMaterials(models,textures){
 const fixed=new Set()
 for(let [index,g] of models.entries())g.scene.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=index===4||index===6;o.receiveShadow=o.castShadow
  const m=o.material
  if(fixed.has(m))return
  fixed.add(m)
  if(m.name==='walnut'){
   const [color,normal,orm]=walnut()
   m.map=color;m.normalMap=normal;m.normalScale.setScalar(.52)
   m.roughnessMap=m.aoMap=orm;m.metalness=0;m.roughness=.81;m.color.multiplyScalar(1.34)
   return
  }
  const textile=['Ripstop','coat','tape','cloth'].includes(m.name),rubber=['Nitrile','grip'].includes(m.name)
  const glass=m.name==='Quartz',k=4+3*(textile?3:rubber?4:5)
  m.map=textures[k];m.normalMap=textures[k+1];m.normalScale.setScalar(textile?.61:glass?.026:rubber?.47:.32)
  m.roughnessMap=textures[k+2]
  m.roughness=glass?.20:clamp(m.roughness*(textile?1.38:rubber?1.24:1.29),textile?.8:rubber?.68:.48,1)
  m.aoMap=textures[k+2]
  if(!textile&&!rubber&&!glass){m.metalnessMap=textures[k+2];m.metalness=Math.min(.98,m.metalness*1.21)}
  m.color.multiplyScalar(index===4?1.75:1.45)
  if(m.name==='baffle'){m.envMapIntensity=.026;m.roughness=1;m.normalScale.setScalar(.023)}
  if(glass){m.envMapIntensity=3.18;m.color.multiplyScalar(1.46)}
 })
}
function equip(g){
 let mag=g.getObjectByName('F07_Magazine'),bolt=g.getObjectByName('F07_Bolt')
 const origin=mag?.position.clone(),home=bolt?.position.clone()
 const drum=g.getObjectByName('F07_Drum')
 if(drum){
  const hammer=g.getObjectByName('F07_Hammer')
  const crane=g.getObjectByName('F07_Crane')
  const centre=drum.position.clone()
  let indexed=false,step=0
  return (id,p,fire,elapsed=10)=>{
   // Rotate once per report, even at low frame rates. The yoke carries
   // both chamber and rims. The hammer settles on each indexed chamber.
   const recent=elapsed<.19
   if(recent&&!indexed)step=(step+1)%6
   indexed=recent
   const angle=(step-1+smooth(.012,.132,elapsed))*Math.PI/3
   const swing=windowed(p,.098,.224,.717,.836)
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
 if(hinge)return (id,p,fire,elapsed,rounds)=>{
  const opening=windowed(p,.16,.31,.72,.839)
  const lever=windowed(p,.065,.147,.771,.858)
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
  return {angle,shift,handShift,cycle:0,travel:0,hinge:hinge.position}
 }
 return (id,progress,fire,elapsed=10)=>{
  // Maintain a common magazine frame for the grip IK and the independent mesh.
  // The retained magazine passes below the camera at the waist.
  const pull=windowed(progress,.16,.36,.431,.647)
  const out=windowed(progress,.213,.355,.437,.567)
  const pouch=windowed(progress,.28,.387,.42,.51)
  const heavy=id===7,manual=id===6
  let shift=V(-out*(heavy?.073:.047),-pull*(id===2?.147:heavy?.194:.164)-pouch*.103,pull*(id===2?.033:-.022)+pouch*.09)
  let angle=turn((heavy?.19:.08)*out,-.082*out,-.167*out)
  if(mag){
   mag.position.copy(origin).add(shift);mag.quaternion.copy(angle)
   mag.visible=true
  }
  // The bolt-action stays locked during recoil. Delay hand-off until the
  // shoulder has taken the impulse, retract, feed, then return to the grip.
  const cycle=manual?(progress?windowed(progress,.678,.734,.89,.973):windowed(elapsed,.12,.26,.64,.79)):0
  let slide=windowed(progress,.746,.817,.841,.885)
  slide=Math.max(slide,manual?(progress?0:windowed(elapsed,.29,.405,.455,.592)):fire)
  const pump=id===5&&!progress?pumpPull(elapsed):0
  const travel=pump||(id===5&&!progress?0:(id===2?.031:manual?.085:.044)*slide)
  if(bolt){bolt.position.copy(home);bolt.position.z+=travel}
  return {angle,shift,travel,cycle,pump}
 }
}
function reach(model,side,gun,id,pull,motion,fp,flex){
 const left=side==='L',s=left?-1:1,p=palm[side].clone()
 let rotate=Q(),take=0,rack=0
 if(left){
  if(gun.getObjectByName('F07_Stop')?.visible){p.y-=.031;p.z+=.013;rotate=turn(.11,-.18,-.43)}
  if(gun.getObjectByName('F07_Angle')?.visible){p.y-=.014;p.z+=.004;rotate=turn(.07,-.08,-.16)}
  if(id===2||id===11){p.set(-.057,-.118,.132);rotate=turn(-.095,.23,.27)}
  if(id===3){p.set(-.248,-.187,-.125);rotate=turn(-.26,.14,-.68)}
  if(motion.pump){p.z+=motion.pump;rotate.multiply(turn(-motion.pump*.78,0,motion.pump*.52))}
  const twin=!!motion.hinge
  if(twin){
   p.sub(motion.hinge).applyQuaternion(motion.angle).add(motion.hinge)
   rotate.premultiply(motion.angle)
  }
  take=motion.wheel?windowed(pull,.077,.223,.692,.828):twin?windowed(pull,.313,.419,.678,.765):windowed(pull,.012,.142,.664,.74)
  rack=id===6||twin||motion.wheel?0:windowed(pull,.681,.762,.855,.986)
  const wrap=motion.wheel?turn(.22,.06,-.27):twin?turn(.14,-.15,-.27):turn(id===2?1.78:1.46,-.076,.024)
  const grip=motion.wheel?V(0,-.021,.036):twin?V(0,.008,-.157):id===2?V(0,-.169,.08):V(0,id===7?-.173:-.145,-.099)
  const offset=V(.105,id===2?.046:.052,-.082).applyQuaternion(wrap)
  p.lerp(grip.sub(offset).applyQuaternion(motion.angle).add(motion.handShift||motion.shift),take)
  rotate.slerp(motion.angle.clone().multiply(wrap),take)
  p.lerp(id===2?V(-.091,-.018,.152+motion.travel):V(-.138,-.046,.212+motion.travel),rack)
  rotate.slerp(turn(.15,.05,.36),rack)
  p.y-=.027*Math.sin(take*Math.PI)+.028*Math.sin(rack*Math.PI)
  p.x-=.034*Math.sin(take*Math.PI)
 }else if(id===3)p.z-=.065
 else if(motion.cycle){
  p.lerp(V(.112,-.055,.196+motion.travel),motion.cycle)
  p.x+=.047*Math.sin(motion.cycle*Math.PI)
  rotate.slerp(turn(.14,-.18,-.42),motion.cycle)
 }
 const dest=gun.localToWorld(p)
 if(fp&&left&&id===3)dest.set(-.236,-.232,-.406)
 const orientation=gun.getWorldQuaternion(Q()).multiply(rotate)
 if(fp){
  const pole=model.root.localToWorld(V(s*.411,-.516,.008))
  model.chain(['Humerus'+side,'Radius'+side,'Palm'+side],dest,pole,orientation)
 }else model.arms.grasp(side,dest,orientation)
 if(!left)model.bend('IndexR1',turn(flex*.236,.014,0))
 else for(let f of ['Middle','Ring','Little','Index'])model.bend(f+'L1',turn(-.16*Math.sin(take*Math.PI)-.11*rack,.04*rack,0))
}
export function firstPerson(scene,asset,weapons){
 const model=rig(asset),mechanics=weapons.map(equip)
 scene.add(model.root)
 const carry=new GunMotion()
 let press=0,tuck=0,elapsed=10,owner=-1,weapon=-1
 const parts=weapons.map(mounts)
 function shot(){press=1;elapsed=0}
 function update(state,dt,t,gun){
  const {weapon:id,ads,play,loading,impulse}=state
  model.root.visible=play&&!state.loc?.drop&&!state.replay
  if(!model.root.visible){if(owner!==-1)carry.clear();owner=weapon=-1;return}
  if(owner!==state.id||weapon!==id){
   owner=state.id;weapon=id
   press=tuck=0;elapsed=10
  }
  model.dress(state.look??state.loc.look,state.id)
  const p=state.reload||0
  parts[id](state.bits)
  const pose=carry.step(state,dt,t)
  const motion=mechanics[id](id,p,press,impulse?.age??elapsed,state.rounds)
  elapsed+=dt
  press=Math.max(0,press-dt*17)
  const aim=dir(state.yaw,state.pitch)
  const eye=eyePoint(state.loc,state.yaw)
  const d=trace(eye.x,eye.y,eye.z,...aim,1.08)
  tuck+=(clamp((.84-d)*2,0,1)*(1-ads)-tuck)*(1-Math.exp(-dt*19))
  const lower=state.swap||0,support=id===7?windowed(p,.1,.22,.61,.74):0
  gun.position.x+=pose.x-.014*loading
  gun.position.y+=pose.y-.062*lower+.236*loading-tuck*.052-.038*support-.017*motion.cycle
  gun.position.z+=pose.z+tuck*.12-loading*.069
  gun.rotation.x+=pose.pitch-.33*lower+.56*loading-.41*tuck
  gun.rotation.y+=pose.yaw+tuck*.37-.097*loading
  gun.rotation.z+=pose.roll-.084*support+.087*motion.cycle
  if(id===11&&p){
   // The wheel opens toward the supporting palm. Hold the receiver
   // below the eye line so that neither wrist can cover the next target.
   gun.position.y-=.083*loading;gun.position.z-=.051*loading
   gun.rotation.z+=.315*loading
  }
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
  gun.updateMatrixWorld(true)
  model.mixer.update(dt)
  for(let side of sides)reach(model,side,gun,id,p,motion,true,press)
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
  parts[side]={upper,lower,hand,s,up,down,palm,anchor}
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
 function neutral(){
  active=true
  for(const side of sides){
   const {anchor,hand,s,up,down,palm}=parts[side]
   const a=anchor()
   const b=a.clone().add(V(.093*s,-.295,.013))
   const c=b.clone().add(V(.037*s,-.239,-.136))
   up(a,b,true);down(b,c,true);place(hand,c,palm)
  }
 }
 function clearance(gun,id){
  // Pitch and crouch can put the trigger almost inside the shoulder. Keep
  // the receiver clear of the chest before solving both hands against it.
  const wrist=palm.R.clone()
  if(id===3)wrist.z-=.065
  wrist.applyQuaternion(gun.quaternion).add(gun.position).sub(parts.R.anchor())
  const z=Math.sqrt(Math.max(.0036,.204**2-wrist.x*wrist.x-wrist.y*wrist.y))
  gun.position.z-=Math.max(0,wrist.z+z)
 }
 function grasp(side,world,rotation){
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
  const lateral=V(s*(.121+.29*support),-.347+.1*support,.067)
  lateral.addScaledVector(aim,-lateral.dot(aim))
  if(lateral.lengthSq()<1e-9)lateral.crossVectors(aim,X)
  const b=a.clone().addScaledVector(aim,d).addScaledVector(lateral.normalize(),Math.sqrt(Math.max(0,.329**2-d*d)))
  c.copy(a).addScaledVector(aim,length)
  up(a,b);down(b,c)
  place(hand,c,root.getWorldQuaternion(Q()).invert().multiply(rotation))
 }
 return {neutral,release,clearance,grasp}
}
export function actor(scene,asset,weapons,index,cloth,cullBody=false){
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
 const wing=cloth?canopy(cloth):null
 if(wing){wing.visible=false;root.add(wing)}
 const driven=['Spine','Chest','Neck','Head','Harness'].map(k=>bones[k])
 const authored=driven.map(b=>b.quaternion.clone())
 let gaze=0,bank=0,held,heading=0,turnLag=0,elapsed=10,landing=0,flying=false,descent=0,compression=0
 const neckPose=Q(),torsoPose=Q()
 const arms=weapons.map(w=>{
  const o=w.clone()
  o.traverse(p=>{if(p.isMesh){p.castShadow=true;p.receiveShadow=true}})
  return o
 })
 const animate=arms.map(equip),parts=arms.map(mounts)
 scene.add(root)
 let gait=0,shot=0,hurt=0,stagger=0,vel=0,fall=0,dead=false,travel=0,last=null,face=0
 const response=new WeaponRecoil(()=>shotSide)
 let shotSide=.5
 const onImpact=(hit={})=>{
  hurt=hit.head?1.07:.95;vel=hit.kill?3.4:hit.head?3:2.6
 }
 const onShot=m=>{
  shot=1;elapsed=0
  if(m){
   shotSide=((m.serial||1)*.618+index*.23)%1
   response.fire(m.i,m.bits,0)
  }
 }
 function hide(){
  root.visible=false;last=null;flying=false
  if(response.weapon!==-1)response.reset()
  model.arms.release()
  shot=hurt=vel=stagger=landing=turnLag=gait=descent=compression=0
  elapsed=10
 }
 function update(state,dt,t,culled=false){
  const q=state.players?.find(p=>p.id===index)
  if(!q||!state.play){hide();fall=0;dead=false;return}
  if(q.hp>0){fall=0;dead=false}
  else if(!dead){
   dead=true;fall=0
   face=Math.sign(Math.sin(index*12.11+(q.yaw||0)))||1
  }
  if(dead)fall=state.replay?.victim===index?state.replay.fall:Math.min(5,fall+dt)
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
  model.dress(q.look,index)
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
  landing=Math.max(0,landing-dt*2.6)
  const collapse=smooth(.03,.78,fall)
  // The distance accumulator on the server drives a common left/right foot phase.
  const pace=clamp(q.pace||0,0,1.16)
  gait+=(pace-gait)*(1-Math.exp(-dt*17))
  travel=q.travel??travel+dt*pace*5
  let theta=travel*2.56,footfall=Math.sin(theta),stride=gait*(1-collapse)
  const airborne=flying||Math.abs(q.vy||0)>.55
  const recoil=shot,injury=hurt
  shot*=Math.exp(-dt*13);hurt*=Math.exp(-dt*7)
  vel+=(-49*stagger-11*vel)*Math.min(dt,.04)
  stagger+=vel*Math.min(.04,dt)
  const crouch=Math.max(q.crouch||0,compression*Math.sin(landing*Math.PI))*(1-collapse)
  const bob=.025*Math.cos(theta*2)*stride-.061*stride-.426*crouch
  const sink=.677*collapse+.074*smooth(.4,.64,fall)-.027*Math.sin(fall*24)*Math.exp(-6*Math.max(fall-.51,0))*collapse
  root.position.set(q.x,q.y,q.z)
  root.quaternion.copy(turn(0,-heading,0))
  // PropertyMixer skips unchanged samples. Restore its last unmodified pose,
  // then save this frame's animation before adding aim, impact and lean.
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
  const angle=gaze*(1-collapse)*(flying?.42:1)
  if(wing){
   wing.visible=q.drop?.stage===3
   wing.rotation.z=.042*Math.sin(t*2.1+index)
  }
  const peek=bank*(1-collapse)
  const studio=!!state.portrait||!!q.fitting
  const hips=V(.128*peek+.029*footfall*stride+.159*face*collapse,.9+bob-sink,
   .106*collapse+.031*crouch-.072*angle)
  if(studio)hips.set(.012,.902,-.002)
  bones.Hips.position.copy(bones.Hips.parent.worldToLocal(root.localToWorld(hips)))
  const side=face*collapse,lag=turnLag*(1-collapse)
  model.bend('Hips',studio?turn(.009,-.025,.009):turn(.036*stride,lag-.069*footfall*stride,-.042*peek-side))
  bones.Spine.rotateZ(-.237*peek-.27*side)
  bones.Spine.rotateX(angle*.145-.046*stride-.142*crouch-.092*collapse)
  // The bind axes of Neck and Head lean by different amounts. Applying local
  // yaw after roll used to compound across both links, steering the eyes away
  // from the barrel in a low lean. Solve a bounded sight pose in body space,
  // then convert each link through its actual parent and the GLB bind basis.
  const carry=q.fitting?.022:.131
  const chest=turn(angle*.547-.079*stride-.13*crouch+stagger*.37-.072*collapse,
   carry*(1-collapse)+.05*footfall*stride+.41*lag,
   -.408*peek-.019*stride+.049*injury-1.574*side)
  chest.multiply(rest.Chest.local.clone().invert().multiply(authored[1]))
  const view=turn(angle*.90+.032*injury-.092*collapse,0,-.144*peek-1.75*side)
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
  bones.Harness.rotateX(.056*Math.cos(theta*2-.42)*stride)
  for(let side of sides){
   let s=side==='L'?-1:1,u=s*Math.sin(theta),raise=airborne?.154:.131*Math.max(0,-Math.cos(theta)*s)*stride
   if(studio){
    // The showroom lives in the near camera's coordinates. Querying the map
    // floor here used to lift both boots by 22 cm at some camera depths.
    const ground=root.localToWorld(V(.172*s,.1085,.049*s))
    const pole=root.localToWorld(V(.212*s,.464,-.58))
    const flat=root.quaternion.clone().multiply(turn(0,-.117*s))
    model.chain(['Thigh'+side,'Calf'+side,'Boot'+side],ground,pole,flat)
    continue
   }
   // Foot travelling opposite the actual displacement is in its support
   // phase. Lateral steps widen the stance and retain toe clearance.
   const across=q.lateral||0,forward=q.forward??1,wide=Math.abs(across)
   let p=V(s*(.143+(.032+wide*.051)*stride+.05*crouch)-u*.128*stride*across+collapse*(s*.143-.24*face),
    .109+raise,.015+u*.302*stride*forward+.13*s*(1-stride)+.062*s*wide*stride-.472*collapse)
   let world=root.localToWorld(p),f=floor(world.x,world.z,q.y+.01)
   if(!airborne)world.y+=clamp(f-q.y,-.164,.22)
   const pole=root.localToWorld(V(s*(.173+.18*collapse+.092*crouch),.49-.24*collapse,-.57))
   const pitch=(-u*.19*stride*forward+.21*raise)*smooth(0,.062,raise)
   const rot=root.quaternion.clone().multiply(turn(pitch,-.087*s-.152*across*stride,s*.94*collapse))
   model.chain(['Thigh'+side,'Calf'+side,'Boot'+side],world,pole,rot)
  }
  let id=q.weapon??3,gun=arms[id]
  const next=q.drop||q.fitting?null:gun
  if(next!==held){if(held)root.remove(held);held=next;if(held)root.add(held)}
  if(q.fitting){
   model.arms.neutral()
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
  const sprint=!q.ads&&!q.load&&q.speed>.82?stride*(1-recoil):0
  let lower=Math.sin(Math.PI*progress),tilt=angle+(kick?kick.pitch*.83:0)-.337*lower-.187*(q.ads?0:stride)-.102*sprint
  gun.position.copy(gunPivot)
  gun.position.y+=bob+(q.ads?.087:0)+.205*Math.sin(tilt)-lower*.118-sink-collapse*.443
  gun.position.z+=(kick?.z||0)*.74-.026*crouch+.132*lower+.098*Math.abs(tilt)
  gun.position.y-=.042*peek*peek
  gun.position.x+=.274*peek+.017*footfall*stride+.46*face*collapse
  if(state.portrait){gun.position.y-=.088;gun.position.z+=.032;tilt=-.412+.011*Math.sin(t*1.9)}
  gun.quaternion.copy(turn(tilt,-.082*stride+.28*lower+.16*sprint,-.16*peek-.6*lower-.18*injury-side*1.51+(kick?.roll||0)*.62))
  if(!dead)model.arms.clearance(gun,id)
  gun.updateWorldMatrix(true,false)
  let motion=animate[id](id,progress,recoil,elapsed)
  elapsed+=dt
  for(let side of sides)reach(model,side,gun,id,progress,motion,false,recoil)
 }
 return {update,onShot,onImpact,root}
}
