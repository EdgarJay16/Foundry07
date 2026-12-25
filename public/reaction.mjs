// Presentation only. The recorded shot and the last movement sample define
// this body. No contacts feed back into damage, collision or network state.
import * as T from 'three/webgpu'
import {clamp,floor,trace} from './world.mjs'

const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion()
const turn=(x,y,z=0)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const phase=(a,b,t)=>{const k=clamp((t-a)/(b-a),0,1);return k*k*(3-2*k)}
const up=V(0,1,0)
export function impulse(hit,q){
 const {from,to,head,shield,count,i}=hit
 const c=Math.cos(q.yaw||0),s=Math.sin(q.yaw||0)
 const wx=(to?.[0]??0)-(from?.[0]??0),wz=(to?.[2]??0)-(from?.[2]??0)
 const n=Math.hypot(wx,wz)
 const x=n>.01?(wx*c+wz*s)/n:0,z=n>.01?(wz*c-wx*s)/n:1
 const offset=to?clamp(((to[0]-q.x)*c+(to[2]-q.z)*s)*4,-1,1):0
 const height=head?1:to?clamp((to[1]-q.y-.55+.36*(q.crouch||0))/.99,0,1):.68
 const power=(head?1.22:shield?.77:1)*(i===3?1.1:1+Math.min(5,(count||1)-1)*.065)
 return {x,z,height,power,twist:clamp(-offset*z+.47*x,-1,1),head,serial:hit.serial||0}
}

// Analytic fast muscle response and a much smaller countermotion. Unlike a
// spring advanced once per frame this samples the same arc at 15 and 144 Hz.
export function flinch(age,force){
 return 1.78*(Math.exp(-8*age)-Math.exp(-63*age))*Math.cos(16*age)*force.power
}

// Resolve a two-link arm with the elbow on the reachable circle around the
// shoulder/wrist axis. Rotate its pole towards the floor normal on contact.
export function looseArm(a,c,pole,ground,release){
 const axis=c.clone().sub(a),distance=clamp(axis.length(),.13,.633)
 if(axis.lengthSq()<1e-10)axis.set(0,-1,0)
 axis.normalize()
 c.copy(a).addScaledVector(axis,distance)
 const along=(.329**2-.306**2+distance*distance)/(2*distance)
 const radius=Math.sqrt(Math.max(0,.329**2-along*along))
 const b=a.clone().addScaledVector(axis,along)
 pole.addScaledVector(axis,-pole.dot(axis))
 if(pole.lengthSq()<1e-9)pole.crossVectors(axis,Math.abs(axis.y)<.9?up:V(1,0,0))
 pole.normalize()
 const y=b.y+radius*pole.y
 const support=clamp(y,ground,ground+.068+.48*(1-release))
 if(y!==support){
  const normal=up.clone().addScaledVector(axis,-axis.y)
  const length=normal.length()
  if(length>.0001){
   normal.normalize()
   const part=clamp((support-b.y)/(length*radius),-1,1)
   pole.addScaledVector(normal,-pole.dot(normal)).normalize()
   pole.multiplyScalar(Math.sqrt(1-part*part)).addScaledVector(normal,part)
  }
 }
 return b.addScaledVector(pole,radius)
}

// Integrate pelvis translation, rotation around the support and the two
// separate floor contacts once. Sampling this small track is reversible for
// the slow-motion replay and needs no unbounded catch-up after a long frame.
const rate=120,steps=156
function trajectory(y,vy,speed,omega,base,limit){
 const samples=new Float32Array((steps+1)*3)
 let angle=0,travel=0
 for(let k=0;k<=steps;k++){
  samples[k*3]=y;samples[k*3+1]=angle;samples[k*3+2]=travel
  vy-=9.81/rate;y+=vy/rate
  if(y<base){
   y=base;vy=vy<-.62?-.135*vy:0
   speed*=.82
  }
  travel+=speed/rate
  speed*=.993
  omega+=(14.8*Math.sin(angle)+.87-.46*omega)/rate
  angle+=omega/rate
  if(angle>limit){
   angle=limit;omega=omega>.68?-.163*omega:0
  }
 }
 return samples
}

// In shadowed yards and under roofs the direct sun casts no local contact
// shadow. Project a soft pressure footprint only on a continuous, level deck.
// This is geometry with vertex opacity, so no decal atlas or depth readback.
function footprint(root){
 const vertices=[],color=[],indices=[]
 const n=22
 for(const [z,w,h,density] of [[.23,.496,.66,.62],[-.31,.382,.59,.34],[.62,.279,.34,.43]]){
  const begin=vertices.length/3
  for(const [j,[radius,fade]] of [[.001,1],[.35,.86],[.68,.38],[1,0]].entries()){
   for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n
    vertices.push(Math.cos(a)*radius*w,0,z+Math.sin(a)*radius*h)
    color.push(.011,.016,.022,density*fade)
    if(!j)continue
    const u=begin+(j-1)*n+i,v=begin+(j-1)*n+(i+1)%n
    indices.push(u,v,v+n,u,v+n,u+n)
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(color,4))
 geo.setIndex(indices)
 geo.computeVertexNormals()
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})
 const mark=new T.Mesh(geo,mat)
 mark.name='F07_Contact'
 mark.visible=false
 root.add(mark)
 return mark
}

export function createFall(model,q,hit){
 const {root,bones,rest}=model
 const pos=k=>root.worldToLocal(model.world(k))
 const local=k=>root.quaternion.clone().invert().multiply(bones[k].getWorldQuaternion(Q()))
 const orientation=k=>local(k).multiply(rest[k].rot.clone().invert())
 const source=Object.fromEntries(['Hips','Spine','Chest','Neck','Head'].map(k=>[k,orientation(k)]))
 const origin=pos('Hips'),startY=q.y
 // A dead network actor stops moving. Continue an airborne fall visually,
 // except outside the train where the replay already drives the drop.
 const deck=floor(q.x,q.z,startY,.18)
 const altitude=deck> -6&&startY-deck>.34?startY-deck:0
 const descent=clamp(-(q.vy||0),-2,5)
 let seed=(q.id+1)*104729+Math.round(q.x*71+q.z*61+(q.travel||0)*53+(hit?.serial||0)*19)
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const pace=clamp(q.pace||0,0,1.15)
 const power=hit?.power??.4,high=hit?.height??.37
 const moving=pace*(hit?.44:.85)
 const initial=V((hit?.x??0)*power+moving*(q.lateral||0)+.38*(rand()-.5),0,
  (hit?.z??(rand()>.5?-1:1))*power-moving*(q.forward||0)+.26*(rand()-.5)).normalize()
 // Keep the helmet and knees on the free side of railings and walls.
 let d=initial,score=-1
 for(const a of [0,.64,-.64,1.35,-1.35,2.18,-2.18,Math.PI]){
  const v=initial.clone().applyAxisAngle(up,a),w=v.clone().applyQuaternion(root.quaternion)
  const room=trace(q.x,q.y+.32,q.z,w.x,0,w.z,1.48)+trace(q.x,q.y+.23,q.z,-w.x,0,-w.z,.62)
  const value=room-.077*Math.abs(a)
  if(value>score){d=v;score=value}
  if(room>2.09)break
 }
 const sign=d.z<0?-1:1,yaw=Math.atan2(d.x*sign,d.z*sign),across=V(d.z*sign,0,-d.x*sign)
 const at=(f,s=0)=>d.clone().multiplyScalar(f).addScaledVector(across,s)
 const ground=p=>{
  const w=root.localToWorld(p.clone())
  return clamp(floor(w.x,w.z,startY+.01,.096)-startY+altitude,-.24,.285)
 }
 const base=ground(at(.34))+(sign<0?.19:.192)
 const slope=clamp((ground(at(.91))-.5*(base+ground(at(.3))-.19))/.64,-.24,.24)
 const limit=Math.PI*.5-slope
 const track=trajectory(origin.y,altitude?0:clamp(q.vy||0,-3,1.9),.54+.42*power+.23*pace,
  .98+.76*power+.78*high+.43*rand(),base,limit)
 const end=track[steps*3+2]
 const surface=ground(at(end))
 const level=deck> -6&&[-.75,0,.78].every(z=>[-.312,.312].every(x=>Math.abs(ground(at(end+z,x))-surface)<.027))
 let mark
 if(level){
  mark=model.contact??=footprint(root)
  mark.position.copy(at(end))
  mark.position.y=surface+.011
  mark.rotation.y=Math.atan2(d.x,d.z)
 }
 const twist=clamp((hit?.twist||0)*.136+(rand()-.5)*.26,-.19,.19)
 const roll=(rand()-.5)*.32
 const gaze=turn(sign<0?.148:.24,(rand()-.5)*.482,(rand()-.5)*.22)
 const bent=rand()>.5?'L':'R'
 const limbs=['L','R'].map(side=>{
  const s=side==='L'?-1:1,knee=side===bent
  const toe=at(end-(knee?.48+.19*rand():.69+.083*rand()),s*(.14+.19*rand()))
  toe.y=ground(toe)
  const stretch=rand()>.63
  const hand=at(end+.48+(stretch?.13+.29*rand():-.36+.31*rand()),s*(.4+.25*rand()))
  hand.y=ground(hand)+.065
  return {side,s,knee,stretch,toe,hand,elbowFloor:ground(at(end+.32,s*.452))+.097,
   foot0:pos('Boot'+side),wrist0:pos('Palm'+side),arm0:pos('Radius'+side).sub(pos('Humerus'+side)),
   palm0:local('Palm'+side),boot0:orientation('Boot'+side),delay:rand()*.093,
   boot:turn(sign*(knee?1.27:1.46),yaw-s*(.09+.31*rand())).multiply(turn(0,-s*(sign<0?1.4+.25*rand():.31+.48*rand())))}
 })
 let previous=-1
 return (t,refresh=false)=>{
  if(altitude)root.position.y=startY-Math.min(altitude,t*(descent+4.905*t))
  if(mark){
   mark.visible=t>.18&&(!altitude||root.position.y-deck<.03)
   mark.material.opacity=phase(.18,.47,t)*.865
  }
  const sample=clamp(t*rate,0,steps)
  if(sample===previous&&!refresh)return
  previous=sample
  const j=Math.min(steps-1,Math.floor(sample)),u=sample-j
  const read=k=>track[j*3+k]*(1-u)+track[(j+1)*3+k]*u
  const angle=read(1),travel=read(2)
  const blend=phase(.012,.425,t),settle=phase(.18,.64,t)
  const hip=origin.clone().multiplyScalar(1-settle).addScaledVector(d,travel)
  hip.y=read(0)
  bones.Hips.position.copy(bones.Hips.parent.worldToLocal(root.localToWorld(hip)))
  const axis=V(d.z,0,-d.x)
  const sway=Math.sin(blend*Math.PI)
  const orient=(k,rot)=>model.orient(k,root.quaternion.clone().multiply(rot))
  const body=(key,pitch,tw,bank)=>Q().setFromAxisAngle(axis,pitch).multiply(turn(0,yaw*blend+tw,bank))
   .multiply(source[key].clone().slerp(Q(),blend))
  const pelvis=body('Hips',angle*.945,twist*blend,roll*blend)
  const chest=body('Chest',angle-.122*sway+(sign<0?-.053:.027)*blend,-twist*blend*.5,-roll*blend*.51)
  const neck=chest.clone().multiply(source.Chest.clone().invert().multiply(source.Head).slerp(gaze,blend))
  orient('Hips',pelvis);orient('Spine',pelvis.clone().slerp(chest,.58))
  orient('Chest',chest);orient('Neck',chest.clone().slerp(neck,.43));orient('Head',neck)
  for(const l of limbs){
   const {side,s,delay}=l
   const lift=phase(.047+delay,.63+delay,t)
   const boot=l.boot0.clone().slerp(l.boot,lift)
   // Project heel, collar and toe extents of the authored combat boot.
   const n=up.clone().applyQuaternion(boot.clone().invert())
   const clearance=Math.max(.089,Math.abs(n.x)*.044+Math.max(n.y*.102+n.z*.209,n.y*.106-n.z*.108,-n.y*.104+Math.abs(n.z)*.073))
   const foot=l.foot0.clone().lerp(l.toe,lift)
   foot.y+=lift*(clearance-(sign>0?.025:0))+(l.knee?.096:.061)*Math.sin(lift*Math.PI)
   const pole=at(-.21,s*.42)
   pole.y=base+(sign<0?-.017:.51)
   pole.lerp(V(.2*s,.49,-.57),1-lift)
   model.chain(['Thigh'+side,'Calf'+side,'Boot'+side],root.localToWorld(foot),root.localToWorld(pole),
    root.quaternion.clone().multiply(boot))
   const free=phase(.045+delay,.51+delay,t)
   const hand=l.wrist0.clone().lerp(l.hand,free)
   const air=Math.max(0,t-.033-delay*.54)
   hand.y=Math.max(l.hand.y,l.wrist0.y+.16*air-4.905*air*air-free*(sign<0?.413:.19))
   const elbow=at(l.stretch?-.12:-.39,s*.34)
   elbow.y=-.21
   model.arms.relax(side,hand,l.arm0.clone().lerp(elbow,free),l.elbowFloor,l.palm0,free)
  }
 }
}
