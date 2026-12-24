import * as T from 'three/webgpu'
import {campusPlan,deskSections,visibleCampusBatch,societies} from './campus.mjs'
import {campusMaterials,prints,random,deskOcclusion} from './campus-atlas.mjs'

const pi=Math.PI,half=pi/2,tau=pi*2,signs=[-1,1]
const clamp=x=>Math.max(0,Math.min(1,x))
const q=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const V=(x,y,z)=>new T.Vector3(x,y,z)
const ink=0x304544,cream=0xe6dfcd,paper=0xf9f5e9,aluminium=0xa8b3ae,rubber=0x353c3e,oak=0xbf8550
const uniforms=[0x496e72,0x5a7181,0x765844,0x8d573d]
const covers=[0x8c473f,0x43646c,0xe0c889,0x558381,0xcc8660,0x66688a,0x84a693,0xf1ead0]
class Batch{
 constructor(key,f,zone){
  this.key=key;this.f=f;this.zone=zone;this.n=0;this.i=0
  this.sizes={position:3,normal:3,color:3,uv:2}
  if(key==='stone'||key==='oak')this.sizes.uv1=2
 }
 reserve(count,indices){
  if(!this.position||this.n+count>this.position.length/3){
   const size=Math.max(this.n+count,this.n*2,384)
   for(const [attr,n] of Object.entries(this.sizes)){
    const next=new Float32Array(size*n)
    if(this[attr])next.set(this[attr])
    this[attr]=next
   }
  }
  if(!this.index||this.i+indices>this.index.length){
   const next=new Uint32Array(Math.max(this.i+indices,this.i*2,576))
   if(this.index)next.set(this.index)
   this.index=next
  }
 }
 finish(material){
  const g=new T.BufferGeometry()
  for(const [attr,k] of Object.entries(this.sizes)){
   g.setAttribute(attr,new T.BufferAttribute(this[attr].slice(0,this.n*k),k))
   this[attr]=null
  }
  const index=this.n<65536?Uint16Array.from(this.index.subarray(0,this.i)):this.index.slice(0,this.i)
  g.setIndex(new T.BufferAttribute(index,1));this.index=null;g.computeBoundingSphere()
  const m=new T.Mesh(g,material)
  m.name='campus/'+this.f+'/'+this.zone+'/'+this.key
  m.matrixAutoUpdate=false;m.matrixWorldAutoUpdate=false
  m.castShadow=this.zone!=='exterior'&&['oak','paint','stone'].includes(this.key)
  m.receiveShadow=this.zone!=='exterior'&&this.key!=='lamp'
  return m
 }
}
// Rolled edges with a short bevel at each face. The material grain stays
// continuous around the perimeter of the desk, seat and window ledge.
function rounded(w,h,d,r,quality){
 r=Math.min(w*.35,d*.35,r)
 const bevel=Math.min(h*.23,r*.41,.012),stride=quality===0?2:3,N=4*stride
 const pos=[],norm=[],index=[]
 for(let ring=0;ring<4;ring++)for(let j=0;j<N;j++){
  const corner=Math.floor(j/stride),a=corner*half+(j%stride)*half/(stride-1)
  const u=Math.cos(a),v=Math.sin(a),outer=ring===1||ring===2,k=outer?r:r-bevel
  const X=(corner===0||corner===3?1:-1)*(w/2-r),Z=(corner<2?1:-1)*(d/2-r)
  pos.push((X+k*u)/w,(ring<2?-1:1)*(.5-(outer?bevel/h:0)),(Z+k*v)/d)
  norm.push(outer?u*w:0,outer?0:ring<2?-h:h,outer?v*d:0)
  if(ring<3){
   const i=ring*N+j,p=ring*N+(j+1)%N
   index.push(i,i+N,p,p,i+N,p+N)
  }
 }
 for(let j=1;j<N-1;j++)index.push(0,j,j+1,3*N,3*N+j+1,3*N+j)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
 g.setIndex(index)
 return g
}

// A continuous plaster study, with a shaped cranium, orbits, cheek and jaw
// planes, a carved cap of hair and a truncated drapery base. Positions are
// local to the plinth. The same mesh is used for the two graphite studies.
function plasterStudy(level){
 const parts=[]
 const fall=(v,w)=>Math.exp(-(v*v)/(w*w))
 function slice(rows,t){
  const f=clamp(t)*(rows.length-1),i=Math.min(rows.length-2,Math.floor(f)),a=f-i
  return rows[0].map((_,j)=>{
   const p=rows[Math.max(0,i-1)][j],r=rows[i][j],s=rows[i+1][j],u=rows[Math.min(rows.length-1,i+2)][j]
   return r+.5*a*(s-p+a*(2*p-5*r+4*s-u+a*(3*r-3*s+u-p)))
  })
 }
 function shape(n,h,fn){
  const g=new T.SphereGeometry(.5,n,h),p=g.attributes.position,k=new Float32Array(p.count)
  for(let j=0;j<=h;j++)for(let i=0;i<=n;i++){
   const a=tau*i/n,t=1-j/h,at=j*(n+1)+i
   const [x,y,z,occlusion]=fn(t,-Math.cos(a),Math.sin(a),a)
   p.setXYZ(at,x,y,z);k[at]=occlusion
  }
  g.computeVertexNormals()
  g.setAttribute('tone',new T.BufferAttribute(k,1))
  parts.push(g)
 }
 const contour=[
  [0,0,.54],[.393,.426,.414],[.565,.573,.289],[.69,.683,.188],[.785,.764,.125],
  [.841,.805,.087],[.876,.855,.043],[.928,.899,.015],[.978,.921,0],[.998,.953,-.008],
  [.97,.976,-.021],[.956,.99,-.019],[.971,1,-.016],[.968,.996,-.028],[.94,.985,-.047],
  [.913,.96,-.051],[.858,.919,-.053],[.779,.823,-.049],[.669,.688,-.05],[.47,.481,-.054],[0,0,-.057]
 ]
 const theta=-.28,c=Math.cos(theta),s=Math.sin(theta)
 const rotate=(x,y,z,k)=>[x*c+z*s,y,z*c-x*s,k]
 shape(level?118:76,level?94:62,(t,u,v,a)=>{
  const [width,depth,center]=slice(contour,t)
  let x=center+u*depth,y=t*2-1,z=v*width,k=.96
  const ax=Math.abs(z),gate=clamp(3*u)
  if(u>0){
   const dx=ax-.402,eye=dx/.229
   const brow=.16+.048*fall(dx-.034,.183)
   const almond=clamp(1-eye*eye),lid=.022+.059*almond+.04*dx
   const socket=fall(y-.047,.132)*fall(dx,.237)
   const mouth=-.508+.016*fall(ax-.084,.069)-.012*fall(ax,.06)
   const lip=fall(ax,.227),crease=fall(y-mouth,.016)*lip
   const nostril=fall(y+.299,.032)*fall(ax-.099,.041)
   let form=.154*fall(y-brow,.077)*fall(dx,.298)-.142*socket
   form+=.084*fall(y-lid,.024)*fall(dx,.222)+.058*almond*fall(y-.001,.048)
   form-=.023*fall(y-lid-.041,.021)*fall(dx,.207)
   form+=.068*fall(y+.051,.043)*fall(dx,.191)
   form+=.122*fall(y+.132,.168)*fall(ax-.55,.205)-.058*fall(y+.359,.127)*fall(ax-.628,.174)
   form+=.052*fall(y-.135,.149)*fall(ax,.127)+.184*fall(y+.101,.248)*fall(ax,.104)
   form+=.173*fall(y+.228,.107)*fall(ax,.128)+.105*fall(y+.262,.058)*fall(ax-.116,.081)
   form-=.073*nostril+.055*fall(y+.353,.042)*fall(ax,.161)
   form+=.074*fall(y+.426,.192)*fall(ax,.347)+.036*fall(y+.384,.069)*fall(ax-.044,.033)
   form+=.099*fall(y-mouth-.047,.043)*lip+.097*fall(y-mouth+.051,.042)*lip-.059*crease
   form-=.081*fall(y+.628,.047)*fall(ax,.215)
   form+=.154*fall(y+.782,.133)*fall(ax,.321)
   x+=form*gate
   k-=gate*(.28*socket+.28*fall(y-lid-.037,.022)*fall(dx,.247)+.42*nostril+.4*crease+.114*fall(y+.635,.063)*lip)
  }
  const threshold=.54-.17*ax**3-.68*clamp(.56-u)+.032*Math.sin(4.2*z-.33)
  const mask=clamp((y-threshold+.041)/.104)*clamp((1-y)*17)
  const locks=7*a+1.6*Math.sin(13*y+2*z)+5.1*y
  const groove=(.5+.5*Math.sin(2*locks))**3
  const mass=mask*(.152+.041*Math.cos(locks)-.039*groove+.024*Math.sin(2.9*a+16*y))
  x+=mass*u;z+=mass*v;y+=mask*(.038-.027*groove)+.081*clamp((y-.56)*2.27)**2
  k-=mask*(.1+.17*groove)
  k+=.154*v*width-.14*fall(y+.843,.176)
  return rotate(.205*x,.604+.254*y,.169*z,Math.max(.26,k))
 })
 for(const sign of signs)shape(18,14,(t,u,v)=>{
  const y=t*2-1,r=Math.sqrt(Math.max(0,1-y*y)),a=u*r
  const hollow=fall(y,.62)*fall(a-.12,.57)*clamp(v*sign)
  const helix=fall(y*y+a*a-.576,.165)*clamp(v*sign)
  return rotate(.007+a*.041*(1+.27*y)-.01*y,.57+.072*y,sign*(.163-.021*hollow+.011*helix)+v*.029*r,.89-.45*hollow+.13*helix)
 })
 const chest=[[0,0],[.226,.148],[.289,.165],[.302,.167],[.278,.157],[.193,.136],[.129,.118],[.114,.119],[.118,.127],[.115,.137],[.08,.1],[0,0]]
 shape(52,31,(t,u,v,a)=>{
  const [w,d]=slice(chest,t),velvet=clamp((.625-t)*4)
  const folds=Math.sin(a*11+t*24+.41*Math.sin(a*4))+Math.sin(a*8-t*12)*.54
  const r=1+.052*velvet*folds
  const y=.067+.505*t+.088*w*velvet*v
  return [u*d*r-.023,y,v*w*r,.85+.103*velvet*folds+.157*v-.31*clamp((y-.27)*7)-.28*clamp((.166-y)*10)]
 })
 return parts
}

export function buildCampus(scene,{level=2,cam,materials}={}){
 const plan=campusPlan(),cast=plasterStudy(level),mats=materials||campusMaterials(level,plan,cast)
 const chart=deskOcclusion(level,mats.oak)
 let receiver=null
 const receive=(surface,draw)=>{
  receiver=surface
  draw()
  receiver=null
 }
 const rand=random(172036),cache=new Map(),tints=new Map(),batches=new Map(),groups=[]
 const cube=new T.BoxGeometry(),flat=new T.PlaneGeometry(1,1),rod=new T.CylinderGeometry(.5,.5,1,level?8:6)
 const sphere=new T.SphereGeometry(.5,level?10:8,level?7:5),up=V(0,1,0),rotation=new T.Quaternion(),orient=new T.Quaternion()
 const point=V(),normal=V(),axis=V()
 let floor=0,zone='structure'
 function emit(g,key,tint,x,y,z,w,h,d,turn=0,art){
  const group=key==='stone'||key==='lamp'||key==='glass'?'structure':zone
  const token=group+'|'+floor+'|'+key+(group==='exterior'?Math.sign(z):'')
  let b=batches.get(token)
  if(!b){b=new Batch(key,floor,group);batches.set(token,b)}
  if(!tints.has(tint))tints.set(tint,new T.Color(tint))
  const color=tints.get(tint),a=g.attributes.position,n=g.attributes.normal,index=g.index.array
  const base=b.n
  b.reserve(a.count,index.length)
  const rot=turn?(typeof turn==='number'?rotation.setFromAxisAngle(up,turn):turn):null
  const du=(x*.27+y*.41+z*.31)%1,dv=(z*.47+x*.49)%1
  const scale=key==='oak'?.62:.81
  for(let i=0;i<a.count;i++){
   point.set(a.getX(i)*w,a.getY(i)*h,a.getZ(i)*d)
   normal.set(n.getX(i)/w,n.getY(i)/h,n.getZ(i)/d).normalize()
   const top=Math.abs(normal.y)>.6,side=Math.abs(normal.x)>.6
   const upright=key==='oak'&&!top&&h>(side?d:w)
   const U=upright?point.y:(top&&d>w||side)?point.z:point.x
   const V=upright?(side?point.z:point.x):top?(d>w?point.x:point.z):point.y
   if(rot){point.applyQuaternion(rot);normal.applyQuaternion(rot)}
   const X=x+point.x,Y=y+point.y,Z=z+point.z,s=b.n*3,t=b.n*2
   b.position[s]=X;b.position[s+1]=Y;b.position[s+2]=Z
   b.normal[s]=normal.x;b.normal[s+1]=normal.y;b.normal[s+2]=normal.z
   const local=Y-floor*4
   const window=clamp((Math.abs(Z)-2)*.123)
   const ceiling=normal.y<-.65&&(local>3||local<-.16)
   const nearFloor=ceiling?1:.66+.34*clamp(local/.92)
   const ambient=.70+.32*window+.063*clamp((local-1)*.7)
   const shade=(key==='lamp'?3.25:zone==='exterior'?1.06:key==='stone'?1.06:
    (normal.y<-.65?(ceiling?1.02:.77):1)*nearFloor*ambient)*(g.attributes.tone?.getX(i)??1)
   const warm=zone!=='exterior'&&key!=='lamp'?1-window:0
   b.color[s]=color.r*shade*(1+.096*warm);b.color[s+1]=color.g*shade;b.color[s+2]=color.b*shade*(1-.086*warm)
   if(key==='foliage'){
    b.uv[t]=g.attributes.uv.getX(i);b.uv[t+1]=g.attributes.uv.getY(i)
   }else if(art){
    b.uv[t]=art.u+g.attributes.uv.getX(i)*art.du;b.uv[t+1]=art.v+g.attributes.uv.getY(i)*art.dv
   }else if(key==='stone'){
    // Give the slab reveals non-degenerate tangent coordinates as well.
    b.uv[t]=(side?Z:X)/2.56;b.uv[t+1]=(top?-Z:Y)/2.56
    b.uv1[t]=(X+26)/52;b.uv1[t+1]=(Z+11+22*floor)/88
   }else{
    b.uv[t]=U*scale+du;b.uv[t+1]=V*scale+dv
    if(key==='oak'){
     b.uv1[t]=receiver?X*receiver.sx+receiver.offsetU:.03125
     b.uv1[t+1]=receiver?Z*receiver.sz+receiver.offsetV:.05
    }
   }
   b.n++
  }
  for(let i=0;i<index.length;i++)b.index[b.i++]=base+index[i]
 }
 const box=(c,x,y,z,w,h,d,rot=0,key='paint')=>emit(cube,key,c,x,y,z,w,h,d,rot)
 const wood=(c,x,y,z,w,h,d,rot=0)=>box(c,x,y,z,w,h,d,rot,'oak')
 const glow=(c,x,y,z,w,h,d,rot=0)=>box(c,x,y,z,w,h,d,rot,'lamp')
 function trim(c,x,y,z,w,h,d,r=.027,rot=0,key='oak'){
  const id=[w,h,d,r].join('/')
  if(!cache.has(id))cache.set(id,rounded(w,h,d,r,level))
  emit(cache.get(id),key,c,x,y,z,w,h,d,rot)
 }
 function picture(id,x,y,z,w,h,rot=0,tint=0xffffff){
  if(!prints[id])throw Error('Missing campus illustration '+id)
  emit(flat,'art',tint,x,y,z,w,h,1,rot,prints[id])
 }
 function line(c,a,b,r,square=false,key='paint'){
  axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
  const length=axis.length()
  if(length<.0001)return
  orient.setFromUnitVectors(up,axis.normalize())
  emit(square?cube:rod,key,c,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,2*r,length,2*r,orient)
 }
 function cyl(c,x,y,z,r,h,n=16,top=1,rot=0,key='paint'){
  const id='c/'+n+'/'+top
  if(!cache.has(id))cache.set(id,new T.CylinderGeometry(.5*top,.5,1,n))
  emit(cache.get(id),key,c,x,y,z,2*r,h,2*r,rot)
 }
 const ball=(c,x,y,z,w,h,d,rot=0)=>emit(sphere,'paint',c,x,y,z,w,h,d,rot)
 const pick=()=>covers[Math.floor(rand()*covers.length)]
 function hang(id,x,y,z,w,h,angle=0,frame=0x755542,mat=0xe7e0cc){
  const u=Math.sin(angle),v=Math.cos(angle)
  wood(frame,x,y,z,w+.144,h+.144,.07,angle)
  box(mat,x+u*.039,y,z+v*.039,w+.092,h+.092,.021,angle)
  picture(id,x+u*.052,y,z+v*.052,w,h,angle)
 }
 function potted(x,y,z,s){
  cyl(0x8a6148,x,y+.195*s,z,.189*s,.39*s,14,1.27)
  cyl(0xbf9570,x,y+.38*s,z,.259*s,.058*s,14)
  cyl(0x453428,x,y+.413*s,z,.224*s,.023*s,14)
  plant(x,y+.42*s,z,s)
 }
 // Bent leaves with a light central vein and a darker underside use
 // fewer triangles than the flattened spheres that used to fill the pots.
 const blade=(()=>{
  const g=new T.BufferGeometry(),pos=[],tone=[],idx=[]
  const cols=[-1,-.052,0,.052,1],n=level?6:4
  for(let face=0;face<2;face++){
   const off=pos.length/3
   for(let i=0;i<=n;i++){
    const v=i/n,w=.004+.088*Math.pow(Math.sin(pi*v),.76)*(1.12-.33*v)
    for(const u of cols){
     const x=w*u+.024*v*v
     const y=.212*v-.376*v*v-.042*Math.abs(u)*w/.088+.012*u*Math.sin(v*pi*3)
     pos.push(x,y,.47*v)
     tone.push((face?.77:1)*(.77+.27*v)*(u===0?1.76:Math.abs(u)===1?.86:1))
    }
   }
   for(let i=0;i<n;i++)for(let j=0;j<4;j++){
    const a=off+5*i+j
    if(face)idx.push(a,a+1,a+5,a+1,a+6,a+5)
    else idx.push(a,a+5,a+1,a+1,a+5,a+6)
   }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('tone',new T.Float32BufferAttribute(tone,1))
  g.setIndex(idx);g.computeVertexNormals()
  return g
 })()
 function plant(x,y,z,s){
  for(let j=0;j<12;j++){
   const a=tau*(j*.382+rand()*.051),h=(.41+rand()*.7)*s,k=(.23+rand()*.23)*s
   const X=x+k*.58*Math.sin(a),Z=z+k*.58*Math.cos(a),end=y+h
   line(0x495c35,[x,y,z],[X,end,Z],.009*s)
   emit(blade,'paint',[0x57753b,0x63854a,0x48704c,0x7d9655][j%4],X,end,Z,s,s,s,q(.19+rand()*.39,a,.33*Math.sin(j*2.17)))
  }
 }
 // Structural shell. Each continuous floor has exactly one top face.
 function lining(x,y,z,w,h,d,axis=false){
  const base=[0xcdb9a8,0x9ebec2,0xb7c1a7,0xdfb596][floor]??0xbebba9
  box(0xe9e6d9,x,y,z,w,h,d)
  const a=y-h/2,side=axis?.037:0,end=axis?0:.037
  // Wrap the reveals around each end. Flush end faces used to overlap
  // on the exposed stair spine when viewed from the corridor.
  box(base,x,a+.575,z,w+side+.008,1.15,d+end+.008)
  box(0x6c756c,x,a+.064,z,w+side*2+.021,.128,d+end*2+.021)
  wood(0x9e7e5e,x,a+1.159,z,w+side*2+.019,.056,d+end*2+.019)
 }
 for(const p of plan.parts){
  const {x,y,z,w,h,d,kind}=p
  floor=Math.max(0,Math.min(3,kind==='floor'?Math.round(y/4):Math.floor(y/4)))
  const Y=floor*4
  if(kind==='floor'){
   // A separate soffit permits different ceiling and walking finishes.
   box(0xdbe1ec,x,y-.022,z,w,.236,d)
   if(y<15)box(0xd5c8ae,x,y+.118,z,w,.044,d,0,'stone')
   else box(0xd6d1c7,x,y+.118,z,w,.044,d)
  }else if(kind==='outsideGlass'||kind==='clerestory'){
   box(kind==='outsideGlass'?0xb2cfd2:0x94b5af,x,y,z,w,h,d,0,'glass')
  }else if(kind==='sill'||kind==='header'){
   box(kind==='header'?0xeae6d7:0xc8c4b1,x,y,z,w,h,d)
   if(kind==='sill'){
    box(0x7f8374,x,Y+.055,z,w,.11,d+.045)
    trim(0xd1c7af,x,Y+.845,z,w,.061,d+.116,.018,0,'paint')
   }
  }else if(kind==='corridorWall'||kind==='roomWall'||kind==='stairSide'||kind==='endWall'||kind==='spine'){
   lining(x,y,z,w,h,d,kind!=='corridorWall')
  }else if(kind==='sideLintel'||kind==='lintel'||kind==='stairSpandrel')box(cream,x,y,z,w,h,d)
  else if(kind==='landing'){
   box(0xdbe1ec,x,y-.022,z,w,.236,d)
   box(0xd5c8ae,x,y+.118,z,w,.044,d,0,'stone')
   for(const offset of [-.12,.12])box(0x927753,x,y+.142,z+d/2-.42+offset,w,.004,.082)
  }else if(kind==='tread'){
   box(0xbab8ab,x,y,z,w,h,d)
   // The rounded strip projects above the step. Coplanar tops flicker
   // on oblique views from the opposite half-landing.
   trim(0x998e7a,x,y+.087,z-.156*p.dir,w-.012,.034,.059,.008,0,'paint')
   for(let j=0;j<2;j++)box(0x565e5c,x,y+.1015,z-p.dir*(.092-j*.046),w-.07,.003,.019)
  }else if(kind==='store'){
   box(0xd1cab8,x,y,z,w,h,d)
   box(0x48646a,x,1.152,z+.158,1.78,2.304,.087)
   for(let i=0;i<8;i++)box(0x758987,x,.36+i*.093,z+.211,1.412,.041,.053)
   box(aluminium,x+.69,1.159,z+.242,.034,.274,.091)
   picture('plan',x,1.819,z+.206,.54,.49)
  }else if(kind==='guard'){
   const axis=p.along,len=axis?d:w,n=Math.ceil(len/.98)
   for(let i=0;i<=n;i++){
    const offset=(i/n-.5)*(len-.066),X=x+(axis?0:offset),Z=z+(axis?offset:0)
    box(0x435754,X,Y+.66,Z,.053,1.32,.053)
    box(0x384543,X,Y+.049,Z,.104,.098,.104)
   }
   for(let a of [.137,.728,1.321]){
    const top=a>1
    box(top?0x936947:aluminium,x,Y+a,z,axis?.096:w,.074,axis?d:.096,0,top?'oak':'paint')
   }
   box(0x80aaa6,x,Y+.722,z,axis?.01:w,1.125,axis?d:.01,0,'glass')
  }
 }
 for(const {x,z,y,dir,w} of plan.stairs){
  floor=Math.floor(y/4)
  const point=(t,k)=>[x,y+k+2*t,z+3.6*dir*t]
  box(0xd1c8b6,x,y+.883,z+dir*1.8,w-.02,.188,4.055,q(-dir*Math.atan2(2,3.6)))
  for(let sign of signs){
   const p0=point(0,.962),p1=point(1,.962),X=x+sign*(w/2-.117)
   p0[0]=p1[0]=X
   line(0x865939,p0,p1,.046,false,'oak')
   for(let t of [.035,.465,.96]){
    const p=point(t,.949),end=X+.122*sign
    line(aluminium,[X,p[1],p[2]],[X,p[1]-.115,p[2]],.019)
    line(aluminium,[X,p[1]-.115,p[2]],[end,p[1]-.115,p[2]],.019)
    line(ink,[end-.025*sign,p[1]-.115,p[2]],[end,p[1]-.115,p[2]],.058)
   }
   for(const p of [p0,p1])ball(0x80593c,...p,.091,.091,.091)
  }
 }
 for(floor=0;floor<4;floor++){
  const Y=floor*4
  for(const s of signs){
   // Deep window reveals, continuous sliding tracks and operable latches.
   const Z=s*10.873
   for(let [l,r] of [[-25.76,-18],[-18,-6],[-6,6],[6,18],[18,25.76]]){
    const n=r-l<9?5:8,L=r-l,X=(l+r)/2
    for(let y of [.93,2.58,3.162])box(0x80938f,X,Y+y,Z,L,.064,.159)
    box(0x59625e,X,Y+.99,Z-s*.074,L,.018,.045)
    for(let j=0;j<n;j++){
     const xx=l+(j+.5)*L/n,b=l+L*j/n
     box(0x667a79,b,Y+2.04,Z,.091,2.332,.142)
     if(j%2===0){
      box(0x92a19c,xx,Y+1.744,Z-.037*s,.045,1.571,.097)
      box(0x404945,xx+.051,Y+1.48,Z-.114*s,.038,.235,.058)
     }
    }
    box(0x647a79,r-.034,Y+2.04,Z,.068,2.332,.142)
    if(s>0){
     line(0x8b948c,[l,Y+3.36,Z-.338],[r,Y+3.36,Z-.338],.032)
     // The blinds stack in a shallow valance, leaving most glazing open.
     for(let j=0;j<4;j++)box(0xcbb993,X,Y+3.25-.059*j,Z-.27,L-.076,.024,.189,q(.28,0,0))
     for(let X of [l+.17,r-.17])line(0xaca99a,[X,Y+3.35,Z-.31],[X,Y+2.45,Z-.31],.012)
    }
   }
   for(let b of [-18,-6,6,18])box(0xd5d1be,b,Y+2.027,Z,.268,2.343,.344)
   // The return stairs have wall-mounted floor identification at each turn.
   const X=18.14*s
   hang('floor'+floor,X-.161*s,Y+1.963,-5.61,1.53,.976,-s*half,ink,cream)
   hang('floor'+floor,X+.161*s,Y+2.49,-4.56,1.23,.791,s*half,ink,cream)
   hang('name'+(20+(s>0?1:0)),s*25.68,Y+2.37,-1.55,2.016,.51,-s*half,ink,cream)
   if(floor<3){
    box(0x4f6663,22*s,Y+3.716,-10.704,7.47,.27,.163)
    hang('floor'+(floor+1),22*s,Y+3.63,-10.564,1.24,.795,0,ink,paper)
   }
   for(let X of [s*7.236,s*17.85]){
    box(cream,X,Y+1.86,-3.706,.32,3.72,.238)
    box(0x7a8076,X,Y+.108,-3.706,.368,.216,.298)
   }
   box(0xd1cabb,s*12.64,Y+3.57,-3.66,10.49,.302,.44)
  }
  for(const x of [-18,-6,6,18]){
   for(const s of signs)wood(0x937054,x,Y+1.35,9.79+.943*s,.318,2.7,.074)
   wood(0x866046,x,Y+2.706,9.79,.316,.101,1.93)
  }
  // Side keys in the terrazzo and a warm inlay along the main passage.
  for(let z of [-3.01,.37,-9.06]){
   const w=z<-8?35.74:51.5
   for(let s of signs)box(0x826d52,0,Y+.002,z+s*.083,w,.004,.036)
  }
  for(let x of [-18,-6,6,18])for(let z of [-1.33,5.86]){
   box(0xddd8cb,x,Y+3.605,z,.274,.226,z>0?9.63:4.52)
   if(z>0)box(0xb7b5aa,x,Y+3.487,z,.286,.034,9.63)
  }
 }
 floor=3
 // Long glazed lantern above the central gallery.
 box(0xa2becb,0,15.88,-6.08,14.56,.049,4.96,0,'glass')
 for(let j=-5;j<=5;j++)box(ink,j*1.398,15.77,-6.08,.127,.253,4.95)
 for(let z of [-8.497,-6.08,-3.66])box(aluminium,0,15.73,z,14.54,.113,.114)
 function tubeLight(x,y,z,along=false){
  const w=along?.344:1.568,d=along?1.568:.344
  box(0x98a29e,x,y+3.417,z,w,.142,d)
  for(let s of signs){
   box(0xebe6d4,x+(along?0:s*.57),y+3.589,z+(along?s*.57:0),.025,.262,.025)
   glow(0xf7ffe8,x+(along?s*.083:0),y+3.34,z+(along?0:s*.083),along?.087:1.48,.036,along?1.48:.087)
   box(0x727e7d,x+(along?0:s*.762),y+3.391,z+(along?s*.762:0),along?.348:.048,.159,along?.048:.348)
  }
 }
 for(let [i,r] of plan.rooms.entries()){
  floor=r.f
  const {x,y,width,name,kind,doors}=r
  const label='name'+i
  // Porcelain enamel door and projecting blade signs are readable from
  // both approaches. The door recess is outside the collision opening.
  for(let [j,X] of doors.entries()){
   for(let s of signs)wood(0x8c6044,X+s*.971,y+1.36,1.08,.073,2.72,.323)
   wood(0x754d36,X,y+2.695,1.08,2.17,.096,.324)
   const side=j?-1:1,leaf=X+side*1.886
   wood(0xae8256,leaf,y+1.321,1.25,1.719,2.62,.099)
   box(0x465554,leaf,y+1.894,1.305,1.445,1.018,.026)
   box(0x9ab2a6,leaf,y+1.895,1.321,1.354,.953,.012)
   box(0x7b623d,leaf,y+.283,1.313,1.668,.312,.028)
   box(ink,leaf-side*.681,y+1.12,1.336,.066,.267,.071)
   if(j===0){
    box(0x717b72,X,y+2.967,.922,1.549,.465,.079)
    picture(label,X,y+2.967,.876,1.494,.413,pi)
   }
  }
  const blade=x+width*.5-.34
  box(aluminium,blade,y+2.625,.293,.074,.388,1.258)
  for(let s of signs)picture(label,blade+s*.042,y+2.625,.293,1.228,.351,s*half)
  for(let s of signs)line(ink,[blade,y+2.812,.293+s*.476],[blade,y+3.72,.293+s*.476],.016)
  for(let j=-2;j<=2;j++)box(0x72847c,x+j*width*.192,y+3.014,1.08,.045,.597,.179)
  wood(0x7f634d,x,y+2.714,1.08,width,.091,.311)
  if(kind!=='office'){
   hang(kind==='studio'?'studio'+(r.series-9):'class'+r.series,x,y+1.895,.914,2.38,1.19,pi,ink)
   for(const X of [x-3.33,x,x+3.33])for(const Z of [3.1,5.67,8.57])tubeLight(X,y,Z,true)
  }else for(const X of [x-1.8,x+1.8])for(const Z of [3.9,7.34])tubeLight(X,y,Z)
 }
 for(let f=0;f<4;f++){
  floor=f
  for(let x=-24;x<=24;x+=4)tubeLight(x,4*f,-1.423)
  for(let x of [-16,-12,-8,8,12,16])tubeLight(x,4*f,-9.46)
 }
 function book(x,y,z,w,d,angle,open=false,surface){
  const h=.016+.029*rand(),cover=Math.floor(rand()*covers.length),shade=covers[cover]
  surface?.stamp(x,z,w,d,angle,.038,.8)
  box(shade,x,y+h*.5,z,w,h,d,angle)
  box(paper,x,y+.48*h,z,w+.003,h*.748,d-.007,angle)
  if(open)picture('notebook',x,y+h+.001,z,w*.97,d*.97,q(-half,angle,0))
  else{
   picture('cover'+cover,x,y+h+.0011,z,w*.99,d*.995,q(-half,angle,0))
   const u=-w*.478
   box(shade,x+u*Math.cos(angle),y+h*.496,z-u*Math.sin(angle),w*.057,h*1.034,d*1.003,angle)
  }
  return y+h
 }
 function cup(x,y,z,surface){
  surface?.stamp(x,z,.112,.112,0,.045,.78,true)
  cyl(0x84512f,x,y+.071,z,.056,.142,14,1.22)
  cyl(0x46322b,x,y+.142,z,.061,.0025,14)
  cyl(0xbc9364,x,y+.017,z,.058,.011,14)
  for(let j=0;j<5;j++){
   const X=x+rand()*.093-.046,Z=z+rand()*.093-.046
   const tip=[X+(X-x)*.87,y+.174+rand()*.136,Z+(Z-z)*.87]
   line(pick(),[X,y+.119,Z],tip,.007)
   if(floor===3)ball(0x5b412f,...tip,.018,.054,.018)
   else line(j%2?0xe6bd73:ink,tip,[tip[0],tip[1]+.015,tip[2]],.005)
  }
 }
 function desktop(x,y,z,sign,surface){
  if(rand()<.35)return
  const X=x-.284+.075*(rand()-.5),Z=z+sign*.351,A=half+rand()*.436-.218
  let Y=y+.772,count=1+Math.floor(rand()**2*3)
  for(let i=0;i<count;i++)Y=book(X,Y,Z,.266-i*.011,.352-i*.01,A+rand()*.212-.106,i===count-1&&rand()<.39,i?null:surface)
  if(rand()>.48)line(pick(),[X-.125,Y+.005,Z+.11],[X+.086,Y+.005,Z+.147],.006)
 }
 function schoolDesk(x,y,z,f){
  const surface=chart(x-.276,z,.58,1.42)
  for(let [j,[u,v,t,a,b,c]] of deskSections.entries()){
   const X=x+u,Y=y+v,Z=z+t
   if(j===0)receive(surface,()=>trim(0xc89763,X,Y,Z,a,b,c,.036))
   else if(j===1){
    box(societies[3*f+1+Math.round(x/12)][3],X,Y,Z,a,b,c)
    for(let s of signs)box(0x283a36,X+a/2+.002,Y,Z+s*.341,.015,.096,.588)
   }else if(b>.5){
    box(0x697974,X,Y,Z,a,b,c)
    box(rubber,X,y+.025,Z,.048,.05,.048)
   }else if(b>.4){
    box(0x617776,X,Y,Z,a,b,c)
    box(rubber,X,y+.023,Z,.041,.046,.041)
   }else if(b>.15){
    trim(0xb4794c,X,Y,Z,a,b,c,.025,q(0,0,-.084))
    for(let s of signs)box(0x59706c,X-.015,y+.535,Z+s*.181,.027,.375,.029)
    for(let s of signs)box(aluminium,X+.036,y+.732,Z+s*.175,.011,.021,.021)
   }else trim(0xb57c4d,X,Y,Z,a,b,c,.042)
  }
  for(let s of signs){
   desktop(x,y,z,s,surface)
   box(0x657a76,x-.274,y+.128,z+s*.628,.46,.024,.03)
  }
  box(0x74807a,x-.483,y+.266,z,.028,.032,1.27)
 }
 // Everything in this display fits inside the existing cabinet proxy.
 // Keeping this in the room batch avoids new meshes and draw calls.
 function exhibit(x,y,z,i){
  const [, , ,base,accent]=societies[i],face=q(0,0,half)
  function dial(X,Y,Z,r,d,color){
   cyl(color,x+X,y+Y,z+Z,r,d,12,1,face)
  }
  if(i===0){
   for(let j=-1;j<=1;j++){
    const Z=z+j*.332,h=j===0?.266:.213
    box(rubber,x,y+.026,Z,.153,.052,.152)
    box(accent,x-.079,y+.028,Z,.008,.034,.112)
    cyl(accent,x,y+.079,Z,.042,.055,12,.58)
    cyl(j===0?accent:aluminium,x,y+(h+.101)*.5,Z,.036,h-.101,12,2.56)
    cyl(0x664523,x,y+h+.002,Z,.081,.004,12)
    for(const s of signs){
     line(accent,[x,y+h-.02,Z+s*.076],[x,y+h-.028,Z+s*.124],.009)
     line(accent,[x,y+h-.028,Z+s*.124],[x,y+.12,Z+s*.048],.009)
    }
   }
  }else if(i===1){
   for(let j=-1;j<=1;j++){
    const Z=z+j*.355
    for(let n=0;n<=3+j;n++){
     const a=(n%2?.132:-.082)+.03*j,Y=y+n*.047
     for(const h of [.003,.044])box([base,accent,0x964229][n%3],x,Y+h,Z,.236,.006,.278,a)
     box(cream,x,Y+.0235,Z,.229,.035,.264,a)
    }
   }
  }else if(i===2){
   cyl(rubber,x,y+.019,z,.119,.038)
   ball(accent,x,y+.164,z,.191,.191,.191)
   for(const [i,Z] of [-.445,-.265,-.144,.175,.32,.454].entries()){
    const h=.065+i*.027,d=[.073,.096,.047,.085,.135,.048][i]
    line(aluminium,[x,y+.036,z],[x,y+h,z+Z],.005)
    ball([base,0x9b4d35,cream][i%3],x,y+h,z+Z,d,d,d)
   }
  }else if(i===3){
   box(base,x,y+.125,z,.24,.25,.797)
   for(let j of signs){
    dial(-.128,.124,.239*j,.111,.026,rubber)
    dial(-.144,.124,.239*j,.052,.015,aluminium)
    dial(-.157,.124,.239*j,.041,.011,ink)
    dial(-.124,.081,.054*j,.03,.033,accent)
   }
   box(0xaebdb3,x-.125,y+.171,z,.013,.052,.221)
   box(rubber,x-.135,y+.171,z-.054,.009,.043,.011)
   box(ink,x,y+.261,z,.067,.022,.385)
  }else if(i===4){
   for(const j of signs){
    const Z=z+j*.253
    for(const s of signs)for(const d of signs){
     const X=x+d*.127,U=Z+s*.132
     cyl(rubber,X,y+.076,U,.076,.063,14,1,face)
     cyl(accent,X+d*.034,y+.076,U,.051,.011,14,1,face)
     cyl(ink,X+d*.04,y+.076,U,.018,.013,10,1,face)
    }
    box(base,x,y+.094,Z,.239,.043,.434)
    box(accent,x,y+.164,Z,.176,.098,.24)
    box(ink,x,y+.215,Z-.073,.184,.038,.06)
    for(const s of signs){
     dial(-.106,.176,j*.253+s*.054,.043,.048,aluminium)
     dial(-.135,.176,j*.253+s*.054,.031,.017,ink)
    }
   }
  }else if(i===5){
   box(rubber,x,y+.095,z,.165,.19,.322)
   box(aluminium,x,y+.211,z,.126,.042,.147)
   dial(-.144,.092,0,.09,.137,rubber)
   dial(-.219,.092,0,.069,.014,aluminium)
   dial(-.23,.092,0,.061,.011,0x23444b)
   for(const j of signs){
    cyl(rubber,x,y+.115,z+j*.348,.1,.23)
    cyl(j<0?accent:aluminium,x,y+.162,z+j*.348,.102,.012)
   }
  }else if(i===6){
   for(let j=0;j<6;j++){
    const Z=z-.432+j*.171,h=[.069,.092,.055,.126,.078,.096][j]
    ball([0x7f6146,0x585652,0xa19177][j%3],x,y+h*.5,Z,.197,h,.164,q(0,0,.15))
    line(aluminium,[x+.095,y,Z],[x+.095,y+.2,Z],.004)
    box(j%2?cream:accent,x+.095,y+.204,Z,.014,.065,.11)
    box(base,x+.085,y+.214,Z,.007,.009,.082)
   }
  }else if(i===7){
   for(const j of [-1,0,1]){
    const Z=z+j*.33,h=.228-.03*j
    cyl(j===0?base:0x975941,x,y+h*.5,Z,.134,h)
    for(const s of [0,h])cyl(aluminium,x,y+.009+s,Z,.142,.018)
    for(let k=-2;k<=2;k++){
     line(cream,[x-.132*Math.cos(k*.57),y+.014,Z+.132*Math.sin(k*.57)],
      [x-.132*Math.cos(k*.57+.24),y+h,Z+.132*Math.sin(k*.57+.24)],.005)
    }
   }
  }else{
   box(base,x,y+.037,z,.143,.074,.639)
   line(rubber,[x,y+.074,z],[x,y+.266,z],.008)
   for(const s of signs){
    line(base,[x,y+.073,z+s*.306],[x,y+.117,z+s*.372],.015)
    for(let j=0;j<6;j++){
     box(s===1?cream:accent,x,y+.106+j*.027,z+s*(.126-j*.018),.011,.027,.205-j*.032)
    }
   }
  }
 }
 function departmentDisplay(x,y,z,s){
  // The file cases have a taller opening than the classroom shelves.
  // Each floor has a different office on either side of the classrooms.
  const c=uniforms[floor],u=q(0,0,half)
  if(floor===0&&s>0){
   // Staff room trays of marked exercise papers.
   for(let j=-1;j<=1;j++){
    const Z=z+.378*j
    box(c,x,y+.012,Z,.415,.024,.344)
    box(c,x-.19,y+.116,Z,.03,.228,.344)
    box(paper,x+.012,y+.087,Z,.343,.148,.296)
    box(0x9f4a34,x+.174,y+.207,Z,.034,.159,.354)
    box(cream,x+.193,y+.212,Z,.012,.064,.246)
   }
  }else if(floor===1&&s<0){
   // Pair of reel-to-reel decks at the broadcasting club.
   for(let j of signs){
    const Z=z+.285*j
    box(ink,x,y+.171,Z,.312,.342,.529)
    box(aluminium,x+s*.154,y+.172,Z,.022,.317,.494)
    for(let v of signs){
     const A=Z+.124*v
     cyl(rubber,x+s*.184,y+.208,A,.108,.048,16,1,u)
     cyl(cream,x+s*.208,y+.208,A,.092,.014,16,1,u)
     for(let k=0;k<3;k++){
      const a=k*tau/3
      cyl(rubber,x+s*.216,y+.208+Math.sin(a)*.048,A+Math.cos(a)*.048,.022,.011,8,1,u)
     }
    }
    for(let k=0;k<6;k++)box(k===0?0xa84029:ink,x+s*.179,y+.051,Z-.163+.061*k,.028,.048,.047)
   }
  }else if(floor===2&&s>0){
   // Survey compasses alongside the geological samples.
   for(let j of signs){
    const Z=z+j*.282
    box(oak,x,y+.163,Z,.114,.326,.417)
    cyl(ink,x+.081,y+.164,Z,.15,.059,24,1,u)
    cyl(cream,x+.114,y+.164,Z,.137,.021,24,1,u)
    for(let k=0;k<8;k++){
     const a=k*tau/8
     line(rubber,[x+.129,y+.164+.093*Math.sin(a),Z+.093*Math.cos(a)],[x+.129,y+.164+.127*Math.sin(a),Z+.127*Math.cos(a)],.006)
    }
    line(0xb33a2a,[x+.145,y+.164,Z],[x+.145,y+.241,Z+.054*j],.012)
    line(ink,[x+.145,y+.164,Z],[x+.145,y+.087,Z-.054*j],.012)
   }
  }else if(floor===3&&s<0){
   for(let k=0;k<6;k++){
    const Z=z+.175*(k-2.5)
    cyl(cream,x,y+.104,Z,.081,.208,12)
    cyl([0x8c432a,0xd8b347,0x32656b][k%3],x,y+.101,Z,.083,.132,12)
    cyl(ink,x,y+.223,Z,.077,.031,12)
   }
  }else{
   // Folders face outwards. Alternate light and dark label tabs.
   for(let j=0;j<10;j++){
    const Z=z+.108*(j-4.5)
    box([c,0x9f5040,0x53685a,0x866849][floor],x,y+.166,Z,.38,.332,.101)
    box(cream,x+s*.192,y+.222,Z,.014,.139,.075)
    for(let k=0;k<=j%3;k++)box(c,x+s*.202,y+.263-.025*k,Z,.008,.007,.061)
    cyl(rubber,x+s*.192,y+.059,Z,.022,.011,8,1,u)
   }
  }
 }
 function shelves(x,y,z,sign,office){
  const D=office?5.1:4.81,H=office?2.036:1.626
  const i=3*floor+1+Math.round((x-5.49)/12)
  const color=office?uniforms[floor]:0x7a5a3f
  const plank=office?box:wood
  box(0x473a30,x-sign*.251,y+H*.48,z,.091,H*.953,D)
  for(let s of signs)plank(color,x,y+H*.5,z+s*(D/2-.036),.601,H,.069)
  for(let j=0;j<=4;j++)plank(color,x,y+.053+j*(H-.104)/4,z,.61,.086,D)
  for(let i=-1;i<=1;i++)plank(color,x,y+H/2,z+i*D*.25,.584,H-.048,.062)
  for(let j=0;j<4;j++){
   const Z=z+(j-1.5)*D*.25
   plank(office?0x849b98:0xa4794d,x+sign*.297,y+H*.268,Z,.043,H*.398,D*.25-.077)
   box(aluminium,x+sign*.347,y+H*.312,Z,.071,.028,.218)
   for(let k=2;k<4;k++){
    let cursor=Z-D*.125+.105
    const Y=y+.096+k*(H-.104)/4
    if(k===3&&office&&j===2){
     departmentDisplay(x,Y,Z,sign)
     continue
    }
    if(k===3&&!office&&floor<3&&j===1){
     exhibit(x-.035,Y,Z,i)
     continue
    }
    for(let t=0;t<9;t++){
     if(rand()<.155)break
     const h=(H-.104)/4-(.123+rand()*.063),d=.053+rand()*.068
     const Z=cursor+d/2
     box(office?[0x8b947b,0xd1c8a8,0x4d6362][t%3]:pick(),x+sign*.07,Y+h*.5,Z,.35,h,d)
     if(office||rand()>.42)box(0xe8e1cd,x+sign*.248,Y+h*.69,Z,.01,.046,d*.795)
     cursor+=d+.006
    }
   }
  }
 }
 function computer(x,y,z,surface){
  surface.stamp(x,z,.332,.227,0,.056,.91)
  surface.stamp(x,z+.301,.457,.15,0,.048,.89)
  surface.stamp(x+.339,z+.311,.086,.111,0,.039,.84,true)
  box(rubber,x,y+.018,z,.332,.036,.227)
  box(ink,x,y+.165,z-.064,.075,.311,.066)
  trim(rubber,x,y+.348,z,.565,.369,.057,.019,0,'paint')
  const id=(x>0?1:0)+(z>5?2:0)
  const display=id<2?'dept'+(floor*2+id):id===2?'monitor':'sleep'
  picture(display,x,y+.363,z+.033,.534,.309)
  box(0x7ca475,x+.238,y+.188,z+.031,.017,.004,.005)
  box(ink,x,y+.016,z+.301,.457,.031,.15)
  picture('keys',x,y+.032,z+.301,.445,.143,q(-half))
  line(ink,[x,y+.009,z+.225],[x,y+.009,z+.105],.004)
  line(ink,[x+.336,y+.005,z+.274],[x+.352,y+.005,z+.049],.003)
  line(ink,[x+.352,y+.005,z+.049],[x+.062,y+.005,z-.058],.003)
  ball(0x314643,x+.339,y+.032,z+.311,.087,.062,.112)
 }
 function waterCooler(x,y,z){
  trim(0xc9c8bb,x,y+.553,z,.491,1.106,.473,.038,0,'paint')
  cyl(0x699698,x,y+1.29,z,.18,.36,18)
  cyl(0x87acaa,x,y+1.496,z,.185,.048,18,.74)
  box(0x4e665f,x,y+.718,z+.243,.342,.307,.018)
  for(let s of signs)box(s>0?0x926043:0x465983,x+s*.098,y+.803,z+.273,.061,.068,.082)
 }
 for(const p of plan.parts){
  if(p.tag!=='furniture'&&p.kind!=='platform')continue
  const {x,z,w,h,d,kind,sign}=p,y=p.y-h/2
  floor=Math.min(3,Math.round(y/4))
  zone=z<.96?'gallery':Math.abs(x)>18?(x<0?'west':'east'):'class'+Math.round(x/12)
  if(kind==='fountain')waterCooler(x,y,z)
  if(kind==='desks')schoolDesk(x,y,z,floor)
  if(kind==='platform'){
   trim(0xa97750,x,y+h/2,z,w,h,d,.042)
   for(let j=-3;j<=3;j++)box(0x73543a,x,y+h+.001,z+j*.74,w-.08,.002,.013)
  }
  if(kind==='lectern'){
   wood(0x84593c,x,y+.498,z,.81,.996,2.18)
   const surface=chart(x,z,w,d)
   receive(surface,()=>trim(0xe0b077,x,y+.996,z,w,.052,d,.046))
   wood(0xc49561,x+.421,y+.511,z,.043,.738,1.951)
   for(let j=-6;j<=6;j++)wood(0x88613e,x+.445,y+.513,z+.139*j,.016,.692,.015)
   const Y=y+1.022
   const y1=book(x,Y,z-.63,.274,.35,.03-half,false,surface)
   book(x,y1,z-.622,.252,.329,.11-half,true)
   cup(x,Y,z+.761,surface)
   surface.stamp(x-.068,z+.085,.22,.309)
   box(ink,x-.068,Y+.011,z+.085,.22,.021,.309)
   line(0x495159,[x-.07,Y+.021,z+.137],[x-.16,Y+.272,z+.17],.009)
   ball(0x353935,x-.16,Y+.274,z+.17,.045,.071,.044)
  }
  if(kind==='supply'||kind==='file')shelves(x,y,z,kind==='file'?-sign:-1,kind==='file')
  if(kind==='officeDesk'){
   const surface=chart(x,z,w,d)
   receive(surface,()=>trim(0xc39a64,x,y+.752,z,w,.064,d,.039))
   for(let s of signs)box(0x637470,x+s*.802,y+.36,z,.058,.72,.78)
   wood(0x976d43,x,y+.474,z-.334,1.593,.48,.056)
   box(0x718681,x+sign*.524,y+.353,z,.436,.704,.741)
   for(let k=0;k<3;k++){
    box(0x9da8a1,x+sign*.524,y+.147+k*.21,z+.383,.399,.177,.036)
    box(0x41534e,x+sign*.524,y+.156+k*.21,z+.416,.167,.023,.041)
   }
   computer(x-.1,y+h,z-.077,surface)
   book(x+.539,y+h,z+.068,.32,.398,.11,sign>0,surface)
   cup(x-.662,y+h,z-.18,surface)
  }
  if(kind==='officeChair'){
   cyl(ink,x,y+.239,z,.036,.478)
   for(let j=0;j<5;j++){
    const a=j*tau/5,X=x+.284*Math.cos(a),Z=z+.284*Math.sin(a)
    line(0x4e5755,[x,y+.099,z],[X,y+.067,Z],.025,true)
    ball(rubber,X,y+.039,Z,.078,.078,.073)
   }
   trim(0x384746,x,y+.484,z,.58,.122,.539,.069,0,'paint')
   trim(0x475653,x,y+.752,z+.261,.587,.517,.105,.05,q(.127), 'paint')
   for(let s of signs){
    box(ink,x+s*.275,y+.64,z,.045,.049,.341)
    box(ink,x+s*.275,y+.558,z+.049,.04,.145,.049)
   }
  }
  if(kind==='books'){
   wood(0xa07a51,x,y+1.021,z,w,h,d)
   for(let j=-2;j<=2;j++){
    const X=x+j*.626
    for(let i=0;i<3;i++){
     const Y=y+.364+i*.654
     for(let s of signs){
      box(i===1?uniforms[floor]:0x8b9b92,X,Y,z+.44*s,.606,.632,.035)
      box(0xd4d9c9,X,Y+.168,z+.463*s,.152,.063,.017)
      box(ink,X+.225,Y,z+.49*s,.027,.137,.037)
      for(let k=-1;k<=1;k++)box(0x404e4b,X,Y-.21+k*.042,z+.467*s,.31,.019,.021)
     }
    }
   }
  }
  if(kind==='seat'){
   for(let j=-2;j<=2;j++)wood(0xae7c4d,x+j*.146,y+.471,z,.137,.055,d)
   for(let j=0;j<3;j++)wood(0xa27248,x+sign*.318,y+.546+j*.13,z,.067,.114,d)
   for(let k of [-1.28,0,1.28]){
    box(0x354a48,x,y+.246,z+k,.598,.43,.107)
    box(0x657771,x,y+.041,z+k,.746,.082,.258)
   }
  }
  if(kind==='display'||kind==='notice'){
   wood(0x6d513b,x,y+.725,z,w,1.45,d)
   box(0x384c49,x,y+.071,z,w+.032,.142,d+.023)
   for(let j of signs){
    const Z=z+j*(d/2+.01)
    box(0xd3bf93,x,y+.845,Z,w-.14,1.108,.03)
    picture(kind==='notice'?'plan':'poster'+(floor===3?2:1),x,y+.846,Z+j*.018,w-.205,.928,j>0?0:pi)
   }
   if(kind==='display'){
    wood(0x805934,x,y+1.659,z,w,.42,d)
    for(let s of signs)picture('name'+(x<0?20:21),x,y+1.647,z+s*(d/2+.007),1.43,.35,s>0?0:pi)
   }
  }
  if(kind==='planter'||kind==='atriumPlant'){
   trim(0x907258,x,y+h*.5,z,w,h,d,.087,0,'paint')
   box(0x44382f,x,y+h+.011,z,w-.149,.027,d-.149)
   for(let k=-1;k<=1;k++)plant(x+k*w*.27,y+h,z,kind==='planter'?.72:1.62)
   if(kind==='atriumPlant'){
    line(0x70533d,[x,y+h,z],[x,y+4.05,z],.093)
    for(let j=0;j<7;j++){
     const X=x+.84*Math.cos(j*2.4),Z=z+.617*Math.sin(j*2.4),Y=y+2.2+j*.38
     line(0x6d5133,[x,Y-.56,z],[X,Y,Z],.043)
     plant(X,Y,Z,.97)
    }
   }
  }
 }
 const cloth=new T.PlaneGeometry(1,1,32,level>0?96:48)
 const weave=cloth.attributes.position,shadow=new Float32Array(weave.count)
 for(let j=0;j<weave.count;j++){
  let x=weave.getX(j)*1.286+.089,z=-weave.getY(j)*3.129
  const outside=clamp((x-.577)*6.7)
  const fold=Math.cos(19*z+1.8*Math.sin(4.6*z)+.51*outside)+.38*Math.sin(33*z-1.9*outside)
  const hem=Math.abs(z)>1.535||x<-.537?.012:0
  // Gravity pulls the outer panel down. Long waves in the hem stay
  // independent of short vertical creases in the hanging fabric.
  const length=.264+.041*Math.sin(2.6*z+.81)+.029*z+.012*Math.cos(6*z)
  const y=.913+.0015*Math.sin(x*13+z*5)-outside*(length+.006*fold)-hem
  x=Math.min(x,.581+outside*(.052+.022*fold))
  shadow[j]=.94+.022*fold+(Math.abs(z)>1.51?.14:0)-outside*(.16-.096*fold)
  weave.setXYZ(j,x,y,z)
 }
 cloth.computeVertexNormals()
 cloth.setAttribute('tone',new T.BufferAttribute(shadow,1))
 const lathe=(profile,n=32)=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n)
 const jug=lathe([[0,0],[.123,0],[.141,.012],[.142,.027],[.129,.034],[.16,.108],[.184,.248],[.181,.304],[.166,.35],[.12,.406],[.089,.446],[.083,.496],[.097,.532],[.104,.544],[.099,.554],[.085,.554],[.071,.523],[.069,.474],[.076,.427],[.105,.382],[0,.37]])
 const jugHandle=new T.TubeGeometry(new T.CatmullRomCurve3([
  V(0,.486,-.075),V(.01,.473,-.193),V(.02,.422,-.235),V(.013,.351,-.23),V(.003,.287,-.16)
 ]),18,.017,8)
 const apple=new T.SphereGeometry(.5,22,16)
 const fruit=apple.attributes.position,fruitTone=new Float32Array(fruit.count)
 for(let i=0;i<fruit.count;i++){
  const x=fruit.getX(i),y=fruit.getY(i),z=fruit.getZ(i)
  const k=(.99+.144*y)*(1+.024*Math.cos(5*Math.atan2(z,x)))
  const pit=Math.exp(-46*(x*x+z*z))
  fruit.setXYZ(i,x*k,y-.109*pit*(y>0?1:.45),z*k)
  fruitTone[i]=(.9+.74*y-.48*pit+.068*Math.sin(14*x+7*z))*(1+.24*z)
 }
 apple.setAttribute('tone',new T.BufferAttribute(fruitTone,1))
 apple.computeVertexNormals()
 function bust(x,y,z){
  trim(0xb5b09e,x,y+.041,z,.439,.082,.493,.034,0,'paint')
  trim(0xdad5c7,x,y+.094,z,.416,.026,.466,.027,0,'paint')
  for(const g of cast)emit(g,'paint',0xe6dfcc,x,y,z,1,1,1)
 }
 function stillLife(x,y,z){
  trim(0x825232,x,y+.856,z,1.15,.084,3.36,.033)
  for(let s of signs)for(let t of signs)wood(0x68452f,x+s*.496,y+.412,z+1.609*t,.097,.824,.098)
  const surface=chart(x,z,1.32,3.18)
  receive(surface,()=>emit(cloth,'oak',x<-8?0x586c72:x>8?0x917354:0x657652,x,y,z,1,1,1))
  surface.stamp(x,z+.09,.447,.524,0,.124,.92)
  bust(x,y+.913,z+.09)
  const X=x+.026,Y=y+.911,Z=z-.876
  const glaze=x>8?0xa57e54:x<-8?0x727b6d:0x9a6343
  emit(jug,'paint',glaze,X,Y,Z,1,1,1)
  emit(jugHandle,'paint',glaze,X,Y,Z,1,1,1)
  cyl(0x3c382f,X,Y+.383,Z,.092,.013,28)
  for(const k of [.471,.483])cyl(0xd3b885,X,Y+k,Z,.086,.009,32)
  surface.stamp(X,Z,.317,.317,0,.139,.95,true)
  for(const [dx,dz,d,c] of [[.31,-.52,.185,0xa5412a],[.213,-1.205,.214,0xb69834]]){
   const A=x+dx,B=Y+d*.495,C=z+dz
   emit(apple,'paint',c,A,B,C,d,d*.925,d)
   line(0x604126,[A,B+d*.324,C],[A+.019,B+d*.553,C-.011],.005)
   ball(0x657034,A+.024,B+d*.493,C-.029,.037,.009,.08,q(.34,-.4))
   surface.stamp(A,C,d*.75,d*.75,0,.093,.88,true)
  }
  const angle=.337
  trim(0xd9d3bc,x-.056,Y+.165,z+1.192,.338,.331,.348,.019,angle,'paint')
  surface.stamp(x-.056,z+1.192,.338,.348,angle,.077,.84)
  const sphere=new T.SphereGeometry(.5,26,16)
  emit(sphere,'paint',0xe4dfd2,x+.195,Y+.137,z+.762,.276,.276,.276)
  surface.stamp(x+.195,z+.762,.182,.183,0,.092,.83,true)
 }
 function easel(x,y,z){
  for(let s of signs){
   const p=[x+.349,y,z+s*.447],end=[x-.117,y+1.738,z+s*.283]
   line(0xb67b47,p,end,.034,true,'oak')
   line(0x865738,[x-.38,y,z+s*.293],[x-.041,y+1.456,z+s*.327],.026,true,'oak')
   box(0x845333,x+.053,y+1.018,z+s*.31,.067,.067,.108)
  }
  wood(0x976037,x-.042,y+1.112,z,.092,1.522,.096,q(0,0,.13))
  wood(0xa97845,x+.112,y+.661,z,.243,.072,1.04)
  wood(0x9a643a,x+.011,y+1.686,z,.147,.081,.273)
  wood(0x9e7048,x+.06,y+1.181,z,.061,.998,.858,q(0,0,.139))
  // Each aisle shows a different stage of the actual study on the table.
  // Tilt the pinned paper within the frame without moving its collision.
  const bay=Math.round(x/12),slot=Math.round((x-bay*12+2.15)/2.45)+(z>5?3:0)
  const id=[[0,6,5,5,0,2],[3,1,7,4,2,1],[5,2,0,3,6,4]][bay+1][slot]
  const A=q(-.139,half)
  box(0xe9ddc2,x+.104,y+1.189,z,.835,.971,.034,A)
  const turn=(slot%3-1)*.018
  picture('painting'+id,x+.124,y+1.192,z,.783,.913,q(-.139,half,turn))
  for(const s of signs)box(0xb4a98a,x+.062,y+1.637,z+s*.314,.117,.046,.006,q(-.139,half,s*.115))
  for(let j=0;j<4;j++)line(pick(),[x+.217,y+.708,z-.401+j*.11],[x+.229,y+.709,z-.303+j*.11],.009)
 }
 for(const p of plan.parts){
  if(!['stillLife','easel','stool','paletteTable'].includes(p.kind))continue
  const {x,z,w,h,d}=p,y=p.y-h/2
  floor=3;zone='class'+Math.round(x/12)
  if(p.kind==='stillLife')stillLife(x,y,z)
  if(p.kind==='easel')easel(x,y,z)
  if(p.kind==='stool'){
   cyl(0xb37b49,x,y+.448,z,.217,.044,18,1,0,'oak')
   for(let j=0;j<3;j++){
    const a=j*tau/3,s=Math.sin(a),c=Math.cos(a)
    line(0x616c65,[x+.186*s,y,z+.186*c],[x+.118*s,y+.44,z+.118*c],.019)
   }
  }
  if(p.kind==='paletteTable'){
   const surface=chart(x,z,w,d)
   receive(surface,()=>trim(0xb68858,x,y+.799,z,w,.082,d,.042))
   for(let s of signs)for(let t of signs)box(ink,x+s*1.159,y+.38,z+t*.354,.054,.76,.054)
   for(let j=0;j<8;j++){
    const X=x-.88+j*.201
    surface.stamp(X,z-.23,.144,.144,0,.052,.81,true)
    cyl(cream,X,y+.913,z-.23,.071,.146,12)
    cyl(pick(),X,y+.952,z-.23,.075,.099,12)
    cyl(ink,X,y+1.022,z-.23,.074,.039,12)
   }
   picture('palette',x,y+.842,z+.122,.491,.481,q(-half))
   cup(x+.85,y+.84,z+.064,surface)
  }
 }
 for(const [index,r] of plan.rooms.entries()){
  const {x,y,f,kind}=r
  floor=f;zone=kind==='office'?(x<0?'west':'east'):'class'+Math.round(x/12)
  const face=x-5.768
  if(kind==='class'){
   const Z=5.65
   box(0x4d5654,face,y+1.901,Z,.117,2.026,5.163)
   picture('chalk'+index%3,face+.062,y+1.901,Z,4.988,1.879,half)
   for(let h of [.931,2.87])box(0x89968b,face+.084,y+h,Z,.099,.047,5.197)
   box(0xb4a892,face+.106,y+.884,Z,.273,.058,4.992)
   for(let j=-2;j<=2;j++)line(j%2?cream:0xd6bf68,[face+.135,y+.923,Z+j*.357],[face+.135,y+.923,Z+j*.357+.119],.012)
   box(0x803e27,face+.134,y+.953,Z+1.57,.123,.078,.215)
   cyl(0x4b504c,face+.026,y+3.264,Z,.307,.101,40,1,q(0,0,-half))
   if(!cache.has('clock'))cache.set('clock',new T.CircleGeometry(.5,40))
   emit(cache.get('clock'),'art',0xffffff,face+.079,y+3.264,Z,.564,.564,1,half,prints.clock)
   hang('calendar',face+.039,y+1.864,2.381,.858,.847,half)
   hang('class'+r.series,x+5.818,y+2.59,5.34,3.12,1.56,-half,societies[r.series][3])
  }else if(kind==='studio'){
   const works=[[6,5,4,0,2],[3,1,7,4,2],[0,6,2,5,3]][Math.round(x/12)+1]
   for(let i=-2;i<=2;i++){
    hang('painting'+works[i+2],face+.013,y+2.453,5.1+i*1.257,.98,1.193,half)
   }
   hang('poster2',x+5.82,y+2.53,5.31,2.147,1.219,-half)
  }else{
   const sign=Math.sign(x)
   hang('dept'+r.series,x-sign*3.82,y+1.884,5.461,2.171,1.434,sign*half)
   hang('calendar',x+sign*3.701,y+2.739,5.071,.903,.912,-sign*half)
   // This print faces the corridor. Keep it in the shell so its bounds
   // do not hold the entire office contents visible behind the wall.
   zone='structure'
   hang('dept'+r.series,x-2.273,y+1.89,.902,1.69,1.127,pi,uniforms[floor])
  }
 }
 function outside(){
  zone='exterior';floor=0
  for(const s of signs){
   box(0xa5ac93,0,-.28,s*28,110,.48,34)
   box(0x71905e,0,-.046,s*19.1,78,.024,5.13)
   for(let j=-9;j<=9;j++){
    const X=j*4.06,Z=s*35.6
    box(0xd1c8af,X,7.5,Z,4.06,15,3.24)
    for(let k=0;k<4;k++){
     const y=1.95+k*3.64
     box(0x91a9ad,X,y,Z-s*1.659,3.61,2.33,.097)
     for(let i=-1;i<=1;i++)box(0x697f86,X+i*.92,y,Z-s*1.734,.057,2.34,.065)
     box(0x758a89,X,y+.629,Z-s*1.729,3.72,.051,.053)
     box(0xccc9b8,X,y-1.219,Z-s*1.811,3.904,.21,.461)
    }
    box(0xb6ac93,X,15.08,Z,4.06,.239,3.98)
   }
   for(let i=-7;i<=7;i++){
    const x=i*5.37+.64*rand(),z=s*(17.8+2.58*rand()),h=3.23+rand()*5.93
    cyl(0x706040,x,h*.336,z,.184,h*.69,9,.54)
    for(let j=0;j<9;j++){
     const a=j*2.397+rand()*.35,L=1.1+rand()*1.22
     const X=x+L*Math.cos(a),Z=z+L*Math.sin(a),Y=h*(.63+rand()*.368)
     line(0x655944,[x,h*.481,z],[X,Y,Z],.053)
     for(let k=0;k<(level?6:4);k++){
      const A=rand()*tau,B=rand()*pi
      emit(flat,'foliage',[0x829c61,0x88a657,0x67864c,0x729548,0x849748][(k+j)%5],X+Math.cos(A)*.63,Y+Math.sin(B)*.93,Z+Math.sin(A)*.63,2.31,2.07,1,q(B-.68,A,.65*rand()))
     }
    }
   }
  }
 }
 outside()
 for(const b of batches.values()){
  const m=b.finish(mats[b.key])
  scene.add(m)
  if(b.zone!=='exterior'&&(b.zone!=='structure'||b.key==='lamp')){
   const room=plan.rooms.find(r=>r.f===b.f&&(r.kind==='office'?(r.x<0?'west':'east'):'class'+Math.round(r.x/12))===b.zone)
   m.geometry.computeBoundingBox()
   groups.push({mesh:m,room})
  }
 }
 // Keep the structural shadow casters in every pass.
 function cull(camera){
  if(!camera)return
  for(const {mesh,room} of groups)mesh.visible=visibleCampusBatch(camera.position,mesh.geometry.boundingBox,room)
 }
 cull(cam)
 return cull
}
