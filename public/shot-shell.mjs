import * as T from 'three/webgpu'
import {guns} from './world.mjs'

export const pumpRelease=guns[5].delay*.70
export const twinRelease=.32
export const extractorTravel=.018

// Open, dark mouth at -Z, ribbed lacquered hull, brass head, rim and
// recessed primer at +Z. Distinct from both sizes of bottleneck brass.
export function shellBatch(arms){
 const red=0xb5301c,lip=0xec6030,dark=0x321816,brass=0xca8840,edge=0xffcf76
 const section=[
  [0,-16,dark],[9.3,-19,dark],[9.65,-32.3,0x56221b],[9.8,-33,red],
  [10.6,-33,lip],[10.95,-32,red],[10.8,-31,red]
 ]
 for(let i=0;i<4;i++){
  const z=-28+3*i
  section.push([10.8,z,red],[11,z+.5,0xd44729],[10.8,z+1,red])
 }
 section.push([10.8,15,red],[11.2,15.2,edge],[11.35,16,brass],[11.35,29,brass],
  [12.3,29.2,edge],[12.4,31.2,brass],[12,32,edge],[4.8,32,brass],[4.2,31.5,dark],
  [3.8,31.9,0xcbbbb1],[1.25,31.9,0xd6b582],[.65,31.2,0x543322],[0,31.1,dark])
 const points=section.map(([r,z])=>new T.Vector2(r*.001,z*.001))
 const geo=new T.LatheGeometry(points,24).rotateX(Math.PI/2)
 const colors=new Float32Array(geo.attributes.position.count*3),c=new T.Color()
 for(let i=0;i<geo.attributes.position.count;i++)c.setHex(section[i%section.length][2]).toArray(colors,i*3)
 geo.setAttribute('color',new T.BufferAttribute(colors,3))
 const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.39})
 const batch=new T.InstancedMesh(geo,mat,10)
 batch.name='Spent shotshells';batch.frustumCulled=false;batch.count=0;arms.add(batch)
 return batch
}

// The TW-2 mesh holds two shells in one group. Only split the shared
// index lists on the first partial reload, leaving the other round seated.
export function separateLiveRound(pair){
 const live=new T.Group()
 live.name='Retained shotshell'
 for(const obj of pair.children){
  const source=obj.geometry,pos=source.attributes.position
  const half=sign=>{
   const geo=new T.BufferGeometry()
   for(const [name,attr] of Object.entries(source.attributes))geo.setAttribute(name,attr)
   geo.setIndex(new T.BufferAttribute(source.index.array.filter(i=>sign*pos.getX(i)>0),1))
   return geo
  }
  const left=obj.clone()
  left.geometry=half(-1);live.add(left)
  obj.geometry=half(1)
 }
 pair.parent.add(live)
 return live
}

export function launchShell(e,gun){
 const twin=e.i===10,side=e.chamber===1?-1:1
 const port=new T.Vector3(.052,.014,.033)
 const axis=gun.quaternion.clone()
 if(twin){
  const hinge=gun.getObjectByName('F07_Barrels')
  port.set(side*.023,.008,-.1825+extractorTravel)
  if(hinge){
   port.sub(hinge.position).applyQuaternion(hinge.quaternion).add(hinge.position)
   axis.multiply(hinge.quaternion)
  }
  // A paired extractor pushes along the opened barrels. Separate the two
  // trajectories only after the mouths have cleared the breech.
  e.v.set(side*.17,.04,1.26).applyQuaternion(axis)
  e.v.y+=.56;e.v.x+=side*.14
 }else{
  e.v.set(1.32+Math.random()*.25,1.04+Math.random()*.09,.14)
 }
 e.origin=port.applyQuaternion(gun.quaternion).add(gun.position)
 e.axis=axis
}
export function flyShell(obj,e,t){
 const twin=e.i===10,side=e.chamber===1?-1:1
 obj.position.copy(e.origin).addScaledVector(e.v,t)
 obj.position.y-=4.905*t*t
 const spin=twin?Math.max(0,t-.038):t
 obj.scale.set(twin?1.45:1.06,twin?1.45:1.06,twin?1.18:1.06)
 obj.quaternion.copy(e.axis)
 obj.rotateX(spin*(twin?11:19));obj.rotateY(-side*14*spin);obj.rotateZ(side*spin*e.spin)
}
