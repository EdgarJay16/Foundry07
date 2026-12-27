import {beacon} from './beacon.mjs'
import {timberline} from './ridgeline.mjs'
import {pumpworks} from './pumpworks.mjs'
import {plaza} from './plaza.mjs'
import {amusementPark} from './park.mjs'
import * as T from 'three/webgpu'
import {positionWorld,normalWorldGeometry,texture,mix,vec2,normalMap,smoothstep,fwidth} from 'three/tsl'
import {blocks,rng} from './world.mjs'
import {district} from './district.mjs'

// The surface pass and silhouette pass read the very same metre-scale solids as
// movement and ballistics. Pack the repeated details into a few instanced draws.
export function buildDistrictStage(scene,{textures,coop,lite}){
 const random=rng(coop?9671:8322)
 const V=(...p)=>new T.Vector3(...p)
 const wall=0x9ca7a8,iron=0x46535b,shadow=0x212f3b,ochre=0xfbb03c,oxide=0xd4472b,paint=coop?0x278f8d:0x3b699d,white=0xf1f1de
 const set=(i,m)=>new T.MeshStandardMaterial({map:textures[i],normalMap:lite?null:textures[i+1],
  normalScale:new T.Vector2(.53,.53),metalnessMap:textures[i+2],roughnessMap:textures[i+2],metalness:m,roughness:.93})
 const concrete=set(4,.09),steel=set(7,.54),glow=new T.MeshBasicMaterial({color:new T.Color().setScalar(coop?1.88:2.54)})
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
  const cladded=h>.68&&Math.max(w,d)>2.38
  instance(cube,cladded?(m===steel?enamel:m===concrete?stone:m):m,x,y,z,w,h,d,c)
 }
 function link(a,b,d,c,m=steel,shape=pin){
  const p=V(...a),v=V(...b).sub(p),len=v.length()
  p.addScaledVector(v,.5)
  instance(shape===drum&&d<.33?bolt:shape,m,p.x,p.y,p.z,d,len,d,c,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
 }
 function tank(x,y,z,w,h,c){instance(w<.38?bolt:drum,steel,x,y,z,w,h,w,c)}
 const {width:W,depth:D,points}=district(coop)
 plaza(scene,{width:W,depth:D,points,blocks,coop,lite,textures,random:rng(8903)})
 if(coop)for(const s of [-1,1]){
  for(let i=-5;i<=5;i++){
   box(i*11,2.04,s*(D-.37),.4,4.1,.55,iron)
   box(i*11,3.75,s*(D-.68),.28,.23,.11,i%2?0xff9f3d:0xcaffff,glow)
  }
 }
 function vent(x,y,z,w,h,s){
  box(x,y,z,w,h,.07,shadow)
  for(let i=-3;i<=3;i++)box(x,y+i*h/8,z+s*.06,w*.94,.06,.08,wall)
 }
 const station=coop?pumpworks(scene,{box,link,tank,steel,drum,glow,instance,halo:textures[2],lite}):null
 const park=coop?null:amusementPark(scene,{box,link,instance,tank,steel,concrete,glow,drum,V,lite,halo:textures[2]})
 for(const b of blocks){
  if(park?.building(b))continue
  const {x,y,z,w,h,d,hi,lo,tag}=b
  const base=tag==='crate'||tag==='cargo',unit=['turbine','pump'].includes(tag)
  const trim=base?[paint,oxide,ochre,iron][Math.floor(random()*4)]:tag==='girder'?ochre:unit?paint:iron
  if(tag==='pipe'){
   link([x,y,z-d/2],[x,y,z+d/2],1.24,oxide,steel,drum)
   for(let j=-4;j<=4;j+=2)link([x,y,z+j-.105],[x,y,z+j+.105],1.41,iron,steel,drum)
   continue
  }
  if(tag==='seawall'){
   const along=w>d
   for(let i=0;i<16;i++){
    const X=along?x+w*((i+.5)/16-.5):x,Z=along?z:z+d*((i+.5)/16-.5)
    box(X,y,Z,along?w/16:w,h,along?d:d/16,wall,concrete)
    box(X,hi,Z,along?w/16:w+.08,.22,along?d+.08:d,iron)
    box(X,2.64,Z,along?w/16:w+.03,.4,along?d+.03:d,paint)
   }
   continue
  }
  const solid=b.mat==='concrete'
  box(x,y,z,unit?w-.54:w,h,d,solid?wall:trim,solid?concrete:steel)
  if(unit){
   for(const s of [-1,1]){
    for(const j of [-1,1])box(x+s*(w/2-.135),y,z+j*(d/2-.19),.279,h,.38,trim)
    box(x+s*(w/2-.159),hi-.56,z,.29,1.12,d,trim)
    box(x+s*(w/2-.159),.15,z,.29,.3,d,shadow)
   }
   station.unit(b)
  }
  if(tag==='step'){
   for(const side of [-1,1])box(x+side*(w/2-.21),hi+.005,z,.18,.01,d,ochre)
   continue
  }
  if(tag==='deck'||tag==='parapet'){
   for(const s of [-1,1]){
    box(x,hi-.21,z+s*d/2,w,.19,.08,ochre)
    box(x+s*w/2,hi-.21,z,.08,.19,d,ochre)
    if(tag==='deck'){
     if(!coop){
      for(const y of [.36,2.44]){
       box(x,y,z+s*(d/2+.048),w,.091,.065,paint)
       box(x+s*(w/2+.048),y,z,.065,.091,d,paint)
      }
      for(let j=1.5;j<w;j+=3.4)box(b.l+j,2.52,z+s*(d/2+.075),1.29,.085,.097,0xf2b045,glow)
      for(let j=1.5;j<d;j+=3.4)box(x+s*(w/2+.075),2.52,b.n+j,.097,.085,1.28,0x44c1cb,glow)
     }
     for(let j=1;j<w;j+=2.6)box(b.l+j,y,z+s*d/2,.15,h,.08,iron)
     for(let j=1;j<d;j+=2.6)box(x+s*w/2,y,b.n+j,.08,h,.15,iron)
    }
   }
  }
  if(tag==='girder'){
   station.girder(b)
   for(const s of [-1,1])box(x,y+s*.67,z,w,.14,1.25,iron)
   for(let k=-23;k<=23;k+=2){
    box(k,y,z,.105,1.35,1.05,oxide)
   }
   continue
  }
  if(tag==='column'){
   for(let k=1;k<h;k+=3){
    box(x,k,z,w+.1,.27,d+.1,white)
    box(x,k-.4,z,w+.07,.44,d+.07,ochre)
   }
   box(x,.5,z,w+.12,.98,d+.12,wall,concrete)
   for(const s of [-1,1])for(const k of [-1,1]){
    box(x+s*(w/2-.08),6.46,z+k*(d/2-.08),.22,11,.22,shadow)
    box(x+s*(w/2-.27),1.03,z+k*(d/2-.27),.43,.15,.43,shadow)
    if(!lite)tank(x+s*(w/2-.27),1.18,z+k*(d/2-.27),.172,.175,wall)
   }
   continue
  }
  for(const s of [-1,1]){
   const X=x+s*w/2,Z=z+s*d/2
   box(x,y+h*.27,Z,w,.12,.089,unit?white:iron)
   box(X,y+h*.27,z,.089,.12,d,unit?white:iron)
   if(base||unit){
    for(const t of [-1,1]){
     box(X-.081*s,y,z+t*(d/2-.089),.23,h+.036,.23,shadow)
     box(x,y+t*(h/2-.099),Z,w-.2,.126,.112,iron)
     box(X,y+t*(h/2-.099),z,.112,.126,d-.2,iron)
    }
    if(tag==='cargo'||tag==='crate'){
     const gap=tag==='cargo'?.48:.77
     for(let j=.46;j<w-.26;j+=gap)box(b.l+j,y,Z,.11,h-.38,.087,trim)
     for(let j=.46;j<d-.26;j+=gap)box(X,y,b.n+j,.087,h-.38,.11,trim)
     box(x,y,Z+s*.059,Math.min(w*.5,1.12),.23,.028,white)
     box(x,y,Z+s*.078,.25,.19,.016,ochre)
    }else{
     vent(x,hi-1,Z+s*.05,w*.58,.71,s)
     box(x,1,Z+s*.04,w*.66,1.38,.14,iron)
     for(const t of [-1,1]){
      box(x+t*w*.27,1,Z+s*.14,.112,1.23,.11,ochre)
      box(X+s*.03,y,z+t*d*.28,.1,h*.83,.26,white)
     }
     for(let j=0;j<4;j++)box(x+.23*j-.35,1.42,Z+s*.12,.12,.08,.12,j?0x6efde7:0xff6822,glow)
     for(let j=.62;j<d-.44;j+=.48)if(Math.abs(j-d/2)>1.7)box(X-s*.11,1.61,b.n+j,.36,2.69,.19,iron)
    }
   }
  }
  if(tag==='turbine'||tag==='pump'){
   const a=w*.64
   tank(x,hi+.1,z,a+.25,.38,shadow)
   tank(x,hi+.69,z,a,1.07,paint)
   tank(x,hi+1.26,z,a+.23,.16,ochre);tank(x,hi+1.41,z,a*.76,.21,iron)
   for(let i=0;i<18;i++){
    const t=i*Math.PI/9
    tank(x+a*.49*Math.cos(t),hi+1.37,z+a*.49*Math.sin(t),.13,.12,wall)
   }
  }
 }
 // Beyond the breakwater, stacks of pressure vessels or a ring of ridges.
 // A continuous ridgeline with a fractured crest and two bands of foothills.
 if(!coop){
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
 }
 if(coop)for(let i=0;i<52;i++){
  const a=i*Math.PI/26,r=103+random()*30,x=Math.cos(a)*r,z=Math.sin(a)*r
  const h=6+random()*19,w=6+random()*9
   tank(x,h/2-1,z,w,h,iron)
   tank(x,h-2,z,w+.15,.74,i%3?paint:oxide)
   if(i%3===0){tank(x,h+6,z,w*.22,17,wall);tank(x,h+13,z,w*.23,1,oxide)}
  for(const j of [.4,.62,.84])tank(x,h*j,z,w+.1,.16,wall)
  if(i%4===1)link([x,h-1,z],[x,h+3,z],.31,oxide)
 }
 if(coop){
  // Service gantries, warm strip lights, manifolds and high glazing gaps.
  for(const s of [-1,1]){
   for(const level of [0,1]){
    // Tie rafters and skylight rails back into the gantry beams.
    box(0,12.32+level*1.63,s*(level?6:16),50,.32,.4,iron)
    for(let x=-24;x<=24;x+=4){
     const z=s*(level?6:16)
     box(x,12.13+level*.97,z,.26,level?2.18:.63,.34,iron)
     if(level&&x<24)link([x,12,z],[x+4,14,z],.122,ochre)
    }
   }
   for(let i=-24;i<24;i+=4){
    link([i,12.07,s*16],[i+2,14.15,s*6],.17,wall)
    link([i+2,14.15,s*6],[i+4,12.07,s*16],.17,wall)
    box(i,12,s*16,.35,.4,1,ochre)
    if(!lite){
     link([i,11.98,s*16],[i+2,12.06,s*6],.113,iron)
     for(let j=1;j<=4;j++){
      const f=j/5
      link([i+2*f,12,s*(16-10*f)],[i+2*f,12+2*f,s*(16-10*f)],.086,iron)
     }
    }
   }
   for(let i=-2;i<=2;i++){
    box(i*10,12.14,s*15,9.94,.14,4,paint)
    box(i*10,14.22,s*6,9.94,.14,5,iron)
   }
   for(let i=-1;i<2;i++){
    const X=s*23+i*.81
    link([X,11,-16.8],[X,11,16.8],.65,i===0?oxide:wall,steel,drum)
    for(let j=-15;j<=15;j+=3)link([X,11,j],[X,11,j+.16],.81,shadow,steel,drum)
   }
   for(const a of [-1,1]){
    const x=13*s,z=11*a
    tank(x,5.97,z,2.73,.54,iron)
    link([24*s,7,6*a],[24*s,7,16*a],1.34,paint,steel,drum)
    for(let i=-1;i<=1;i++){
     link([x+i,6,z],[x+i,7.02,z],.79,iron,steel,drum)
     link([x+i,7,z],[s*24,7,z],.72,i?wall:oxide,steel,drum)
    }
   }
  }
 }else{
  park.rides();park.lightUp()
 }
 // Finish the port skyline before baking the instance buffers. Late boxes
 // would otherwise exist only in the CPU lists, leaving floating lights.
 station?.finish()
 for(const {shape,mat,transforms,colors} of batches.values()){
  const mesh=new T.InstancedMesh(shape,mat,transforms.length),color=new T.Color()
  transforms.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(colors[i]))})
  mesh.castShadow=!lite&&mat!==glow&&shape!==bolt&&shape!==pin;mesh.receiveShadow=!lite&&mat!==glow
  scene.add(mesh)
 }
 const guide=beacon(scene,coop)
 const update=(state,t)=>{
  park?.animate(t)
  guide(state,t)
 }
 update.steam=station?.steam||[]
 return update
}
