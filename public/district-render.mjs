import {amusementPark} from './park.mjs'
import * as T from 'three/webgpu'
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
 const concrete=set(4,.09),steel=set(7,.54),glow=new T.MeshBasicMaterial()
 const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,lite?10:18),pin=new T.CylinderGeometry(.5,.5,1,7)
 const batches=new Map(),o=new T.Object3D(),up=V(0,1,0)
 function instance(shape,mat,x,y,z,w,h,d,c,q){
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
  instance(cube,m,x,y,z,w,h,d,c)
 }
 function link(a,b,d,c,m=steel,shape=pin){
  const p=V(...a),v=V(...b).sub(p),len=v.length()
  p.addScaledVector(v,.5)
  instance(shape,m,p.x,p.y,p.z,d,len,d,c,new T.Quaternion().setFromUnitVectors(up,v.normalize()))
 }
 function tank(x,y,z,w,h,c){instance(drum,steel,x,y,z,w,h,w,c)}
 const {width:W,depth:D,points}=district(coop)
 // Split the slab into aligned courses, with aggregate at actual ground scale.
 const pad=new T.BoxGeometry(1,1,1),uv=pad.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2,uv.getY(i)*2)
 for(let i=-8;i<8;i++)for(let j=-7;j<7;j++){
  const x=(i+.5)*W/8,z=(j+.5)*8
  const tint=new T.Color(coop?0xb6b3a7:0xe3c7a9).multiplyScalar(.86+random()*.19)
  instance(pad,concrete,x,-.17,z,W/8,.34,8,tint)
  box(x,.002,z-3.99,W/8,.004,.021,iron)
  box(x-W/16+.01,.002,z,.02,.004,8,iron)
 }
 for(const [x,z] of points){
  for(let i=0;i<24;i++){
   const a=i*Math.PI/12,dx=Math.cos(a),dz=Math.sin(a)
   link([x+5.8*dx,.009,z+5.8*dz],[x+6.25*dx,.009,z+6.25*dz],.047,i%3?white:ochre,steel,cube)
  }
  for(const s of [-1,1]){
   box(x,.008,z+s*1.1,2.5,.01,.12,white)
   box(x+s*1.1,.008,z,.12,.01,2,white)
  }
 }
 for(const s of [-1,1]){
  for(let i=-10;i<=10;i++){
   box(s*27,.008,i*5,.15,.01,3,ochre)
   box(i*5,.008,s*23,3,.01,.15,white)
  }
  for(let i=-5;i<=5;i++){
   box(i*11,2.04,s*(D-.37),.4,4.1,.55,iron)
   box(i*11,3.75,s*(D-.68),.28,.23,.11,i%2?0xff9f3d:0xcaffff,glow)
  }
 }
 function vent(x,y,z,w,h,s){
  box(x,y,z,w,h,.07,shadow)
  for(let i=-3;i<=3;i++)box(x,y+i*h/8,z+s*.06,w*.94,.06,.08,wall)
 }
 const park=coop?null:amusementPark(scene,{box,link,instance,tank,steel,concrete,glow,drum,V,lite})
 for(const b of blocks){
  if(park?.building(b))continue
  const {x,y,z,w,h,d,hi,lo,tag}=b
  const base=tag==='crate'||tag==='cargo',unit=['turbine','pump'].includes(tag)
  const trim=base?[paint,oxide,ochre,iron][Math.floor(random()*4)]:tag==='girder'?ochre:unit?paint:iron
  if(tag==='pipe'){
   link([x,y,z-d/2],[x,y,z+d/2],1.24,oxide,steel,drum)
   for(let j=-4;j<=4;j+=2)tank(x,y,z+j,1.41,.24,iron)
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
  box(x,y,z,w,h,d,solid?wall:trim,solid?concrete:steel)
  if(tag==='step'){
   for(const side of [-1,1])box(x+side*(w/2-.21),hi+.005,z,.18,.01,d,ochre)
   continue
  }
  if(tag==='deck'||tag==='parapet'){
   for(const s of [-1,1]){
    box(x,hi-.21,z+s*d/2,w,.19,.08,ochre)
    box(x+s*w/2,hi-.21,z,.08,.19,d,ochre)
    if(tag==='deck'){
     for(let j=1;j<w;j+=2.6)box(b.l+j,y,z+s*d/2,.15,h,.08,iron)
     for(let j=1;j<d;j+=2.6)box(x+s*w/2,y,b.n+j,.08,h,.15,iron)
    }
   }
  }
  if(tag==='girder'){
   for(const s of [-1,1])box(x,y+s*.67,z,w,.14,1.25,iron)
   for(let k=-23;k<=23;k+=2){
    box(k,y,z,.105,1.35,1.05,oxide)
    if(k%3===0)box(k,lo-.12,z,1.8,.1,.52,0xffc676,glow)
   }
   continue
  }
  if(tag==='column'){
   for(let k=1;k<h;k+=3){
    box(x,k,z,w+.1,.27,d+.1,white)
    if(tag==='column')box(x,k-.4,z,w+.07,.44,d+.07,ochre)
   }
   box(x,.5,z,w+.12,.98,d+.12,wall,concrete)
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
     for(let j=1;j<d-1;j+=.57)box(X,y,b.n+j,.12,h*.51,.24,iron)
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
  const fir=new T.ConeGeometry(.5,1,10)
  for(let i=0;i<(lite?180:450);i++){
   const a=random()*Math.PI*2,r=81+random()*12,h=7+random()*10,x=r*Math.cos(a),z=r*Math.sin(a)
   if(Math.abs(x)<W+1&&Math.abs(z)<D+1)continue
   for(let j=0;j<3;j++){
    const w=h*(.51-.096*j)
    instance(fir,concrete,x,h*(.22+j*.18),z,w,h*.5,w,j===2?0x526766:0x324c4c)
   }
  }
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
   for(let i=-22;i<=22;i+=4){
    link([i,12.07,s*16],[i+2,14.15,s*6],.17,wall)
    link([i+2,14.15,s*6],[i+4,12.07,s*16],.17,wall)
    box(i,12,s*16,.35,.4,1,ochre)
    box(i,10.25,s*6,.43,.22,.38,0xffb442,glow)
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
  park.rides()
 }
 for(const {shape,mat,transforms,colors} of batches.values()){
  const mesh=new T.InstancedMesh(shape,mat,transforms.length),color=new T.Color()
  transforms.forEach((m,i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,color.set(colors[i]))})
  mesh.castShadow=!lite&&mat!==glow&&shape!==pad;mesh.receiveShadow=!lite&&mat!==glow
  scene.add(mesh)
 }
 const signal=new T.MeshBasicMaterial({color:coop?0x60fdee:0xffb535,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide})
 const ring=new T.Mesh(new T.RingGeometry(.978,1,72),signal)
 ring.rotation.x=-Math.PI/2
 const beam=new T.Mesh(new T.CylinderGeometry(.105,.075,38,10),signal)
 const crown=new T.Mesh(new T.OctahedronGeometry(.7),signal)
 const team=coop?Array.from({length:4},()=>new T.Mesh(new T.OctahedronGeometry(.095),signal)):[]
 scene.add(beam,ring,crown,...team)
 return ({zone,players,id,play},t)=>{
  park?.animate(t)
  const target=zone?.ex&&zone.next
  ring.visible=beam.visible=crown.visible=!!(play&&target)
  for(let j=0;j<team.length;j++){
   const m=team[j],p=players?.[j]
   m.visible=!!(play&&p?.hp&&j!==id)
   if(m.visible)m.position.set(p.x,p.y+2.22-.34*(p.crouch||0),p.z)
  }
  if(!ring.visible)return
  const {x,z,r}=target
  signal.color.set(coop?(zone.ex.charge>=60?0xffc366:0x60fdee):0xffb535)
  ring.position.set(x,.037,z);ring.scale.setScalar(r)
  beam.position.set(x,24,z);crown.position.set(x,5.4+.16*Math.sin(t*2),z)
  crown.rotation.y=t*1.7
 }
}
