import * as T from 'three/webgpu'
import {fatigue,tension} from './archery.mjs'

const V=(...v)=>new T.Vector3(...v)
const up=V(0,1,0)
function span(mesh,a,b){
 const axis=b.clone().sub(a)
 mesh.position.lerpVectors(a,b,.5)
 mesh.scale.y=axis.length()
 mesh.quaternion.setFromUnitVectors(up,axis.normalize())
 return mesh
}
// Bake the rigid sections together. Even the near model uses one mesh per
// finish rather than one draw per turn of grip tape or spoke in a cam.
function stock(root,low){
 const batches=new Map()
 function part(mat,geometry){
  const object=new T.Mesh(geometry,mat)
  if(!batches.has(mat))batches.set(mat,[])
  batches.get(mat).push(object)
  return object
 }
 function rod(mat,a,b,r,end=r,sides=low?5:10){
  return span(part(mat,new T.CylinderGeometry(end,r,1,sides)),V(...a),V(...b))
 }
 function band(mat,c,r,w,axle=false){
  const ring=part(mat,new T.TorusGeometry(r,w,low?4:7,low?20:44))
  ring.position.set(...c)
  if(axle)ring.rotation.y=Math.PI/2
 }
 function plate(mat,x,width,outline,bevel=.0012){
  const path=new T.Shape(outline.map(([y,z])=>new T.Vector2(-z,y)))
  const cut=new T.ExtrudeGeometry(path,{depth:width,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2})
  const slab=part(mat,cut)
  slab.rotation.y=Math.PI/2;slab.position.x=x-width/2
 }
 function join(){
  for(const [mat,parts] of batches){
   const data={position:[],normal:[],uv:[]}
   for(const mesh of parts){
    mesh.updateMatrix()
    const baked=(mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry).applyMatrix4(mesh.matrix)
    for(const key in data)data[key].push(...baked.attributes[key].array)
    if(baked!==mesh.geometry)baked.dispose()
    mesh.geometry.dispose()
   }
   const geometry=new T.BufferGeometry()
   for(const key in data)geometry.setAttribute(key,new T.Float32BufferAttribute(data[key],key==='uv'?2:3))
   root.add(new T.Mesh(geometry,mat))
  }
 }
 return {rod,band,plate,join}
}
function graphite(){
 const data=new Uint8Array(32*32*4)
 for(let i=0;i<1024;i++){
  const x=i%32,y=i>>5,a=(x+y)%8<4?x:y
  const k=152+Math.round(44*Math.sin(a*Math.PI/2)+18*Math.cos((x+y)*Math.PI/4))
  data.set([k,k,k,255],4*i)
 }
 const map=new T.DataTexture(data,32,32)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=map.needsUpdate=true
 map.minFilter=T.LinearMipmapLinearFilter
 map.repeat.set(3,6)
 return map
}
export function compoundBow(low=false){
 const root=new T.Group(),sights=new T.Group(),shaft=new T.Group()
 root.name='F07_Compound';sights.name='F07_Sights';shaft.name='F07_Shaft'
 root.add(sights,shaft)
 const finish=(color,metalness,roughness,map=null)=>new T.MeshStandardMaterial({color,metalness,roughness,map})
 const alloy=finish(0x526471,.66,.36),bronze=finish(0xce732d,.54,.34)
 const rubber=finish(0x22262b,.09,.83),carbon=finish(0x313c45,.31,.51,low?null:graphite())
 const cord=finish(0xdf973d,.17,.61),pin=new T.MeshBasicMaterial({color:0xffb744})
 const {rod,band,plate,join}=stock(root,low)
 // Open sight shelf offset to the right of the arrow rest and rail.
 rod(rubber,[0,-.129,-.054],[0,-.014,-.073],.019,.015)
 if(!low)for(let n=0;n<13;n++)
  rod(carbon,[0,-.125+n*.008,-.054-n*.0013],[0,-.119+n*.008,-.055-n*.0013],.0205-n*.00029)
 rod(alloy,[0,-.016,-.073],[.039,.021,-.107],.016,.012)
 rod(alloy,[.039,.021,-.107],[.044,.144,-.106],.013,.011)
 rod(carbon,[.044,.144,-.106],[.036,.025,-.169],.009,.011)
 rod(alloy,[.036,.025,-.169],[0,-.014,-.073],.011,.012)
 rod(alloy,[.039,.03,-.107],[0,.029,-.047],.012)
 plate(carbon,0,.023,[[.027,.046],[.033,.052],[.039,.052],[.039,-.118],[.031,-.123],[.027,-.117]])
 // Machined cable guide seated on the riser. Its two eyelets stagger the
 // control cables so they don't rub one another under load.
 rod(carbon,[.042,.027,-.106],[.053,0,.039],.0047)
 rod(alloy,[.053,0,.023],[.053,0,.055],.0066)
 plate(alloy,.04,.018,[[0,-.088],[.046,-.089],[.07,-.098],[.143,-.097],[.155,-.112],[.124,-.127],[.111,-.115],[.043,-.118],[.029,-.163],[.011,-.14]])
 if(!low){
  plate(bronze,.029,.003,[[.057,-.099],[.066,-.105],[.104,-.105],[.118,-.099]],.0006)
  plate(rubber,.027,.002,[[.071,-.102],[.076,-.104],[.094,-.104],[.102,-.102]],.0004)
  for(const y of [.026,.038,.133]){
   rod(rubber,[.028,y,-.108],[.024,y,-.108],.0065)
   rod(alloy,[.024,y,-.108],[.022,y,-.108],.004,.004,6)
  }
  for(const z of [.035,-.031,-.105])
   rod(alloy,[-.014,.033,z],[.014,.033,z],.0036,.0036,6)
  for(let i=0;i<3;i++){
   const z=-.332-i*.017
   rod(rubber,[0,-.124,z],[0,-.124,z-.006],.0167-i*.001)
  }
 }
 if(!low)for(let i=0;i<11;i++)
  rod(alloy,[-.012,.042,.043-i*.015],[.012,.042,.043-i*.015],.0037,.0037,6)
 rod(alloy,[0,-.123,-.054],[.023,-.159,-.106],.018,.01)
 rod(bronze,[0,-.124,-.07],[0,-.124,-.115],.016,.013)
 rod(carbon,[0,-.124,-.114],[0,-.124,-.327],.008)
 rod(alloy,[0,-.124,-.327],[0,-.124,-.384],.016,.012)
 rod(bronze,[0,-.124,-.36],[0,-.124,-.366],.016)
 for(const s of [-1,1]){
  const start=s>0?[.044,.144,-.106]:[.023,-.159,-.106]
  const elbow=[0,.233*s,-.163],socket=[0,.257*s,-.098]
  rod(alloy,start,elbow,.012,.015);rod(alloy,start,socket,.009,.013)
  rod(alloy,elbow,socket,.015,.018)
  rod(bronze,[-.025,s*.24,-.139],[.025,s*.24,-.139],.014)
  plate(alloy,0,.038,[[s*.215,-.155],[s*.225,-.177],[s*.245,-.174],[s*.272,-.112],[s*.252,-.083],[s*.235,-.103]])
  if(!low){
   for(const sign of [-1,1]){
    const wall=.021*sign
    plate(rubber,wall,.003,[[s*.222,-.15],[s*.232,-.167],[s*.248,-.146],[s*.26,-.112],[s*.243,-.113]])
    rod(alloy,[wall,s*.24,-.139],[sign*.028,s*.24,-.139],.008,.008,6)
    rod(rubber,[wall,s*.24,-.139],[sign*.029,s*.24,-.139],.004,.004,6)
   }
   rod(carbon,[0,s*.233,-.164],[0,s*.233,-.182],.016,.014,8)
   rod(alloy,[0,s*.233,-.182],[0,s*.233,-.185],.008,.008,6)
  }
  for(const x of [-.016,.016]){
   rod(carbon,[x,.245*s,-.134],[x,.312*s,-.033],.013,.011)
   rod(carbon,[x,.312*s,-.033],[x,.326*s,.061],.011,.009)
   if(!low){
    for(const z of [-.051,-.044]){
     const v=(z+.033)*.667+.312
     rod(bronze,[x,v*s,z],[x,(v+.002)*s,z+.003],.0125)
    }
    plate(carbon,x,.014,[[s*.306,-.051],[s*.323,-.036],[s*.336,.05],[s*.332,.062],[s*.317,.051],[s*.301,-.023]])
   }
  }
  const y=.326*s
  // Keep the hub and outer cable race in the static batch. The near rig's
  // eccentric, spokes and offset track rotate together on the axle.
  let rotor
  rod(alloy,[-.029,y,.061],[.029,y,.061],.011)
  rod(bronze,[-.031,y,.061],[.031,y,.061],.0065,.0065,6)
  band(carbon,[0,y,.066],.061,.006,true)
  band(bronze,[.004,y,.066],.054,.0026,true)
  if(!low){
   const wheel=new T.Group()
   wheel.name=s===1?'F07_CamUpper':'F07_CamLower'
   wheel.position.set(0,y,.061)
   root.add(wheel)
   rotor=stock(wheel,false)
   // Offset inner track, keyed eccentric and bearing caps.
   rotor.band(alloy,[-.005,s*.008,.011],.038,.0033,true)
   band(carbon,[-.003,y,.061],.02,.004,true)
   rotor.plate(alloy,0,.008,[[s*.002,-.001],[s*.022,-.003],[s*.044,.015],[s*.026,.031],[s*.011,.017]])
   for(const sign of [-1,1]){
    rod(carbon,[sign*.024,y,.061],[sign*.03,y,.061],.012)
    rod(bronze,[sign*.03,y,.061],[sign*.033,y,.061],.008)
    rod(alloy,[sign*.033,y,.061],[sign*.034,y,.061],.005,.005,6)
   }
  }
  for(let j=0;j<5;j++){
   const angle=j*2*Math.PI/5
   if(rotor)rotor.rod(alloy,[0,0,0],[0,.061*Math.cos(angle),.005+.061*Math.sin(angle)],.006,.004)
   else rod(alloy,[0,y,.061],[0,y+.061*Math.cos(angle),.066+.061*Math.sin(angle)],.006,.004)
  }
  rotor?.join()
  rod(rubber,[.013,y,.047],[.053,0,.039+s*.008],.0011)
  rod(rubber,[.053,0,.039+s*.008],[.02,-y,.085],.0011)
  const line=new T.Mesh(new T.CylinderGeometry(.0011,.0011,1,5),cord)
  line.name=s===1?'F07_Top':'F07_Bottom'
  root.add(span(line,V(0,y,.127),V(.053,.01,.127)))
 }
 join()
 const sight=stock(sights,low)
 sight.band(carbon,[0,.079,-.096],.027,.0038)
 sight.rod(alloy,[.026,.079,-.096],[.043,.079,-.106],.005)
 sight.rod(rubber,[0,.052,-.096],[0,.0765,-.096],.00065)
 sight.rod(pin,[0,.0765,-.097],[0,.0765,-.095],.0011)
 sight.join()
 const arrow=stock(shaft,low)
 arrow.rod(carbon,[0,0,0],[0,0,-.613],.0035)
 arrow.rod(alloy,[0,0,-.613],[0,0,-.65],.007,.0002,4)
 arrow.rod(bronze,[0,0,0],[0,0,-.025],.0044)
 for(const x of [-1,1])
  arrow.rod(cord,[x*.005,0,-.03],[x*.004,0,-.084],.006,.0014,3)
 arrow.join()
 shaft.position.set(.053,.01,.127)
 shaft.rotation.y=Math.atan2(.053,.223)
 return root
}
// Draw missed shafts on the same arc used by the server. Solid impacts
// stay for a few seconds, with one shared draw even across a full room.
export function arrowEffects(scene,g){
 const shape=new T.LatheGeometry([[0,0],[.008,.032],[.005,.034],[.005,.541],[.012,.623],[.005,.642],[0,.642]].map(v=>new T.Vector2(...v)),6)
 const pos=shape.attributes.position,colors=[]
 for(let j=0;j<pos.count;j++){
  const y=pos.getY(j)
  colors.push(...new T.Color(y>.54?0xff9e3b:y>.032?0x273440:0xb2c0c3).toArray())
 }
 shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const batch=new T.InstancedMesh(shape,new T.MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.43}),12)
 batch.name='CB-40 flights';batch.frustumCulled=false
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const slots=Array.from({length:12},()=>({start:V(),line:V(),ttl:0})),object=new T.Object3D(),back=V()
 let cursor=0,active=false
 batch.visible=false;batch.count=0;scene.add(batch)
 function clear(){
  for(const arrow of slots)arrow.ttl=0
  active=batch.visible=false;batch.count=0
 }
 function launch(m,local=false){
  if(!(m.flight>0))return
  const a=slots[cursor++%slots.length]
  a.id=m.id;a.serial=m.serial;a.local=local
  a.start.fromArray(m.from)
  a.line.fromArray(m.to).sub(a.start)
  a.duration=m.flight;a.time=0
  a.ttl=m.flight+(m.normal&&a.line.lengthSq()>1?8:.12)
  active=true
 }
 function land(m){
  const a=slots.find(q=>q.ttl>0&&q.id===m.id&&q.serial===m.serial)
  if(!a)return
  a.ttl=m.normal&&a.line.lengthSq()>1?8:0
  a.time=a.duration
 }
 function draw(dt){
  if(!active)return
  active=false;batch.count=0
  for(const a of slots){
   if(a.ttl<=0||(a.ttl-=dt)<=0)continue
   active=true
   const u=Math.min(1,(a.time+=dt)/a.duration),drop=.5*g.gravity*a.duration*a.duration
   if(a.local&&a.line.lengthSq()*u*u<.81)continue
   object.position.copy(a.start).addScaledVector(a.line,u)
   object.position.y+=drop*u*(1-u)
   back.copy(a.line).negate()
   back.y-=drop*(1-2*u)
   back.normalize()
   object.quaternion.setFromUnitVectors(up,back)
   if(u===1)object.position.addScaledVector(back,-.027)
   object.updateMatrix()
   batch.setMatrixAt(batch.count++,object.matrix)
  }
  batch.visible=batch.count>0
  if(batch.visible)batch.instanceMatrix.needsUpdate=true
 }
 return {clear,launch,land,draw,prime(enabled){batch.visible=enabled;batch.count=enabled?1:0}}
}
function smooth(a,b,x){
 const t=Math.max(0,Math.min(1,(x-a)/(b-a)))
 return t*t*(3-2*t)
}
export function bowAction(root){
 const top=root.getObjectByName('F07_Top'),bottom=root.getObjectByName('F07_Bottom')
 const upper=root.getObjectByName('F07_CamUpper'),lower=root.getObjectByName('F07_CamLower')
 const shaft=root.getObjectByName('F07_Shaft')
 const end=V(),a=V(0,.326,.127),b=V(0,-.326,.127)
 const motion={cycle:0,phase:{carry:0,rack:0},nock:.127,grasp:.127,fetch:0,pull:0}
 let lastAge=10,release=0
 return (id,p,press,t,count,empty,inspect,ticks=0,dt=1/30)=>{
  t=Number.isFinite(t)?t:10
  // String and draw hand part at release. The string snaps forward while
  // the hand continues back, then dips to pick up the next arrow.
  if(t<lastAge&&t<.24)release=motion.pull
  lastAge=t
  const q=tension(ticks)
  const target=count===0?0:.56*q+.44*smooth(0,1,q)
  const pull=motion.pull=t<.24?0:target<motion.pull?Math.max(target,motion.pull-dt*5.8):target
  const pulse=release*(1-smooth(0,.047,t)+.105*Math.sin(170*t)*Math.exp(-22*t))
  const held=pull+pulse
  motion.extend=pull+release*(1-smooth(.021,.231,t))
  motion.nock=.127+.121*held
  motion.grasp=.127+.121*pull+(.121*release+.027*smooth(0,.071,t))*(1-smooth(.07,.24,t))
  motion.fetch=count===0?smooth(.064,.245,t):smooth(.064,.204,t)*(1-smooth(.249,.451,t))
  motion.clasp=1-.84*smooth(.009,.069,t)*(count===0?1:1-smooth(.16,.34,t))
  motion.tremble=fatigue(ticks)*(.59*Math.sin(39*t)+.41*Math.sin(57*t))
  end.set(.053+.0018*motion.tremble,.01,motion.nock)
  span(top,a,end);span(bottom,b,end)
  if(upper){upper.rotation.x=1.89*held;lower.rotation.x=-1.89*held}
  shaft.visible=count!==0&&t>.333
  shaft.position.copy(end)
  shaft.position.y-=.168*motion.fetch;shaft.position.x+=.044*motion.fetch
  shaft.rotation.y=Math.atan2(.053,.096+motion.nock)
  shaft.rotation.x=-.34*motion.fetch
  return motion
 }
}
