import {gallery,bayHardware,works,kiln} from './service.mjs'
import * as T from 'three/webgpu'
import {blocks,containers,towers,stacks,cars,lamps,stairs,rails,machines,girders,slabs,rng,clamp,halfWidth,industry,blocked,floor} from './world.mjs'
const V=(...a)=>new T.Vector3(...a)
const palette={iron:0x585b5a,black:0x292c2a,beam:0x774436,crete:0xaaa59a,gold:0xfbbb2d,brick:0xb55940,panel:0x6b808c,grate:0x665d54,red:0xb94a2c,green:0x327577,white:0xe1dbc2,light:0xff9b35,cyan:0x66ffdb,glass:0x273946,beacon:0xff260b}
const P=Math.PI
// Stage in bounded, typed pages. Reserve once per component. Attribute
// streams are contiguous on upload, with the same order as the source meshes.
class Stream {
 constructor(size){this.size=size;this.length=0;this.pages=[];this.used=0;this.buf=null}
 reserve(n){
  if(this.buf&&this.used+n<=this.buf.length)return
  if(this.used)this.pages.push(this.buf.subarray(0,this.used))
  this.buf=this.size?new Float32Array(Math.max(n,2048*this.size)):new Uint32Array(Math.max(n,3072))
  this.used=0
 }
 push(a,b,c){
  const i=this.used
  this.buf[i]=a;this.buf[i+1]=b
  if(this.size===3)this.buf[i+2]=c
  this.used+=this.size;this.length+=this.size
 }
 indices(src,offset){
  this.reserve(src.length)
  for(let j=0;j<src.length;j++)this.buf[this.used+j]=src[j]+offset
  this.used+=src.length;this.length+=src.length
 }
 finish(Type=Float32Array){
  const out=new Type(this.length)
  let offset=0
  for(let i=0;i<this.pages.length;i++){const a=this.pages[i];out.set(a,offset);offset+=a.length}
  out.set(this.buf.subarray(0,this.used),offset)
  this.pages=null;this.buf=null
  return new T.BufferAttribute(out,this.size||1)
 }
}
// Share one cap centre and one vertex per perimeter point. Only the side
// needs a UV seam. A small indexed template serves every pipe of a profile.
function tube(n,top=.5){
 const p=[],norm=[],uv=[],idx=[],slope=.5-top
 const size=Math.hypot(slope,1)
 for(let j=0;j<=n;j++){
  const a=j*2*P/n,x=Math.sin(a),z=Math.cos(a)
  p.push(x*top,.5,z*top,x*.5,-.5,z*.5)
  norm.push(x/size,slope/size,z/size,x/size,slope/size,z/size)
  uv.push(j/n,1,j/n,0)
  const i=2*j
  if(j<n)idx.push(i,i+1,i+2,i+1,i+3,i+2)
 }
 for(let s of [1,-1]){
  const base=p.length/3,r=s>0?top:.5
  p.push(0,.5*s,0);norm.push(0,s,0);uv.push(.5,.5)
  for(let j=0;j<n;j++){
   const a=j*2*P/n,x=Math.sin(a),z=Math.cos(a)
   p.push(r*x,.5*s,r*z);norm.push(0,s,0);uv.push(.5+.5*z,.5+.5*s*x)
   const i=base+1+j,k=base+1+(j+1)%n
   idx.push(base,s>0?i:k,s>0?k:i)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx)
 return g
}
// Two thin, folded surfaces with a tapered tip. Share the same indexed
// template across all near-field tufts, with a separate normal on each side.
function reed(arc,twist){
 const positions=[],uv=[],ix=[]
 for(let side=0;side<2;side++){
  const s=7*side
  for(const [t,w] of [[0,.37],[.37,.5],[.75,.27],[1,0]]){
   for(const u of w?[-1,1]:[0]){
    positions.push(u*w*Math.cos(t*twist),t-arc*.22*t*t*t,t*t*arc+u*w*.11*Math.sin(t*twist))
    uv.push(.5+u*.5,t)
   }
  }
  for(const [a,b,c] of [[0,1,2],[1,3,2],[2,3,4],[3,5,4],[4,5,6]])ix.push(s+a,s+(side?c:b),s+(side?b:c))
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(ix);g.computeVertexNormals()
 return g
}
// Sector batches share material and UV scale. Keep thin fasteners in independent distance bands.
// Four hand-laid stencils share an opaque cut-out atlas. The gaps in the
// pigment show the actual panel beneath, including its moving shadows.
function stencilSheet(lite){
 const c=document.createElement('canvas'),s=lite?.5:1
 c.width=2048*s;c.height=1280*s
 const ctx=c.getContext('2d'),r=rng(40647)
 ctx.scale(s,s)
 const chalk='#f2dfa9',ink='#192f3c',red='#db5028',ocean='#258385',gold='#f6a336'
 function d(color,path){
  ctx.fillStyle=color;ctx.fill(new Path2D(path))
 }
 function dot(color,x,y,a,b=a,t=0){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,a,b,t,0,P*2);ctx.fill()
 }
 for(let i=0;i<4;i++){
  ctx.save();ctx.translate(i%2*1024,(i>>1)*512)
  ctx.beginPath();ctx.rect(12,12,1000,488);ctx.clip()
  if(i===0){
   // West yard, a white heron unfolding over the estuary at dawn.
   dot(red,417,246,202)
   for(let j=0;j<12;j++)dot(j%2?ocean:ink,297+r()*360,383+r()*56,159+r()*151,1+r()*8,-.042)
   d(ink,'M63 335L360 261Q305 151 151 38Q333 70 433 173Q527 50 740 35Q602 83 548 216Q678 221 723 160Q764 86 833 136L975 173L827 168Q798 171 773 214Q687 316 452 310L123 375L295 311Z')
   d(chalk,'M187 58Q320 80 428 195L485 234Q581 258 697 225C744 205 738 130 797 137L830 150Q782 143 759 205C700 297 586 277 485 296L359 309L397 279L239 302L359 258L302 206L363 228L240 147L320 179Z')
   d(chalk,'M440 204Q526 94 677 57L583 110L619 104L540 157L564 159L491 225Z')
   d(ocean,'M424 251L368 298L500 271L660 268L499 294L410 305L326 326L354 286L247 306Z')
   d(gold,'M818 152L956 169L829 162Z')
   dot(ink,796,144,4)
  }else if(i===1){
   // East yard, a curling wave breaking against the breakwater.
   dot(gold,665,223,172)
   d(ink,'M43 420C290 417 181 120 409 59C523 20 666 61 678 209Q599 132 538 195C448 342 719 406 936 223L868 338L981 319L862 400L977 401L628 456L292 444Z')
   d(ocean,'M82 412C289 399 215 159 415 86Q553 24 644 146Q502 83 431 220Q384 340 633 405Q472 417 363 310Q382 401 504 424L190 426L278 338Z')
   d(chalk,'M150 358Q227 277 237 181L262 202L275 134L299 157L335 73L359 96Q483-5 601 78L594 53L658 116L639 113L678 191L629 147L616 172L576 127L568 153L502 145L522 161L476 185L499 151L441 166L468 136Q396 103 350 171L363 130L305 234L299 199Q256 291 150 358Z')
   d(chalk,'M510 287Q599 405 804 293L798 322L905 260L844 332L864 340Q576 447 510 287Z')
   for(let j=0;j<85;j++)dot(chalk,254+r()*466,67+111*r(),1+r()*5)
  }else if(i===2){
   // Foundry 07. Cut through the counters just as a metal stencil would.
   d(ink,'M41 316L206 82L938 66L845 212L965 147L819 419L77 439L215 286Z')
   d(red,'M75 367L258 101L350 101L151 402L61 402L210 187Z')
   d(gold,'M679 384L853 108L923 108L740 384Z')
   d(chalk,'M338 140L384 105L545 105L583 145L512 349L469 386L312 386L273 342Z')
   d(ink,'M397 171L438 171L391 322L347 322Z')
   d(chalk,'M621 105L817 105L796 174L626 386L518 386L688 177L596 177Z')
   ctx.clearRect(263,235,295,12)
   for(let j=0;j<4;j++)dot(j%2?gold:red,123+r()*37,310+r()*73,129,4+r()*5,-.93)
  }else{
   // Steel pour, the ladle tilting over a broken row of cast ingots.
   d(ink,'M57 394L183 255L219 267L313 432L62 421L176 399ZM176 161L546 26L579 131L532 187L492 291L346 342Z')
   d(red,'M214 178L538 61L543 110L446 274L371 307Z')
   d(ink,'M336 145L390 125L422 125L460 258L387 282Z')
   dot(gold,386,169,49);dot(ink,386,169,25)
   d(gold,'M151 164L586 17Q597 318 697 348L904 197L789 330L967 297L776 383L947 417L454 449L602 387L482 346L594 351L536 296L605 312L567 56Z')
   d(chalk,'M572 78Q598 312 689 357L793 326L699 383L833 402L570 407L658 378L612 347Q576 226 572 78Z')
   for(let j=0;j<44;j++){
    const x=470+r()*436
    dot(j%3?red:gold,x,226+r()*179,2+r()*5,4+r()*19,(x-682)*.004)
   }
  }
  // Overspray and drips use the existing ink as a mask. Exposed rust
  // pinholes and narrow vertical rain streaks break up the large shapes.
  ctx.globalCompositeOperation='source-atop'
  for(let j=0;j<1500;j++)dot(j%2?'#3d2b2488':'#f7d9a24a',r()*1024,r()*512,.4+2*r())
  ctx.globalCompositeOperation='destination-out'
  for(let j=0;j<1950;j++){
   const x=1024*r(),y=512*r(),w=r()**5*3+.45
   ctx.fillRect(x,y,w,w*(.4+1.7*r()))
   if(j%24===0)ctx.fillRect(x,y,.55+1.3*r(),12+125*r())
   if(j%37===0)dot(ink,x,y,.53+r(),7+r()*46,-1.18)
  }
  ctx.restore()
 }
 // Directional floor paint shares the mural draw. An arrow always points
 // into the access route. Elevations are relative to the factory floor.
 for(let j=0;j<2;j++){
  ctx.save();ctx.translate(1024*j,1024);ctx.scale(2,1)
  const tint=j?ocean:gold
  d(ink,'M15 24H495V232H15Z')
  d(tint,'M15 24H495V42H15ZM15 214H495V232H15ZM31 129L99 58L167 129H128V195H70V129Z')
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=chalk
  ctx.font='bold 94px "Microsoft YaHei","PingFang SC",sans-serif'
  ctx.fillText(j?'管廊':'天桥',326,106)
  ctx.font='bold 52px Arial,sans-serif'
  ctx.fillText(j?'−4 m':'+18 m',326,179)
  ctx.globalCompositeOperation='destination-out'
  for(let k=0;k<1090;k++)ctx.fillRect(r()*512,r()*256,.6+r()*2,1+r()*4)
  ctx.restore()
 }
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=lite?2:8
 return new T.MeshStandardNodeMaterial({map,roughness:.87,metalness:.08,alphaTest:.43,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
}
export function build(scene,mats,lite=false,shadowResolution=1536,horizon=-Infinity){
 // Smooth folded ribs in the low preset. With unshadowed light a square
 // cross-section showed hot side faces through every other screen pixel.
 // Preserve the edge line in the silhouette without six faces per rib.
 const fold=lite?new T.PlaneGeometry(1,1,3,1):null
 if(fold){
  const {position,normal}=fold.attributes
  for(let i=0;i<position.count;i++){
   const j=i%4,outer=j===0||j===3
   position.setX(i,[-.5,-.247,.247,.5][j])
   position.setZ(i,outer?-.027:.5)
   const x=(j<2?-1:1)*(outer?.59:.16)
   normal.setXYZ(i,x,0,Math.sqrt(1-x*x))
  }
 }
 const stencils=[]
 // Yard stencils stop below seven metres, including their full height.
 if(horizon<7&&typeof document!=='undefined'&&typeof Path2D!=='undefined'){
  // One material and one merged draw for every stencil in the yard.
  mats={...mats,ink:stencilSheet(lite)}
  for(let j=0;j<6;j++){
   const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv
   for(let k=0;k<uv.count;k++)uv.setXY(k,((j%2)+uv.getX(k))*.5,j<4?.2+(1-(j>>1)+uv.getY(k))*.4:uv.getY(k)*.2)
   stencils.push(g)
  }
 }
 function mural(i,x,y,z,w,a){
  if(stencils.length)emit(stencils[i],0xffffff,x,y,z,w,w/2,1,a,'ink')
 }
 const rand=rng(1977)
 const chunks=new Map(),color=new T.Color(),quat=new T.Quaternion(),up=V(0,1,0)
 let near=false,cargoFrame=null
 const ranges=[],surfaces=[],floorMeshes=[],subsurface=[],glows=[],smoke=[]
 const trimOutsideMirror=[]
 // A reflected camera is physically below the ground. Hide the buried
 // pipe gallery as well as the deck, preserving each sector's LOD state.
 function maskGround(hide){
  for(const o of floorMeshes)o.visible=!hide
  for(const o of subsurface){
   if(hide){o.userData.wasVisible=o.visible;o.visible=false}
   else o.visible=o.userData.wasVisible
  }
  for(const o of trimOutsideMirror)o.visible=!hide
 }
 const cube=new T.BoxGeometry(1,1,1),pipe=tube(lite?6:10),tiny=tube(lite?4:6),tubes=new Map()
 const v=V(),a=V(),lineA=V(),delta=V(),rotation=new T.Quaternion()
 // For the raised firing range, drop only entire components hidden by
 // the four solid walls. A rotated girder, irregular chimney or tall tower
 // keeps *all* vertices if even one corner clears the conservative bound.
 const bounds=new T.Box3(),transform=new T.Matrix4(),axisScale=V(),origin=V()
 function emit(g,c,x,y,z,w,h,d,rot,kind){
  if(horizon!==-Infinity){
   if(!g.boundingBox)g.computeBoundingBox()
   const box=g.boundingBox
   const top=rot&&typeof rot!=='number'
    ?bounds.copy(box).applyMatrix4(transform.compose(origin,rot,axisScale.set(w,h,d))).max.y
    :Math.max(box.min.y*h,box.max.y*h)
   if(y+top<horizon)return
  }
  kind??=c==='crete'?'concrete':c==='brick'?'brick':['light','cyan','beacon'].includes(c)?'bulb':c==='glass'?'glass':'metal'
  const buried=y<0&&kind!=='floor'
  // Merge more solid batches on low-end drivers. Separate small trim
  // into tighter cells, so invisible nuts and reeds cost no vertex work.
  const cell=near?24:lite?64:40
  let key=kind==='ink'?kind:kind+'|'+(+buried*2+Number(near))+'|'+Math.round(x/cell)+'|'+Math.round(z/cell)
  let b=chunks.get(key)
  if(!b){b={kind,near,buried,pos:new Stream(3),norm:new Stream(3),col:new Stream(3),uv:new Stream(2),idx:new Stream(0)};chunks.set(key,b)}
  color.set(palette[c]??c)
  let base=b.pos.length/3,attr=g.attributes,o=attr.position,n=attr.normal,uv=attr.uv
  let q=rot?(typeof rot==='number'?quat.setFromAxisAngle(up,rot):rot):null
  let factor=kind==='bulb'?4.8:1
  b.pos.reserve(o.count*3);b.norm.reserve(o.count*3);b.col.reserve(o.count*3);b.uv.reserve(o.count*2)
  for(let i=0;i<o.count;i++){
   v.set(o.getX(i)*w,o.getY(i)*h,o.getZ(i)*d)
   a.set(n.getX(i)/w,n.getY(i)/h,n.getZ(i)/d).normalize()
   let su=(g===cube||g.isChamfer)?(Math.abs(a.x)>.5?d:w):w*3.14,sv=(g===cube||g.isChamfer)&&Math.abs(a.y)>.5?d:h
   if(q){v.applyQuaternion(q);a.applyQuaternion(q)}
   b.pos.push(v.x+x,v.y+y,v.z+z);b.norm.push(a.x,a.y,a.z)
   let shade=factor*(kind==='bulb'?1:(a.y<-.65?.56:1)*(v.y+y<.25?.64:1)*(y<0?.62:1))
   if(cargoFrame){
    // World-aligned paint across corrugations. One stable texture frame per box.
    const F=cargoFrame,X=x+v.x-F.x,Z=z+v.z-F.z,Y=y+v.y-F.y
    const U=F.along?-Z:X,W=F.along?X:Z,N=F.along?-a.z:a.x
    const skin=Math.abs(N)>.65?W:U,level=Math.abs(a.y)>.65?W:Y
    const wear=1-.32*Math.exp(-Math.abs(Y+1.35)*5)-.19*Math.exp(-Math.abs(Y-1.32)*9)
    shade*=wear*(.94+.06*Math.min(1,Math.abs(6-Math.abs(U))*3))
    if(Math.abs(U)<5.88&&Math.abs(W)<1.25)shade*=.85
    b.uv.push(skin*F.u+F.seed+Y*.006,level*F.v+F.offset+skin*.002)
   }
   b.col.push(color.r*shade,color.g*shade,color.b*shade)
   if(cargoFrame)continue
   if(kind==='floor')b.uv.push((v.x+x)/7,-(v.z+z)/7)
   else if(kind==='window'||kind==='ink')b.uv.push(uv.getX(i),uv.getY(i))
   else b.uv.push((uv.getX(i)*su+x*.43+z*.17)/(kind==='brick'?4:3.7),(uv.getY(i)*sv+y*.29)/3.7)
  }
  // Within a single batch, append shallow trim after the solid indices.
  // Shortening a draw keeps the same shader, buffer, UVs and cover geometry.
  // Shorten a distant draw in-place. Keep structural faces and hazard
  // paint in the prefix. Only the lightweight tier loses wider trim.
  const slim=lite?.155:.085
  const trim=!near&&kind==='metal'&&c!=='gold'&&(
   Math.max(w,h,d)<(lite?.46:.205)||((w<slim)+(h<slim)+(d<slim)>=2&&Math.max(w,h,d)<(lite?3.4:2.6))
   ||(g.type==='RingGeometry'&&g.parameters.outerRadius-g.parameters.innerRadius<.03))
  if(trim)(b.trim??=new Stream(0)).indices(g.index.array,base)
  else b.idx.indices(g.index.array,base)
 }
 const bevels=new Map()
 // Generate planar faces, a narrow polished chamfer and corner triangles in object space.
 function chamfer(w,h,d){
  let key=[w,h,d].join('/')
  if(bevels.has(key))return bevels.get(key)
  let radius=Math.min(.043,w*.12,h*.12,d*.12),half=[w,h,d].map(u=>.5-radius/u)
  let a=[],n=[],t=[],ix=[]
  function face(points,normal){
   let base=a.length/3
   for(let p of points){
    a.push(...p);n.push(normal[0]*w,normal[1]*h,normal[2]*d)
    t.push((normal[0]?p[2]:p[0])+.5,(normal[1]?p[2]:p[1])+.5)
   }
   let v=V(...points[0]),rev=V(...points[1]).sub(v).cross(V(...points[2]).sub(v)).dot(V(...normal))<0
   for(let i=1;i<points.length-1;i++)ix.push(base,base+i+Number(rev),base+i+1-Number(rev))
  }
  let signs=[-1,1]
  for(let i=0;i<3;i++){
   let j=(i+1)%3,k=(i+2)%3
   for(let s of signs){
    let q=[0,0,0];q[i]=s
    function corner(a,b){let p=[0,0,0];p[i]=s*.5;p[j]=half[j]*a;p[k]=half[k]*b;return p}
    face([corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)],q)
    for(let u of signs){
     let other=f=>{let p=corner(u,f);p[i]=s*half[i];p[j]=u*.5;return p}
     q[j]=u;face([corner(u,-1),corner(u,1),other(1),other(-1)],q)
    }
   }
  }
  for(let x of signs)for(let y of signs)for(let z of signs){
   let normal=[x,y,z]
   face([0,1,2].map(i=>normal.map((v,j)=>v*(i===j?.5:half[j]))),normal)
  }
  let g=new T.BufferGeometry()
  for(let [k,data,num] of [['position',a,3],['normal',n,3],['uv',t,2]])g.setAttribute(k,new T.Float32BufferAttribute(data,num))
  g.setIndex(ix);g.isChamfer=true;bevels.set(key,g);return g
 }
 const B=(c,x,y,z,w,h,d,rot,k)=>emit(!near&&!k&&Math.min(w,h,d)>(lite?.6:.245)&&c!=='light'?chamfer(w,h,d):cube,c,x,y,z,w,h,d,rot,k)
 function line(c,a,b,r,square=0){
  let p=lineA.set(...a),t=delta.set(...b).sub(p),h=t.length()
  if(h<.0001)return
  let q=rotation.setFromUnitVectors(up,t.normalize())
  emit(square?cube:near?tiny:pipe,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r*2,h,square||r*2,q)
 }
 function cyl(c,x,y,z,r,h,n=24,rTop=r){
  if(lite)n=Math.min(n,r<.25?7:r<1?12:24)
  const ratio=rTop/r*.5,key=n+'/'+ratio
  if(!tubes.has(key))tubes.set(key,tube(n,ratio))
  emit(tubes.get(key),c,x,y,z,r*2,h,r*2)
 }
 function truss(x,y,z,len,h,axis=false,c='beam'){
  let p=(i,j)=>[x+(axis?0:i),y+j,z+(axis?i:0)]
  for(let j of [0,h])line(c,p(0,j),p(len,j),.12,.25)
  let count=Math.ceil(len/2.6)
  for(let i=0;i<count;i++)line(c,p(i*len/count,i%2*h),p((i+1)*len/count,(1-i%2)*h),.068,.115)
 }
 function fence(x,y,z,len,along){
  let point=(i,j)=>[x+(along?0:i),y+j,z+(along?i:0)]
  for(let j of [.58,1.08])line('gold',point(-len/2,j),point(len/2,j),.036)
  let n=Math.ceil(len/2.5)
  for(let i=0;i<=n;i++){let k=i*len/n-len/2;line('gold',point(k,0),point(k,1.1),.04)}
 }
 function cable(a,b,sag,r=.029){
  let prev=a
  for(let i=1;i<=12;i++){
   let t=i/12,next=a.map((v,j)=>v+(b[j]-v)*t-(j===1?sag*4*t*(1-t):0))
   line('black',prev,next,r);prev=next
  }
 }
 // The service gallery ceiling and the yard meet at y=0. Submit each
 // exposed surface once, keeping the soffit and the open stair risers.
 const top=cube.clone(),soffit=cube.clone()
 const isTop=i=>cube.attributes.normal.getY(i)>.5
 top.setIndex([...cube.index.array].filter(isTop))
 soffit.setIndex([...cube.index.array].filter(i=>!isTop(i)))
 for(let [x,z,w,d] of slabs)emit(top,0xffffff,x,-.091,z,w,.182,d,0,'floor')
 // Keep every edge on continuous ground, short of the first step.
 for(const [id,x,z,d] of [[4,-22,18.9,1],[4,-18,-63.8,1],[5,38,57.6,1],[5,38,-57.6,-1]]){
  mural(id,x,.009,z,id===4?2.74:3.46,new T.Quaternion().setFromEuler(new T.Euler(-P/2,d<0?P:0,0,'YXZ')))
 }
 B('crete',38,-4.08,0,6,.16,111)
 emit(soffit,'iron',38,-.25,0,6,.5,96)
 near=true;gallery({B,line,cable,emit,smoke});near=false
 for(let x of [35.5,40.5])for(let h of [-1.1,-1.85,-2.6]){
  line(h===-1.85?'red':'iron',[x,h,48],[x,h,-48],.25)
  for(let z=-46;z<48;z+=5)line('beam',[x,h,z],[x,h,z+.14],.32)
 }
 for(let b of blocks){
  if(b.tag==='vessel'){
   cyl(b.tint,b.x,b.y,b.z,b.baseRadius,b.h,b.radius>.75?32:12,b.topRadius)
   continue
  }
  if(b.tag==='basin'){
   const a=b.angle,u=Math.cos(a),v=Math.sin(a)
   const wall=(c,r,y,s,w,h,d)=>B(c,b.x+u*r-v*s,y,b.z+v*r+u*s,w,h,d,-a)
   wall('crete',0,1.02,0,1.086,2.04,2.562)
   wall('crete',0,2.14,0,1.192,.2,2.61)
   wall('iron',0,1.999,0,1.1,.046,2.576)
   near=true
   for(let side of [-1,1]){
    wall('beam',side*.55,1.09,-1.185,.07,1.76,.137)
    wall('black',side*.551,.211,0,.046,.402,2.495)
    for(let h of [.56,1.72])wall('iron',side*.595,h,-1.185,.047,.081,.082)
    if(Math.abs(Math.cos(4*a))<.55){
     wall('black',side*.552,1.28,0,.062,.78,1.46)
     for(let j=0;j<7;j++)wall('iron',side*.585,.97+j*.101,0,.074,.043,1.43)
     wall('gold',side*.602,1.89,0,.045,.104,1.04)
    }
   }
   near=false
   continue
  }
  // A direct range restart may already have installed its collision
  // walls. Its panel renderer, not this skyline, owns their visible mesh.
  if(!b.mat||horizon!==-Infinity&&b.tag==='baffle')continue
  let {x,y,z,w,h,d,tag,mat}=b
  if(tag==='tunnel'){emit(soffit,mat,x,y,z,w,h,d);continue}
  // Raise the beam caps clear of the fascia on the lightweight mesh too.
  const cap=tag==='pillar'&&Math.abs(z)===25?.028:0
  const base=tag==='control'&&h===1.12?.018:0
  B(mat,x,y+(cap-base)*.5,z,w,h+cap+base,d)
  if(tag==='pillar'||tag==='crane'){
   for(let s of [-1,1])B(mat,x,y,z+s*d/2,w*1.34,h-.052,.09)
   B('crete',x,.34,z,w*1.75,.68,d*1.6)
   B('black',x,.73,z,w*1.6,.12,d*1.5)
  }
  if(tag==='shopEnd'&&Math.abs(x)<80){
   // Paint sits on the exterior faces of the two brick workshop ends.
   const s=-Math.sign(x)
   mural(x<0?(z<0?2:0):(z<0?1:3),x+s*(w/2+.009),3.77,z,10.56,s*P/2)
  }
  if(tag==='wall'&&y===3.4){
   // Set back behind the steel ribs so they interrupt the paint naturally.
   const s=Math.sign(z),a=s>0?0:P
   if(x===-6)mural(s>0?2:3,x,y,z+s*(d/2+.009),9.3,a)
   if(x===-30||x===42)mural(x===-30?0:1,x,y,z+s*(d/2+.009),8.64,a)
   if(x===(s>0?-30:18))mural(s>0?3:2,x,y,z-s*(d/2+.009),9.3,a+P)
  }
  if(tag==='wall'){
   let axis=w<d,len=axis?d:w
   for(let s of [-1,1])for(let i=0;i<len;i+=.54){
    if(fold)emit(fold,'iron',axis?x+s*w/2:x-w/2+i,y,axis?z-d/2+i:z+s*d/2,.065,h,.088,axis?s*P/2:s<0?P:0,'metal')
    else if(axis)B('iron',x+s*w/2,y,z-d/2+i,.089,h,.065)
    else B('iron',x-w/2+i,y,z+s*d/2,.065,h,.088)
   }
  }
  if(tag==='bulkhead'){
   for(let i=-1;i<=1;i+=.5)B('iron',x+i,y,z,.066,h-.05,.58)
   for(let s of [-1,1]){
    B('gold',x,y+.21,z+.314*s,3.22,.41,.044)
    for(let i=-1.4;i<1.5;i+=.36)B('black',x+i,y+.21,z+.341*s,.153,.42,.025,new T.Quaternion().setFromAxisAngle(V(0,0,1),-.42))
    B('cyan',x,y+1.45,z+.326*s,1.12,.093,.08)
   }
  }
  if(tag==='step')B('gold',x,y+.1,z,w,.016,.052)
  if(tag==='headboard'){
   const side=Math.sign(x-Math.round(x)) // 7.27 m from the wagon centre
   B('iron',x,2.584,z,.276,.083,3.47)
   for(const u of [-1.53,-.5,.5,1.53]){
    B('grate',x+side*.115,1.74,z+u,.106,1.64,.116)
    if(!lite)for(const v of [1.22,2.34])B('black',x+side*.181,v,z+u,.036,.072,.068)
   }
   for(const u of [-1,1]){
    B('black',x+side*.108,1.994,z+u,.042,.26,.794)
    for(const v of [-1,0,1])B('gold',x+side*.134,1.994,z+u+v*.216,.018,.21,.119)
   }
  }
  if(tag==='switchgear'){
   // Keep the rain cap, recessed doors and the cable plinth in the
   // existing opaque metal batches. No new light or transparent surfaces.
   const along=w<d,len=Math.max(w,d),face=Math.min(w,d)*.5
   const part=(c,u,v,t,a,b,k)=>B(c,x+(along?t:u),v,z+(along?-u:t),a,b,k,along?P/2:0)
   part('black',0,.103,0,len+.047,.206,face*2+.064)
   part('iron',0,h-.064,0,len+.088,.118,face*2+.102)
   const count=Math.round(len/1.3),pitch=len/count
   for(let j=0;j<count;j++){
    const u=(j-(count-1)/2)*pitch
    part('grate',u,h*.52,face+.012,pitch-.105,h-.489,.044)
    part(mat,u,h*.52,face+.043,pitch-.163,h-.557,.031)
    part('black',u+pitch*.303,h*.55,face+.071,.069,.226,.034)
    part('iron',u+pitch*.303,h*.566,face+.108,.039,.16,.052)
    part('gold',u-pitch*.246,h*.799,face+.071,.218,.105,.029)
    part('iron',u-pitch*.413,h*.54,-face-.018,.082,h-.357,.071)
   }
   part('black',0,h*.342,-face-.021,len*.624,.316,.054)
   for(let i=-1;i<=1;i++)part('iron',0,h*.342+i*.087,-face-.066,len*.641,.042,.074)
  }
  if(tag==='pipeRack'){
   const Z=29*Math.sign(z)
   B('crete',x,.192,z,.58,.384,.62)
   B('grate',x,.439,z,.54,.11,.58)
   for(let j=0;j<4;j++){
    B('beam',x,6.72+j*.56,(z+Z)*.5,.37,.104,1.16)
    if(Math.abs(x)===halfWidth-3){
     line('grate',[x-.1,7+j*.56,Z],[x+.1,7+j*.56,Z],.292)
    }
   }
  }
  if(tag==='deck'||tag==='bridge'){
   for(let s of [-1,1])B('beam',x+s*(w/2-.108),y-.23,z,.14,.36,d-.076)
  }
 }
 for(let s of stairs)for(let side of [-1,1]){
  let x=s.x+side*(s.w/2-.03),p=(t,k)=>[x,s.y+s.rise*t+k,s.z+s.dir*s.n*.36*t]
  line('beam',p(0,-.14),p(1,-.14),.115,.25)
  for(let t=0;t<=1;t+=.25)line('gold',p(t,0),p(t,1.06),.037)
  line('gold',p(0,1.06),p(1,1.06),.043)
 }
 for(let a of rails)fence(a.x,a.y,a.z,a.len,a.along)
 for(let {x,y,z,along,color} of containers){
  const seed=Math.abs(Math.round(7381*x+371*z+7141*y))
  const chip=rng(seed)
  const C=[[0xc35635,0xad3c2b,0xc54825,0x993d2b],[0x24797e,0x398184,0x306f82,0x396673],[0xda902b,0xe89b32,0xd7a24b,0xe3a239]][color][Math.floor(chip()*4)],A=along?P/2:0
  cargoFrame={x,y,z,along,seed:chip(),offset:chip(),u:.164+chip()*.067,v:.201+chip()*.066}
  const part=(c,u,v,t,w,h,d)=>B(c,x+(along?t:u),y+v,z+(along?-u:t),w,h,d,A)
  part(C,0,0,0,11.95,2.79,2.49)
  for(let s of [-1,1]){
   for(let t of [-1,1]){
    part(C,0,1.36*s,t*1.248,12.08,.158,.112)
    part('iron',5.99*s,0,1.22*t,.116,2.85,.142)
    part(C,6.011*s,0,t*.605,.083,2.64,1.17)
    for(let u of [.32,.91])part('white',6.08*s,0,t*u,.041,2.49,.052)
    part('iron',6.091*s,-.42,t*.58,.042,.063,.73)
    for(let v of [-1.27,1.27])part('black',5.94*s,v,1.27*t,.15,.16,.096)
   }
   near=true
   for(let j=0;j<34;j++){
    const indent=chip()<.086?.016:0
    part(C,-5.73+j*.347,0,s*(1.267-indent*.5),.193,2.59,.071-indent)
   }
   for(let u of [-5.92,5.92]){
    for(let h of [-1.36,1.36]){
     part('grate',u,h,s*1.276,.216,.155,.098)
     part('black',u,h,s*1.328,.107,.058,.014)
    }
   }
   for(let u of [-.91,-.32,.32,.91]){
    for(let h of [-1.12,-.434,.38,1.12]){
     part('iron',s*6.097,h,u,.054,.073,.114)
     part('grate',s*6.129,h,u,.032,.045,.044)
    }
    part('grate',s*6.12,-.362,u-.093,.033,.056,.261)
   }
   for(let j=0;j<5;j++)for(let t of [-1,1])part('iron',s*6.071,-1.13+j*.56,t*1.084,.065,.083,.25)
   for(let j=0;j<4;j++)part('white',s*4.96+.123*j,.92,s*1.307,.066,.27,.014)
   part('gold',s*6.088,.69,.66,.032,.35,.32)
   for(let u of [-5.72,5.72]){
    for(let v of [-1.17,1.17]){
     part('white',u,v,1.313*s,.34,.134,.028)
     for(let k of [-1,1])part('black',u+.092*k,v,1.335*s,.05,.12,.019)
    }
    for(let v of [-1.3,0,1.3])part('iron',u,v,1.33*s,.057,.056,.044)
   }
   // Stencilled bay number with split strokes on each corrugated side.
   let code=Math.floor((x+halfWidth)/10)+1
   for(let [digit,n] of [...String(code).padStart(2,'0')].entries()){
    let u=s*(-4.43+digit*.57)
    for(let j of [[0,.39,.39,.086],[.204,.2,.075,.33],[.204,-.2,.075,.33],[0,-.39,.39,.086],[-.204,-.2,.075,.33],[-.204,.2,.075,.33],[0,0,.39,.074]].entries()){
     if(!([63,6,91,79,102,109,125,7,127,111][+n]&(1<<j[0])))continue
     let [a,b,w,h]=j[1];part(0xc1b9a0,u+s*a,b+.19,s*1.31,w,h,.012)
    }
   }
   near=false
  }
  cargoFrame=null
 }
 for(let z of [54,65]){
  for(let a of [-.77,.77]){
   for(let [x,,w] of (z===54?slabs.slice(0,2):[[0,0,2*halfWidth-.5]])){
    B('beam',x,.082,z+a,w,.138,.136);B('white',x,.157,z+a,w,.036,.154)
   }
  }
  for(let x=1-halfWidth;x<halfWidth-.4;x+=.83)if(z!==54||Math.abs(x-38)>3.2)B('grate',x,.032,z,.27,.076,2.66)
 }
 for(let {x,z,profile} of cars){
  B('beam',x,1.01,z,14.91,.59,2.95);B('iron',x,1.36,z,15,.175,3.2)
  for(let side of [-1,1]){
   for(let k of [-6.6,-5.2,5.2,6.6]){
    let t=z+side*.81
    line('black',[x+k,.54,t-.18],[x+k,.54,t+.18],.44)
    line('iron',[x+k,.54,t-.23],[x+k,.54,t+.23],.26)
   }
   for(let u=-7;u<8;u++)B('iron',x+u,1,z+side*1.49,.091,.54,.08)
  }
  for(let u of [-5,0,5]){
   let X=x+u
   if(profile===0&&u===0)continue
   if(profile===1&&u===-5){
    for(let j=0;j<3;j++)for(let k=0;k<=2-j;k++){
     let Y=1.69+j*.44,Z=z-.53+k*.53+j*.265
     line('beam',[X-1.85,Y,Z],[X+1.85,Y,Z],.258)
     for(let s of [-1,1])line('iron',[X+s,Y,Z],[X+s*1.14,Y,Z],.278)
    }
    continue
   }
   for(let s of [-1,1]){
    B('beam',X+s*.95,1.64,z,.43,.4,2.58)
    B('iron',X+s*.97,1.87,z,.49,.086,2.62)
    let t=z+s*1.243
    const g=new T.RingGeometry(.41,1.33,48)
    emit(g,'iron',X,2.79,t,1,1,1,s<0?P:0)
    for(let i=0;i<11;i++)emit(new T.RingGeometry(.448+i*.078,.46+i*.078,lite?22:40),i%3?'black':'white',X,2.79,t+s*.01,1,1,1,s<0?P:0)
   }
   for(let r of [.41,1.33])emit(new T.CylinderGeometry(r,r,2.486,48,1,true),'iron',X,2.79,z,1,1,1,new T.Quaternion().setFromAxisAngle(V(1,0,0),P/2))
   for(let a of [-.8,.8])emit(new T.CylinderGeometry(1.345,1.345,.115,40,1,true),'beam',X,2.79,z+a,1,1,1,new T.Quaternion().setFromAxisAngle(V(1,0,0),P/2))
  }
 }
 for(let x of girders){
  for(let s of [-1,1]){
   let z=60+10*s
   B(0xf4ac33,x,16,z,42,1.95,1.53)
   B('grate',x,15.04,z,42.4,.14,1.72)
   // Built-up web, rolled flange, festoon rail and travelling power cable.
   // Flat seams don't contribute extra depth on the far side of the girder.
   for(let k=-20;k<=20;k+=2)B(0xce8d28,x+k,16,z,.086,2,1.68)
   for(const side of [-1,1]){
    const outer=z+side*.804
    B(0xf7bc54,x,16.94,outer,42.1,.106,.185)
    B(0x4d4640,x,15.19,outer,42.1,.116,.196)
    B('grate',x,15.33,outer,42.1,.054,.21)
    for(let k=-18;k<=18;k+=6){
     B(0xc68528,x+k,15.98,outer,.359,1.65,.154)
     if(!lite){
      near=true
      for(const h of [15.37,16.58,16.77])for(const a of [-.089,.089])
       line('iron',[x+k+a,h,outer+side*.074],[x+k+a,h,outer+side*.112],.031)
      near=false
     }
    }
    for(const k of [-19,19]){
     B(0x383834,x+k,15.95,outer,3.58,1.13,.10)
     for(let j=-2;j<=2;j++)
      B(0xffc455,x+k+j*.647,15.95,outer+side*.066,.314,1.04,.049,new T.Quaternion().setFromAxisAngle(V(0,0,1),-.412))
    }
   }
   for(let k=-19;k<17;k+=4){
    const bay=z+s*1.02
    B(0x373936,x+k,15.16,z+s*.87,.132,.253,.516)
    cable([x+k,15.14,bay],[x+k+4,15.14,bay],.47+.39*Math.cos(k*.15),.036)
   }
   B(0x373936,x+17,15.16,z+s*.87,.132,.253,.516)
   fence(x,17,z,41)
   for(let t of [-1,1]){
    let X=x+t*15
    line('gold',[X,10,z],[X-t*5,15,z],.37,.64)
    line('gold',[X,9,z],[X,15,z-s*6],.37,.64)
    for(const h of [2.1,9.53,14.62]){
     B(0x6a4b2e,X,h,z,1.18,.196,1.51)
     B(0xe4a03d,X,h+.114,z,1.23,.072,1.57)
    }
    for(const edge of [-1,1]){
     B(0xd79631,X+edge*.495,8.3,z+s*.718,.112,12.7,.094)
     B(0x3e3e38,X+edge*.557,8.53,z-.414,.062,13.03,.068)
    }
    for(let j=0;j<9;j++){
     B('iron',X+.59,2.3+j*.55,z,.12,.09,1.82)
     for(let u of [-1,1])if(!j)B('iron',X+.61,4.48,z+.85*u,.067,5.1,.065)
    }
    for(let i=-2;i<=2;i++)B('black',X+i*.42,1.05,z+1.29,.204,1.46,.026,new T.Quaternion().setFromAxisAngle(V(0,0,1),-.35))
    B('gold',X,1,z,2.34,1.7,2.56);B('black',X,.36,z,2.6,.7,2.84)
    if(s>0)B('gold',X,16,60,1.33,1.7,20)
   }
  }
  B('beam',x+5,17.8,60,4,1.3,22)
  for(let i of [-1,1])for(let j of [-1,1])line('black',[x+5+i,17.5,60+j*3],[x+5+i,10,60+j*3],.052)
  B('gold',x+5,9.87,60,3,.58,7)
  B('gold',x+10,13.84,70,3,2.32,2.6);B('glass',x+10,14.15,70,3.07,1.32,2.7)
  // Weather hood over the cab, laminated corner glass and a pivot floor.
  B('black',x+10,13.43,70,3.15,.112,2.79)
  B(0xe4a536,x+10,14.917,70,3.38,.154,2.97)
  B('iron',x+10,12.69,70,3.21,.155,2.83)
  for(let t of [-1,1]){
   B('black',x+10+t,14,70+t*1.389,.105,2.1,.12)
   for(const col of [-1.49,-.56,.56,1.49])B('iron',x+10+col,14.14,70+t*1.38,.078,1.39,.075)
   B('black',x+10+1.55*t,14.14,70,.108,1.41,.063)
   for(const end of [-1,1]){
    B(0x373938,x+5+t*1.27,9.79,60+end*3.23,.536,.715,.566)
    B('iron',x+5+t*1.27,10.11,60+end*3.03,.69,.136,.912)
   }
   B('grate',x+5+1.499*t,9.87,60,.082,.239,6.6)
  }
 }
 // Sawtooth north lights and lattice roof beams. Leave the access stair bay clear.
 for(let x=-60;x<60;x+=12)for(let z of [-25,0]){
  if(x===-24&&z===-25)continue
  let slope=new T.Quaternion().setFromAxisAngle(V(0,0,1),.221)
  B('panel',x+6,17.22,z+12.5,12.34,.26,25,slope)
  B('beam',x,15.91,z+12.5,.37,.46,25)
  for(let j=0;j<25;j+=1.25){
   B('iron',x+12,17.2,z+j,.15,2.73,.106)
   if(rand()>.25){
    let lit=rand()>.67
    B(lit?'light':'glass',x+12,17.2,z+j+.62,.062,2.35,1.19,0,lit?'window':'glass')
    B('iron',x+12,17.28,z+j+.62,.103,.052,1.192)
   }
  }
 }
 for(let z of [-25,25]){
  for(let i=-60;i<60;i+=1.2){
   B('iron',i,10.54,z,.081,2.72,.54)
   if(rand()>.13){
    let lit=rand()>.75
    B(lit?'light':'glass',i+.59,10.5,z,1.14,2.51,.086,0,lit?'window':'glass')
    B('iron',i+.59,10.57,z,1.17,.049,.147)
    B('iron',i+.59,10.5,z,.042,2.54,.137)
   }
  }
  truss(-59.91,14.6,z,119.82,1.8)
  for(let x=-60;x<60;x+=12){
   B('beam',x+6,16.68,z,12,1.4,.24)
   if((x%24)===0)B('gold',x+6,6.6,z,11.9,.28,.59)
  }
 }
 for(let x=-60;x<=60;x+=12)truss(x,13.5,-25,50,2.03,true)
 for(let z of [-6,6])truss(-59,5,z,118,.93)
 for(let x of [-24,-20])truss(x,16,-78,55,1.7,true)
 // Glazed control room on the north mezzanine.
 B('panel',-22,15.5,-20,20,.25,7.3)
 for(let x of [-29,-27,-25,-19,-17,-15]){
  B('iron',x,13.64,-23.38,.078,3.23,.118)
  B('glass',x-.91,13.66,-23.38,1.74,2.71,.048)
 }
 for(let x of [-29,-27,-25,-19,-17]){
  B('iron',x,14.29,-16.55,.079,2.27,.137)
  B('iron',x-.75,15.24,-16.55,1.51,.17,.17)
 }
 for(let x of [-30,-28,-26,-24,-20,-18,-16,-14]){
  B('grate',x,12.52,-22.61,1.89,1.04,1.01)
  B('panel',x,13.11,-22.57,1.95,.18,1.16,new T.Quaternion().setFromAxisAngle(V(1,0,0),.21))
  B('black',x,13.68,-22.93,1.57,.92,.19)
  B('glass',x,13.68,-22.81,1.39,.77,.068)
  for(let u=0;u<5;u++){
   B(u===0?'cyan':'light',x+.66-u*.19,13.25,-22.46,.107,.046,.113)
   B('iron',x+.46-u*.18,13.56,-22.765,.085,.14+u*.075,.055)
  }
 }
 for(let z of [-18.4,-22.2])B('light',-22,15.24,z,7.3,.1,.18)
 for(let x of [-36,7,38]){
  B('gold',x,11,0,1.24,1.17,46)
  for(let u of [-1,1])line('black',[x+u,11,0],[x+u,7,0],.063)
  cyl('beam',x,6,0,1.6,2.8,28,2.1)
  cyl('iron',x,7.37,0,2.17,.23)
 }
 for(let X of towers){
  B('iron',X,5.946,-52.58,3,.088,.22)
  let profile=[]
  for(let i=0;i<=30;i++){
   let y=7+i*1.72,r=11.83+.0069*(y-39)**2
   profile.push(new T.Vector2(r,y))
   if(i%2===0)emit(new T.CylinderGeometry(r+.14,r+.14,i===30?.58:.097,lite?48:96,1,true),'iron',X,y,-70,1,1,1)
  }
  let g=new T.LatheGeometry(profile,lite?48:96);for(let i=0;i<g.attributes.uv.count;i++){let uv=g.attributes.uv;uv.setXY(i,uv.getX(i)*26,uv.getY(i)*25)}
  emit(g,'crete',X,0,-70,1,1,1,0,'shell')
  for(let y of [5.68,6]){
   let ring=new T.RingGeometry(13.52,17.48,96)
   for(let i=0;i<ring.attributes.uv.count;i++){
    let u=ring.attributes.uv;u.setXY(i,u.getX(i)*14,u.getY(i)*14)
   }
   emit(ring,'grate',X,y,-70,1,1,1,new T.Quaternion().setFromAxisAngle(V(1,0,0),y===6?-P/2:P/2))
  }
  for(let r of [13.52,17.48])emit(new T.CylinderGeometry(r,r,.32,96,1,true),'beam',X,5.84,-70,1,1,1)
  for(let i=0;i<60;i++){
   let a=i*P/30,b=(i+1)*P/30
   for(let s of [-1,1])if(i%15>=3&&i%15<=12&&!(X===51&&i>=20&&i<=24))line('crete',[X+19.5*Math.cos(a),0,-70+19.5*Math.sin(a)],[X+18.86*Math.cos(a+s*.2),7,-70+18.86*Math.sin(a+s*.2)],.276,.56)
   let pos=(a,y,r)=>[X+r*Math.cos(a),y,-70+r*Math.sin(a)]
   line('gold',pos(a,7,13.8),pos(b,7,13.8),.04)
   line('gold',pos(a,6,13.8),pos(a,7,13.8),.04)
  }
  if(X===51){
   const pos=(i,h,r)=>[X+Math.cos(i*P/30)*r,h,-70+Math.sin(i*P/30)*r]
   for(let i=19;i<25;i++){
    for(let h of [3.96,6.8])line('beam',pos(i,h,19.06),pos(i+1,h,19.06),.174)
    for(let s of [-1,1])line('iron',pos(i,5.38+s*1.42,19.06),pos(i+1,5.38-s*1.42,19.06),.085)
    line('gold',pos(i,3.76,19.06),pos(i+.62,3.76,19.06),.054)
   }
   for(let i of [19,25])line('iron',pos(i,0,19.42),pos(i,7,18.86),.327)
  }
  smoke.push([X,59,-70,17])
 }
 for(let x of [-24,-20]){
  for(let z=-74;z<-25;z+=6){
   B('iron',x,18.52,z,.104,1.04,.13)
   B('black',x,18.16,z,.157,.152,3.25)
   B('white',x,18.63,z,.14,.052,.167)
  }
 }
 for(let [i,x] of stacks.entries()){
  let h=70-i*6
  cyl('brick',x,h/2,-91,3.42,h,40,1.93)
  for(let j=3;j<h;j+=3)cyl('iron',x,j,-91,3.56-1.49*j/h,.19,36)
  for(let y of [h-3,h-10])cyl('white',x,y,-91,2.38,3.5,36)
  for(let k=0;k<3;k++){
   let y=h-17*k-1.3,rad=2.29+.52*k
   cyl('iron',x,y,-91,rad+.41,.19,36)
   for(let j=0;j<16;j++){
    let a=j*P/8,b=a+P/8
    let pos=(t,z)=>[x+Math.sin(t)*(rad+.38),z,-91+Math.cos(t)*(rad+.38)]
    line('grate',pos(a,y),pos(a,y+1.08),.043)
    line('iron',pos(a,y+1.08),pos(b,y+1.08),.045)
   }
  }
  for(let s of [-1,1])line('iron',[x+.31*s,1,-87.4],[x+.31*s,h,-88.84],.062)
  for(let j=0;j<h-1;j+=.48)line('grate',[x-.31,j+1,-87.4-j*1.44/h],[x+.31,j+1,-87.4-j*1.44/h],.035)
  cyl('black',x,h,-91,2.2,.61,36)
  smoke.push([x,h,-91,5])
  if(!i){cyl('beacon',x,h+.85,-91,.47,1.15);glows.push([x,h+1.42,-89.43,0xff2405,10])}
 }
 for(let {x,z,w,d,h,type} of machines){
  if(type==='pallet'){
   // Two lidded shipping chests on a forklift skid with metal edge trim, locks and fabric tie-downs.
   const tint=[0x655f50,0x585d4b,0x594b41][Math.round(Math.abs(x+z))%3]
   for(let i=-1;i<=1;i++)B('beam',x+i*.92,.084,z,.18,.168,2.28)
   B('iron',x,.189,z,2.3,.076,2.3)
   for(let j=0;j<2;j++){
    const y=.704+j*.995
    B(tint,x,y,z,2.16,.925,2.16)
    B('grate',x,y+.414,z,2.25,.132,2.25)
    for(let s of [-1,1]){
     for(let t of [-1,1])B('iron',x+s*1.039,y,z+t*1.039,.174,.89,.174)
     near=true
     for(let k=-2;k<3;k++){
      B(0x75654e,x,y+k*.141,z+s*1.093,1.91,.126,.028)
      B(0x75654e,x+s*1.093,y+k*.141,z,.028,.126,1.91)
     }
     B('black',x,y+.01,z+s*1.119,.53,.16,.037)
     B('iron',x,y+.018,z+s*1.149,.337,.053,.048)
     near=false
    }
   }
   for(let s of [-1,1]){
    for(let t of [-1,1]){
     B('black',x+s*.706,1.2,z+t*1.126,.073,1.964,.035)
     B('iron',x+s*.706,.79,z+t*1.15,.124,.217,.056)
     B('black',x+t*1.126,1.2,z+s*.706,.035,1.964,.073)
    }
    B('black',x+s*.706,2.186,z,.073,.031,2.285)
    B('black',x,2.202,z+s*.706,2.285,.031,.073)
   }
   continue
  }
  if(type==='divider'){
   let long=w<d
   let f=(c,u,y,v,a,b,k)=>B(c,x+(long?v:u),y,z+(long?-u:v),a,b,k,long?Math.PI/2:0)
   f('crete',0,.265,0,4.15,.53,1.44)
   f('crete',0,1.39,0,4.11,1.77,.42)
   f('iron',0,2.28,0,4.15,.12,.53)
   for(let s of [-1,1]){
    f('beam',s*1.81,1.37,0,.165,1.83,.65)
    f('iron',0,.556,s*.395,3.91,.09,.23)
    f('black',0,1.829,s*.213,3.5,.212,.027)
    for(let j=-5;j<=5;j++)f('gold',j*.303,1.829,s*.233,.17,.19,.023)
    near=true
    for(let j=-2;j<=2;j++)for(let k of [.76,1.59,2.127])f('grate',j*.646,k,s*.214,.041,.041,.018)
    for(let t of [-1,1])for(let h of [.89,1.79]){
     f('iron',t*1.81,h,s*.332,.109,.109,.02)
     f('black',t*1.81,h,s*.352,.062,.062,.035)
    }
    near=false
   }
   continue
  }
  if(type==='bay'){
   if(w===2.25){
    B('crete',x,.17,z,w,.34,d)
    cyl('beam',x,1.58,z,1.025,2.48,20,1.025)
    for(let t of [.39,.64,1.95,2.7])cyl('iron',x,t,z,1.076,.096,24)
    cyl('iron',x,2.848,z,1.02,.28,24,.68)
    cyl('beam',x,3.105,z,.25,.26)
    line('gold',[x+.74,.03,z+.74],[x+.74,2.78,z+.74],.067)
    continue
   }
   let long=w<d,len=Math.max(w,d),width=Math.min(w,d)
   let f=(c,u,y,v,a,b,k)=>B(c,x+(long?v:u),y,z+(long?-u:v),a,b,k,long?Math.PI/2:0)
   let seed=Math.floor(Math.abs(x*17+z*41))
   let paint=[0x6c7668,0x93503c,0xb68339,0x54626a][seed%4]
   if(len>3&&h>1.65){near=true;bayHardware(f,len,width,h,seed,paint);near=false}
   f('crete',0,.24,0,len,.48,width)
   f(paint,0,h*.55,0,len-.27,h-.67,width-.16)
   f('iron',0,h-.14,0,len,.25,width)
   for(let s of [-1,1]){
    for(let t of [-1,1]){
     f('beam',s*(len/2-.11),h*.5,t*(width/2-.06),.19,h,.17)
     f('iron',s*len*.175,h*.53,t*(width/2-.06),.092,h-.45,.12)
     f('gold',s*(len/2-.13),h*.61,t*width*.5,.19,.257,.04)
    }
    f('black',0,h*.61,s*width*.48,len*.28,h*.35,.072)
    for(let j=0;j<7;j++)f('iron',0,h*(.47+j*.047),s*width*.496,len*.29,.048,.065)
    f('grate',s*len*.49,h*.56,0,.138,h-.71,width*.71)
    for(let j=-1;j<=1;j++)f('iron',s*len*.5,h*.53,j*.46,.077,h-.57,.047)
   }
   if(h>3)for(let j of [-1,1])cyl('black',x+j*.66,h,z,.39,.28,16)
   continue
  }
  if(type==='crate'){
   B('grate',x,.63,z,w,1.23,d)
   for(let s of [-1,1]){
    for(let u of [-1,1]){
     B('iron',x+s*w*.46,.67,z+u*d*.5,.137,1.35,.113)
     B('black',x+s*.69,.68,z+u*d*.5,.072,1.36,.063)
     if(u>0)B('iron',x+s*.69,1.332,z,.079,.034,d)
    }
    for(let j=0;j<=6;j++)B(0x75634e,x,.18+.157*j,z+s*d*.502,w-.34,.144,.025)
    B('grate',x,1.258,z+s*d*.51,w,.21,.094)
    B('black',x,.83,z+s*d*.52,.56,.24,.014)
    for(let j=-2;j<=2;j++)B('gold',x+.086*j,.83,z+s*d*.53,.044,.155,.03)
   }
   continue
  }
  if(type==='kiln'){
   kiln({x,z,B,cyl,line,detail:v=>{near=v},smoke});continue
  }
  if(type==='pylon'){
   B('crete',x,.48,z,5,.96,5)
   for(let k=0;k<9;k++){
    let y=1+k*3.7,r=2.4-.225*k
    for(let s of [-1,1])for(let t of [-1,1]){
     let p=[x+s*r,y,z+t*r]
     line('iron',p,[x+s*(r-.225),y+3.7,z+t*(r-.225)],.11,.18)
     line('iron',p,[x-s*(r-.225),y+3.7,z+t*(r-.225)],.063,.09)
     line('iron',p,[x+s*(r-.225),y+3.7,z-t*(r-.225)],.063,.09)
    }
   }
   for(let y of [23,28,33]){
    truss(x-6,y,z,12,1,false,'iron')
    for(let s of [-1,1]){
     let X=x+s*5.5
     line('white',[X,y,z],[X,y-2,z],.17)
     if(z===-59)cable([X,y-2,z],[X,y-2,-92],2.6,.052)
    }
   }
   continue
  }
  let crate=type==='crate',C=crate?'grate':0x536467
  B('crete',x,.14,z,w,.28,d)
  B(C,x,h*.42,z,w-.28,h*.74,d-.17)
  for(let s of [-1,1]){
   for(let j=0;j<Math.floor(w*4);j++)B(C,x-w/2+.18+.24*j,h*.43,z+s*d*.452,.076,h*.57,.34)
   B('iron',x+s*(w*.5-.076),h*.48,z,.136,h*.83,d)
  }
  B('grate',x,h*.85,z,w,h*.13,d+.03)
  if(type==='transformer'){
   for(let i=-2;i<=2;i++){
    // Bond all seven porcelain skirts to the lid and the cable clamp.
    // Formerly the first skirt started 10.6 cm above the transformer.
    cyl('iron',x+i,3.706,z,.193,.129,8,.14)
    cyl('white',x+i,4.182,z,.083,.952,8)
    for(let j=0;j<7;j++)cyl('white',x+i,3.82+j*.129,z,.177,.108,10,.092)
    cyl('beam',x+i,4.675,z,.085,.132,8)
    cable([x+i,4.7,z],[x+i,6.7,z+2.1],.36)
   }
   for(let s of [-1,1])B('iron',x+3*s,3.35,z+2.1,.18,6.7,.18)
   B('iron',x,6.68,z+2.1,6.2,.18,.17)
  }else if(!crate){
   for(let u of [-1,1])line('beam',[x+u,h*.67,z],[x+u,h+.45,z],.28)
   B('black',x,h+.42,z,2.42,.54,.56)
   smoke.push([x,h+.73,z,1.25])
  }
 }
 works({industry,B,line,cyl,cable,truss,emit,detail:v=>{near=v},smoke,glows})
 for(const s of [-1,1]){
  line('iron',[-55,9.09,5*s],[55,9.09,5*s],.066)
  for(let i=-54;i<=54;i+=12){
   const x=i===18?15.5:i
   line('iron',[x,9.09,6*s],[x,9.09,5*s],.062,.112)
  }
 }
 for(let {x,h,z,cyan,y,pole} of lamps){
  if(pole){
   line('iron',[x,y,z],[x,h,z],.088)
   cyl('black',x,y+.56,z,.188,1.12,10)
   line('iron',[x,h-.71,z],[x+.85,h,z],.07)
  }
  if(!pole&&h<0){
   for(let k of [-1,1])B('black',x+k*.414,(h-.42)/2,z,.043,-.42-h,.062)
   for(let k=-3;k<=3;k++)B('grate',x+k*.146,h-.153,z,.014,.021,.475)
  }
  if(!pole&&h===8.5)for(const s of [-1,1])line('black',[x+s*.38,h+.19,z],[x+s*.38,9.09,z],.027)
  if(!pole&&h===6.4){
   line('iron',[x,h+.15,z],[x,6.96,z],.072)
   line('iron',[x,6.96,z],[x,6.96,Math.sign(z)*25],.084)
  }
  let X=x+(pole?.85:0)
  B('black',X,h+.11,z,1.15,.25,.51)
  B(cyan?'cyan':'light',X,h-.07,z,1.02,.14,.445)
  glows.push([X,h-.18,z,cyan?0x54ffce:0xff922e,cyan?2.6:4.1])
 }
 // Out-of-bounds coastal infrastructure and power runs.
 for(let i=0;i<62;i++){
  let x=rand()*340-170,z=rand()*32-151,h=5+rand()*21
  B('panel',x,h/2,z,6+rand()*18,h,9)
  if(i%3===0){cyl('beam',x,h+5,z,1.3,13);cyl('white',x,h+9,z,1.34,1.3)}
 }
 // Both end poles are required. The last span used to stop in midair.
 for(let x of [-halfWidth-5,halfWidth+5])for(let z=-100;z<=100;z+=20){
  cyl('iron',x,9.12,z,.24,18.24,12,.173)
  const side=-Math.sign(x)
  for(let i=0;i<3;i++){
   const y=18-i,X=x+side*(i%2?-.69:.69)
   B('beam',(x+X)/2,y-.32,z,1,.133,.164)
   cyl('white',X,y-.151,z,.121,.226,8,.073)
   if(!lite)cyl('white',X,y-.111,z,.16,.072,10,.124)
   B('black',X,y-.022,z,.134,.124,.211)
   if(z<100)cable([X,y,z],[X,y,z+20],1.7,.054)
  }
 }
 for(let z of [-29,29]){
  for(let k=0;k<4;k++)line(k%2?'beam':'iron',[3-halfWidth,7+k*.56,z],[halfWidth-3,7+k*.56,z],.23)
 }
 near=true
 const reeds=[reed(.41,.9),reed(.92,-.86),reed(.17,-.35),reed(1.27,1.07)]
 const straw=[0xb1a466,0x8d8649,0x76753a,0xa48a55,0x9b914f]
 const scatter=rng(4629)
 for(let i=0;i<1360;i++){
  let x=(rand()*2-1)*(halfWidth-3),z=rand()*195-97
  if(Math.abs(x-38)<3||blocked(x,z,0,.23)||floor(x,z,0)!==0)continue
  const weed=i%3===0
  if(weed){
   // Most growth follows the expansion joints in the seven-metre paving.
   if(scatter()>.3)x=Math.round(x/3.5)*3.5
   else z=Math.round(z/3.5)*3.5
   if(blocked(x,z,0,.24)||floor(x,z,0)!==0)continue
   const span=.07+scatter()*.18,seed=scatter()*6.28,n=6+Math.round(scatter()*9)
   for(let j=0;j<n;j++){
    const a=seed+j*2.4,drift=.007+scatter()*.061,height=span*(.47+scatter()*.67)
    const blade=reeds[Math.floor(scatter()*reeds.length)]
    emit(blade,straw[Math.floor(scatter()*straw.length)],x+Math.sin(a)*drift,.0003,z+Math.cos(a)*drift,
     .008+scatter()*.011,height,height*(.56+scatter()*.57),a,'concrete')
   }
  }else if(scatter()>.44){
   const tint=[0x988673,0x746458,0x877559,0x9e9181][i%4]
   const t=rand()*P,xs=.03+rand()*.065,zs=.04+rand()*.112
   B(tint,x,.003,z,xs,.005,zs,t)
  }
 }
 for(let b of chunks.values()){
  let g=new T.BufferGeometry()
  g.setAttribute('position',b.pos.finish())
  g.setAttribute('normal',b.norm.finish())
  g.setAttribute('uv',b.uv.finish())
  g.setAttribute('color',b.col.finish())
  const Type=b.pos.length/3>65535?Uint32Array:Uint16Array
  const keep=b.idx.length
  if(b.trim)b.idx.indices(b.trim.finish(Type).array,0)
  g.setIndex(b.idx.finish(Type));g.computeBoundingSphere()
  let o=new T.Mesh(g,mats[b.kind])
  o.castShadow=!b.near&&!['bulb','floor','glass','window','ink'].includes(b.kind)
  o.receiveShadow=b.kind!=='bulb';o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false
  scene.add(o)
  if(b.near)surfaces.push(o)
  if(b.trim){
   ranges.push({o,keep,close:null})
   // The metal index buffer already ends with the bolts, thin rings and
   // short ribs. Drop that suffix only for a coarse directional shadow.
   if(!lite&&o.castShadow){
    let saved=Infinity
    o.onBeforeShadow=(_renderer,_object,_camera,shadow)=>{
     saved=g.drawRange.count
     if(shadow.isOrthographicCamera&&(shadow.right-shadow.left)>shadowResolution*.068)g.setDrawRange(0,keep)
    }
    o.onAfterShadow=()=>{g.setDrawRange(0,saved)}
   }
  }
  if(b.kind==='floor')floorMeshes.push(o)
  if(b.buried)subsurface.push(o)
  else if(b.near)o.userData.mirrorTrim=true
 }
 function cull(at,rescue){
  for(const entry of ranges){
   const {o,keep}=entry,g=o.geometry,s=g.boundingSphere
   // Different entry/exit radii prevent flicker while peeking near an LOD edge.
   const range=(rescue?9:lite?25:54)+(entry.close?3:0)
   const close=at.distanceToSquared(s.center)<(s.radius+range)**2
   if(close===entry.close)continue
   entry.close=close;o.visible=close||keep>0
   g.setDrawRange(0,close?g.index.count:keep)
  }
  trimOutsideMirror.length=0
  for(const o of surfaces){
   const s=o.geometry.boundingSphere,range=(rescue?6:lite?19:47)+s.radius+(o.visible?2:0)
   const d=at.distanceToSquared(s.center)
   o.visible=d<range*range
   if(!lite&&o.visible&&o.userData.mirrorTrim&&d>(s.radius+12)**2)trimOutsideMirror.push(o)
  }
 }
 return {surfaces,floorMeshes,maskGround,glows,smoke,cull}
}
