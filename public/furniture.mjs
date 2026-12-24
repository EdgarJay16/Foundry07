import * as T from 'three/webgpu'
import {texture,uv,length,smoothstep} from 'three/tsl'
import {attachments} from './loadout.mjs'
export const muzzleZ=[-.71,-.49,-.21,0,-.588,-.75,-.864,-.718,-.482,-.654,-.593,-.281]
export const accessory=(group,a)=>group.getObjectByName('F07_'+a.key)
// One shared, periodic walnut board for the fore-end and stock. Tangential
// grain, open pores, oil and the corresponding normal all use the same cut.
let stockMaps
export function walnut(){
 if(stockMaps)return stockMaps
 const n=256,size=n*n,tau=Math.PI*2
 const albedo=new Uint8ClampedArray(size*4),normal=new Uint8ClampedArray(size*4),orm=new Uint8ClampedArray(size*4)
 const height=new Float32Array(size)
 let seed=68430
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=tau*x/n,v=tau*y/n,i=y*n+x,j=i*4
  const cut=v+.088*Math.sin(u+1.41*Math.sin(v))+.039*Math.sin(2*u-v)+.009*Math.sin(4*u+v*3)
  const ring=Math.sin(13*cut+.7*Math.sin(3*cut+u)),grain=Math.sin(41*cut+1.7*Math.sin(13*cut)),fiber=Math.sin(89*cut)
  const pore=Math.max(0,.83*grain+.25*fiber+noise()-.78),dust=noise()
  const c=214+13*ring+10*grain+9*fiber-79*pore+15*dust+14*Math.sin(3*cut+1.36*Math.sin(u))
  albedo[j]=c+8;albedo[j+1]=c;albedo[j+2]=c-11;albedo[j+3]=255
  orm[j]=255-26*pore;orm[j+1]=143+14*ring+25*pore+17*dust;orm[j+2]=0;orm[j+3]=255
  height[i]=.5+.012*ring+.035*grain-.065*pore+.024*dust
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,j=i*4
  const a=height[y*n+((x-1+n)%n)]-height[y*n+((x+1)%n)]
  const b=height[(i+size-n)%size]-height[(i+n)%size]
  const length=127/Math.hypot(a,b,.48)
  normal[j]=128+a*length;normal[j+1]=128+b*length;normal[j+2]=128+.48*length;normal[j+3]=255
 }
 stockMaps=[albedo,normal,orm].map((data,index)=>{
  const map=new T.DataTexture(new Uint8Array(data.buffer),n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=2
  if(index===0)map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
 })
 return stockMaps
}
function lens(bit,textures){
 const scope=bit===2
 const mat=new T.MeshPhysicalNodeMaterial({color:0x4c7281,metalness:.19,roughness:.074,transparent:true,depthWrite:false,envMapIntensity:2.35})
 const radius=length(uv().sub(.5))
 mat.opacityNode=smoothstep(.31,.5,radius).mul(.27).add(.022)
 mat.roughnessNode=texture(textures[21],uv()).g.mul(.088).add(.069)
 let glass=new T.Mesh(new T.CircleGeometry(scope?.038:.036,48),mat)
 glass.position.set(0,.108,scope?.07:bit===64?.051:.024)
 const ring=new T.Mesh(new T.RingGeometry(.034,.035,48),new T.MeshStandardMaterial({color:0xaa8457,roughness:.48,metalness:.8,map:textures[19],roughnessMap:textures[21]}))
 ring.position.z=.0004;glass.add(ring)
 return glass
}
export function install(guns,library,textures){
 const glass=new Map()
 for(let [i,gun] of guns.entries()){
  const hinge=gun.getObjectByName('F07_Barrels')
  function foreEnd(o){
   if(!hinge)return gun.add(o)
   o.position.sub(hinge.position)
   hinge.add(o)
  }
  if(hinge)foreEnd(gun.getObjectByName('F07_Sights'))
  for(let a of attachments){
   if(!a.allow.includes(i))continue
   const o=accessory(library,a).clone()
   if(a.slot===0&&textures){
    if(!glass.has(a.bit))glass.set(a.bit,lens(a.bit,textures))
    o.add(glass.get(a.bit).clone())
   }
   // The P-12 carries a low-profile slide-mounted reflex. Match the
   // downsized muzzle collar to the bore rather than scaling about y=0.
   if(i===2&&a.slot===0){
    o.scale.setScalar(.48);o.position.set(0,.004,.017)
   }else if(i===2&&a.slot===1){
    o.scale.setScalar(.73);o.position.y=.008*(1-.73)
   }
   if(hinge&&a.slot===0)o.position.z=-.244
   if(a.slot===1)o.position.z=muzzleZ[i]
   if(a.slot===2){
    if(i===7){o.scale.set(1.98,1,1.28);o.position.z=.03}
    if(i===8){o.scale.set(.86,1,.72);o.position.z=-.028}
   }
   o.visible=false
   if(i===2&&a.slot===0)gun.getObjectByName('F07_Bolt').add(o)
   else if(a.slot===2)gun.getObjectByName('F07_Magazine').add(o)
   else foreEnd(o)
  }
 }
}
export function mounts(gun){
 const irons=gun.getObjectByName('F07_Sights')
 const parts=attachments.map(a=>[a.bit,accessory(gun,a)]).filter(([,part])=>part)
 let last=-1
 return (bits=0)=>{
  if(bits===last)return
  if(irons)irons.visible=!(bits&67)
  for(const [n,o] of parts)o.visible=!!(bits&n)
  last=bits
 }
}
