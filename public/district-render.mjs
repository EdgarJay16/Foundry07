import {beacon} from './beacon.mjs'
import {taskPad} from './district-pad.mjs'
import {timberline} from './ridgeline.mjs'
import {terminal} from './terminal.mjs'
import {plaza} from './plaza.mjs'
import {amusementPark} from './park.mjs'
import * as T from 'three/webgpu'
import {positionWorld,normalWorldGeometry,texture,mix,vec2,normalMap,smoothstep,fwidth} from 'three/tsl'
import {blocks,rng,stairs} from './world.mjs'
import {district} from './district.mjs'

// The surface pass and silhouette pass read the very same metre-scale solids as
// movement and ballistics. Pack the repeated details into a few instanced draws.
export function buildDistrictStage(scene,{textures,coop,lite}){
 const random=rng(coop?9671:8322)
 const V=(...p)=>new T.Vector3(...p)
 const {width:W,depth:D,points}=district(coop)
 const bounce=plaza(scene,{width:W,depth:D,points,blocks,coop,lite,textures,random:rng(8903)})
 const set=(i,m)=>new T.MeshStandardMaterial({map:textures[i],normalMap:lite?null:textures[i+1],
  normalScale:new T.Vector2(.53,.53),metalnessMap:textures[i+2],roughnessMap:textures[i+2],metalness:m,roughness:.93})
 const concrete=set(4,.09),steel=set(7,.54),glow=new T.MeshBasicMaterial({color:new T.Color().setScalar(coop?2.58:1.95)})
 // Fixed architecture uses metre-space coordinates. Small parts and the
 // moving rides retain object UVs so their wear follows the moving steel.
 function cladding(slot){
  const metal=slot===7,m=new T.MeshStandardNodeMaterial()
  const p=positionWorld
  const uv=mix(vec2(p.x.add(p.z),p.y),vec2(p.x,p.z.negate()),normalWorldGeometry.y.abs())
  const st=uv.mul(metal?.184:.244)
  const paint=texture(textures[slot],st),orm=texture(textures[slot+2],st)
  const grit=texture(textures[4],st.mul(2.13).add(.17)).r
  const damp=smoothstep(.06,.94,p.y).oneMinus()
  m.colorNode=paint.rgb.mul(grit.mul(.66).add(.86)).mul(damp.mul(.34).oneMinus())
  const spill=smoothstep(.16,coop?4.33:6.75,p.y).oneMinus()
  m.emissiveNode=bounce.mul(spill).mul(coop?.112:.063).mul(paint.rgb.add(.135))
  m.roughnessNode=orm.g.max(metal?.432:.52).add(fwidth(orm.g).mul(.24)).min(.94)
  m.metalnessNode=orm.b.mul(metal?.39:.044)
  if(!lite)m.normalNode=normalMap(texture(textures[slot+1],st),vec2(.44))
  return m
 }
 const enamel=cladding(7),stone=cladding(4)
 const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,lite?10:18),pin=new T.CylinderGeometry(.5,.5,1,6,1,true),bolt=new T.CylinderGeometry(.5,.5,1,7)
 const batches=new Map(),o=new T.Object3D(),up=V(0,1,0)
 function instance(shape,mat,x,y,z,w,h,d,c,q){
  if(lite&&shape===bolt&&h<.15)return
  const key=shape.id+'-'+mat.id
  if(!batches.has(key))batches.set(key,{shape,mat,transforms:[],colors:[]})
  const a=batches.get(key)
  o.position.set(x,y,z);o.scale.set(w,h,d)
  if(q)o.quaternion.copy(q)
  else o.quaternion.identity()
  o.updateMatrix()
  a.transforms.push(o.matrix.clone());a.colors.push(c)
 }
 function box(x,y,z,w,h,d,c,m=steel){
  const cladded=h>.68&&Math.max(w,d)>2.38||Math.min(w,d)>5
  instance(cube,cladded?(m===steel?enamel:m===concrete?stone:m):m,x,y,z,w,h,d,c)
 }
 function link(a,b,d,c,m=steel,shape=pin){
  const p=V(...a),v=V(...b).sub(p),len=v.length()
  p.addScaledVector(v,.5)
  instance(shape===drum&&d<.33?bolt:shape,m,p.x,p.y,p.z,d,len,d,c,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
 }
 function tank(x,y,z,w,h,c){instance(w<.38?bolt:drum,steel,x,y,z,w,h,w,c)}
 const kit={box,link,tank,instance,V,steel,concrete,glow,drum,cube,lite,halo:textures[2]}
 const park=coop?amusementPark(scene,kit):null
 const station=coop?null:terminal(scene,kit)
 const venue=park||station
 const ink=0x21333e,gold=0xd89444,night=0x172933
 for(const b of blocks){
  if(venue.building(b))continue
  const {x,y,z,w,h,d,hi,tag}=b
  const color=z<0?coop?0xc24736:0x1e767d:coop?0x22909a:0xc4512a
  const lamp=z<0?coop?0xffca73:0x60cdde:coop?0x7ceffc:0xffae55
  if(tag==='step'){
   box(x,y,z,w,h,d,ink)
   box(x,hi+.005,z,w-.43,.012,d-.024,0x889490)
   for(const s of [-1,1])box(x+s*(w/2-.143),hi+.005,z,.207,.014,d-.023,0xe7a245)
   continue
  }
  if(tag==='deck'){
   box(x,y,z,w,h,d,coop?0x81665c:0xb9afa1,concrete)
   const along=w>=d,L=along?w:d,B=along?d:w
   const trim=(u,v,t,len,height,depth,c,m)=>along?box(x+u,v,z+t,len,height,depth,c,m):box(x+t,v,z+u,depth,height,len,c,m)
   for(const s of [-1,1]){
    trim(0,y,s*(B*.5+.023),L,.24,.061,color)
    trim(0,y-.084,s*(B*.5+.062),L,.044,.039,lamp,glow)
    trim(0,hi+.009,s*(B*.5-.57),L-.5,.016,.23,color)
    trim(0,hi+.009,s*1.42,L-.42,.016,.083,gold)
    for(let a=2.2;a<L;a+=4.6)trim(a-L*.5,b.lo-.061,s*(B*.5-.64),2.71,.121,.17,lamp,glow)
   }
   // Narrow, recessed joints and the inlaid direction strips are on the
   // right walking level, never stamped on the ground beneath a bridge.
   for(let i=1.7;i<L;i+=2.2){
    trim(i-L*.5,hi+.005,0,.034,.013,2.75,ink)
    const gap=B*.5-.71-1.465
    for(const s of [-1,1])trim(i-L*.5,hi+.005,s*(1.465+gap*.5),.034,.013,gap,ink)
   }
   continue
  }
  if(tag==='parapet'){
   box(x,y,z,w,h,d,coop?color:ink)
   box(x,hi-.078,z,w+.02,.16,d+.02,gold)
   box(x,b.lo+.163,z,w+.028,.168,d+.028,night)
   if(w>d)for(let i=.52;i<w;i+=1.5)box(b.l+i,y,z,.08,h-.15,d+.044,0xb0b6ae)
   else for(let i=.52;i<d;i+=1.5)box(x,y,b.n+i,w+.044,h-.15,.08,0xb0b6ae)
   continue
  }
  throw Error('Unmapped district geometry: '+tag)
 }
 for(const {x,y,z,rise,w,dir,n} of stairs){
  for(const side of [-1,1]){
   const X=x+side*(w*.5-.076)
   const at=(u,v)=>[X,y+rise*u+v,z+dir*n*.36*u]
   link(at(0,.033),at(1,.033),.173,ink,steel,cube)
   link(at(0,.139),at(1,.139),.069,z<0?0xffc16a:0x78edf4,glow,cube)
  }
 }
 if(park){
  const slices=256,verts=[],triangles=[],uvs=[],shades=[]
  const rock=concrete.clone();rock.side=T.DoubleSide;rock.vertexColors=true
  const rows=[[85,-5],[91,9],[98,14],[106,21],[114,28],[122,34],[133,6],[153,24],[174,49],[188,30]]
  for(let i=0;i<slices;i++){
   const a=i*Math.PI*2/slices
   const crest=Math.sin(a*5)*7+Math.cos(a*9)*6+Math.sin(a*12+4)*5+Math.sin(a*24-2)*2.3
   for(let j=0;j<rows.length;j++){
    const [r,h]=rows[j],d=r+random()*4
    const y=h*.55+(j>0?crest*(j<6?j/5:.85)+random()*5:0)
    verts.push(Math.cos(a)*d,y,Math.sin(a)*d);uvs.push(i/5,j)
    const tint=new T.Color(y>29+random()*5?0xf5fbff:y>16?0x89929d:0x4e666a)
    shades.push(tint.r,tint.g,tint.b)
    if(!j)continue
    const l=i*rows.length+j,b=((i+1)%slices)*rows.length+j
    triangles.push(l-1,l,b,b,b-1,l-1)
   }
  }
  const g=new T.BufferGeometry()
  for(const [name,data,n] of [['position',verts,3],['color',shades,3],['uv',uvs,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,n))
  g.setIndex(triangles);g.computeVertexNormals()
  const ridge=new T.Mesh(g,rock);scene.add(ridge)
  timberline(scene,W,D,lite)
  park.rides();park.lightUp()
 }
 station?.finish()
 for(const {shape,mat,transforms,colors} of batches.values()){
  const mesh=new T.InstancedMesh(shape,mat,transforms.length),color=new T.Color()
  transforms.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(colors[i]))})
  mesh.castShadow=!lite&&mat!==glow&&shape!==bolt&&shape!==pin;mesh.receiveShadow=!lite&&mat!==glow
  scene.add(mesh)
 }
 const guide=beacon(scene,coop),pad=taskPad(scene,coop,lite)
 const update=(state,t,cam)=>{
  park?.animate(t,cam?.position,state.play&&state.zone?.ex)
  pad(state,t)
  guide(state,t)
 }
 update.steam=station?.steam||[]
 return update
}
