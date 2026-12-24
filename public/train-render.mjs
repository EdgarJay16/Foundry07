// One set of coach parts drives collision, wall openings, light boxes and
// the painted decks. Art outside that envelope runs in a moving reference
// frame. There is no camera shake and thus no risk of drifting off a ladder.
import * as T from 'three/webgpu'
import {positionWorld,texture,vec2,vec3,mix,uniform,dot,cameraPosition} from 'three/tsl'
import {carLength,span,trainBounds,trainPlan} from './train.mjs'
import {trainMaterials,labels,estuarySky,swell} from './train-atlas.mjs'
const V=(...xyz)=>new T.Vector3(...xyz),Q=(a,b,c)=>new T.Quaternion().setFromEuler(new T.Euler(a,b,c))
const half=Math.PI*.5,tau=Math.PI*2,signs=[-1,1],ivory=0xf3e7c9,ink=0x24303b,blue=0x276887,red=0xb84d32
const gold=0xf0ad34,iron=0x566069,chrome=0xa7b0ac,rubber=0x252a2a,wood=0xb48c5c
const fwd=Q(half,0,0),port=Q(0,-half,0),starboard=Q(0,half,0),flip=Q(0,Math.PI,0)
const carOf=z=>Math.max(-2,Math.min(2,Math.round(z/carLength)))
const trim=id=>Math.abs(id)===2?blue:id===0?red:gold
const clamp=t=>Math.max(0,Math.min(1,t))

class Batch {
 constructor(name,group){
  this.name=name;this.group=group;this.count=0;this.tail=0
 }
 reserve(n,length){
  if(!this.p||this.count+n>this.p.length/3){
   const size=Math.max(512,this.count*2,this.count+n)
   for(const key of ['p','n','c','uv']){
    const v=new Float32Array(size*(key==='uv'?2:3))
    if(this[key])v.set(this[key])
    this[key]=v
   }
  }
  if(!this.idx||this.tail+length>this.idx.length){
   const a=new Uint32Array(Math.max(768,this.tail*2,this.tail+length))
   if(this.idx)a.set(this.idx)
   this.idx=a
  }
 }
 geometry(){
  const g=new T.BufferGeometry()
  for(const [key,attr] of [['p','position'],['n','normal'],['c','color'],['uv','uv']]){
   const k=key==='uv'?2:3
   g.setAttribute(attr,new T.BufferAttribute(this[key].slice(0,this.count*k),k));this[key]=null
  }
  g.setIndex(new T.BufferAttribute(this.count<65536?Uint16Array.from(this.idx.subarray(0,this.tail)):this.idx.slice(0,this.tail),1))
  this.idx=null;g.computeBoundingSphere()
  return g
 }
}
// Round the twelve ridges and eight corners without subdivision in the
// centre of a sheet, preserving the authored dimensions for collision.
function fillet(w,h,d,bevel){
 const g=new T.BoxGeometry(1,1,1,3,3,3)
 const {position:p,normal:n}=g.attributes
 const r=Math.min(.35*Math.min(w,h,d),bevel)
 for(let i=0;i<p.count;i++){
  const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i)
  const x=Math.abs(X)>.4?Math.sign(X):0,y=Math.abs(Y)>.4?Math.sign(Y):0,z=Math.abs(Z)>.4?Math.sign(Z):0
  const mag=1/Math.hypot(x,y,z)
  n.setXYZ(i,x*mag,y*mag,z*mag)
  p.setXYZ(i,(Math.sign(X)*(w*.5-r)+r*mag*x)/w,(Math.sign(Y)*(h*.5-r)+r*mag*y)/h,(Math.sign(Z)*(d*.5-r)+r*mag*z)/d)
 }
 return g
}
export function buildTrain(scene,{level,textures,materials}){
 const plan=trainPlan(),lite=level===0,mats=materials||trainMaterials(plan,textures,level)
 const cube=new T.BoxGeometry(),flat=new T.PlaneGeometry(1,1)
 const cache=new Map(),batches=new Map(),colors=new Map()
 const p=V(),n=V(),axis=V(),up=V(0,1,0),orient=new T.Quaternion()
 let group=0,seed=73441
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 function emit(g,col,x,y,z,w,h,d,rot,key='hull',label){
  const token=group+'/'+key
  let b=batches.get(token)
  if(!b){b=new Batch(key,group);batches.set(token,b)}
  if(!colors.has(col))colors.set(col,new T.Color(col))
  const color=colors.get(col)
  const {position:a,normal:norm,uv}=g.attributes,idx=g.index.array,base=b.count
  b.reserve(a.count,idx.length)
  const scale=key==='far'?.031:key==='cloth'?1.8:.47
  for(let i=0;i<a.count;i++){
   p.set(a.getX(i)*w,a.getY(i)*h,a.getZ(i)*d)
   n.set(norm.getX(i),norm.getY(i),norm.getZ(i))
   const u=scale*(Math.abs(n.x)>.6?p.z:p.x)+.278*x+.109*z
   const v=scale*(Math.abs(n.y)>.6?-p.z:p.y)+y*.221+z*.113
   if(rot){p.applyQuaternion(rot);n.applyQuaternion(rot)}
   const X=p.x+x,Y=p.y+y,Z=p.z+z,o=b.count*3,k=b.count*2
   b.p[o]=X;b.p[o+1]=Y;b.p[o+2]=Z
   b.n[o]=n.x;b.n[o+1]=n.y;b.n[o+2]=n.z
   if(label){
    const [s,t]=labels[label]
    b.uv[k]=(s+.019+.962*uv.getX(i))*.5
    b.uv[k+1]=1-(t+.044+.912*(1-uv.getY(i)))/8
   }else if(key==='far'){
    b.uv[k]=(Z+X*.194)*.048;b.uv[k+1]=Y*.028+X*.032
   }else if(key==='floor'){
    const car=carOf(z),row=Y>2?1:0
    b.uv[k]=((car+2)+.004+.992*(X/5.2+.5))/5
    b.uv[k+1]=1-(row+.002+.996*((Z-car*carLength)/carLength+.5))*.5
   }else{b.uv[k]=u;b.uv[k+1]=v}
   let shade=key==='lamp'?2.8:key==='far'?2.68:key==='paint'?1.06:key==='floor'?1:1.38
   if(key==='far'&&g.attributes.shade)shade*=g.attributes.shade.getX(i)
   if(typeof group==='number'&&key!=='lamp'&&key!=='floor'){
    if(Y<3.01){
     // Lower panels carry grime. Ceilings receive bounce from the metal
     // deck. A restrained warm cast separates them from the blue sill.
     shade*=.73+.27*clamp(Y*1.6)
     shade*=1+.23*clamp((2.4-Math.abs(X))*.77)
    }else if(Y>=3.2&&Y<3.4)shade*=.84
   }
   b.c[o]=color.r*shade;b.c[o+1]=color.g*shade;b.c[o+2]=color.b*shade
   b.count++
  }
  for(let j=0;j<idx.length;j++)b.idx[b.tail++]=base+idx[j]
 }
 function box(col,x,y,z,w,h,d,rot=null,key='hull'){
  emit(cube,col,x,y,z,w,h,d,rot,key)
 }
 function rolled(col,x,y,z,w,h,d,r=.029,rot=null,key='hull'){
  if(lite&&Math.min(w,h,d)<.11)return box(col,x,y,z,w,h,d,rot,key)
  const name=[w,h,d,r].join(':')
  if(!cache.has(name))cache.set(name,fillet(w,h,d,r))
  emit(cache.get(name),col,x,y,z,w,h,d,rot,key)
 }
 const picture=(name,x,y,z,w,rot=null)=>emit(flat,0xffffff,x,y,z,w,w*.25,1,rot,'paint',name)
 function cylinder(col,x,y,z,r,h,rot=null,key='hull',count=lite?8:12){
  const name='c'+count
  if(!cache.has(name))cache.set(name,new T.CylinderGeometry(.5,.5,1,count,1))
  emit(cache.get(name),col,x,y,z,r*2,h,r*2,rot,key)
 }
 function line(col,from,to,r,pipe=true,key='hull'){
  axis.set(to[0]-from[0],to[1]-from[1],to[2]-from[2])
  const h=axis.length()
  orient.setFromUnitVectors(up,axis.normalize())
  const x=(from[0]+to[0])*.5,y=(from[1]+to[1])*.5,z=(from[2]+to[2])*.5
  if(pipe)cylinder(col,x,y,z,r,h,orient,key,r>.049?10:6)
  else box(col,x,y,z,r*2,h,r*2,orient,key)
 }
 const light=(col,x,y,z,w,h,d)=>box(col,x,y,z,w,h,d,null,'lamp')
 const deck=(x,y,z,w,d)=>emit(flat,0xffffff,x,y,z,w,d,1,Q(-half,0,0),'floor')
 const side=s=>s>0?starboard:port
 const face=s=>s>0?null:flip

 function coach(car){
  group=car
  const z=car*carLength,c=trim(car)
  // Undercarriage, bolsters, bearing springs, suspension and wheelsets.
  box(ink,0,-.225,z,5.19,.44,carLength-.034)
  deck(0,0,z,5.2,carLength)
  for(const s of signs){
   box(rubber,s*1.44,-.602,z,.26,.44,17.7)
   box(iron,s*1.42,-.81,z,.4,.078,17.67)
   box(iron,s*2.44,-.372,z,.32,.26,18.05)
   box(c,s*2.56,-.271,z,.14,.213,18.06)
   box(ink,s*2.463,.078,z,.114,.139,18.195)
   for(const dx of [.43,1.33]){
    for(const sign of signs){
     const x=s*(2-dx*.62),Z=z+sign*6.34
     cylinder(ink,x,-1.135,Z+dx-.82,.489,.274,Q(0,0,half), 'hull',14)
     cylinder(iron,x,-1.135,Z+dx-.82,.314,.298,Q(0,0,half))
    }
   }
   for(const j of signs){
    rolled(iron,s*1.958,-.932,z+j*6.34,.217,.469,3.132,.11)
    for(const k of signs){
     cylinder(rubber,s*2.04,-.894,z+j*6.34+k*.94,.23,.36,Q(0,0,half))
     cylinder(chrome,s*2.069,-.894,z+j*6.34+k*.94,.134,.368,Q(0,0,half))
    }
   }
   for(let j=-1;j<=1;j++){
    rolled(iron,s*1.878,-.785,z+j*2.485,.58,.587,2.27,.083)
    for(const k of signs)box(rubber,s*2.175,-.801,z+j*2.485+k*.729,.037,.498,.065)
   }
  }
  for(const s of signs){
   const a=s*2.274
   // Thin, continuous raised lips at the roof edge give a visual warning
   // but are low enough that a player need not jump to leave the train.
   box(iron,s*2.504,3.072,z,.193,.231,carLength)
   box(iron,s*2.55,3.219,z,.097,.039,18.326)
   box(gold,s*2.555,3.242,z,.096,.009,18.324)
   if(!lite)for(let j=-8;j<=8;j++)cylinder(chrome,s*2.535,3.254,z+j*1.05,.024,.022,null,'hull',6)
   for(const panel of plan.panels){
    if(panel.car!==car||panel.s!==s)continue
    const Z=panel.z
    if(panel.opening){
     box(ink,s*2.48,2.536,Z,.34,.094,2.51)
     picture('door',s*2.394,2.718,Z,1.125,side(-s))
     for(const j of signs){
      box(ink,s*2.44,1.224,Z+j*1.152,.247,2.448,.137)
      box(gold,s*2.444,1.241,Z+j*1.097,.222,2.46,.048)
      const u=Z+j*1.64
      cylinder(gold,s*2.299,1.27,Z+j*1.36,.029,1.76)
      for(const k of signs)line(iron,[s*2.302,1.27+k*.78,Z+j*1.36],[s*2.442,1.27+k*.78,Z+j*1.36],.038)
      // A folded open sliding door on the outside.
      box(c,s*2.657,1.34,u,.084,2.42,.914)
      for(const y of [.47,.79,1.11,1.43,1.75,2.07])box(ink,s*2.706,y,u,.056,.03,.739)
     }
    }else{
     // Composite rail livery, stepped frame and gasket.
     box(c,s*2.608,.68,Z,.033,.395,2.601)
     box(c,s*2.613,2.58,Z,.039,.392,2.601)
     box(gold,s*2.618,.379,Z,.043,.069,2.602)
     box(iron,s*2.612,.193,Z,.048,.115,2.601)
     box(c,s*2.414,.491,Z,.039,.68,2.606)
     box(chrome,s*2.377,.165,Z,.046,.046,2.605)
     box(c,s*2.409,2.736,Z,.057,.241,2.605)
     if(!panel.blank){
      for(const sign of signs){
       const z0=Z+sign*.883
       box(ink,s*2.509,1.612,z0,.205,1.48,.099)
       box(ink,s*2.509,1.616+sign*.663,Z,.205,.091,1.784)
       box(chrome,s*2.397,1.612,z0,.048,1.446,.037)
       box(chrome,s*2.397,1.616+sign*.69,Z,.048,.047,1.81)
      }
      rolled(iron,s*2.36,.912,Z,.17,.062,1.985)
      box(chrome,s*2.518,1.619,Z,.046,1.352,.042)
     }else{
      box(c,s*2.62,1.57,Z,.064,1.49,2.578)
      if(Math.abs(panel.j)===3){
       picture('express',s*2.659,1.566,Z,2.22,side(s))
       picture('ABCDE'[car+2],s*2.411,1.457,Z,1.283,side(-s))
      }else{
       for(let i=0;i<7;i++)box(c,s*2.654,1.543,Z+(i-3)*.312,.073,1.309,.11)
       picture('risk',s*2.409,1.52,Z,.88,side(-s))
      }
     }
    }
    box(iron,s*2.518,1.505,Z+1.298,.233,2.991,.061)
    if(!lite)for(let k=0;k<7;k++)box(chrome,s*2.393,.308+k*.367,Z+1.298,.027,.032,.031)
   }
   for(const offset of [-7.5,-4.63,-1.67,1.67,4.63,7.5]){
    if(plan.stairs.some(st=>Math.sign(st.x)===s&&Math.abs(z+offset-st.z-2.8*st.dir)<4.65))continue
    box(iron,a,2.84,z+offset,.22,.26,2.36)
    line(chrome,[s*2.11,2.685,z+offset-1.1],[s*2.11,2.685,z+offset+1.1],.037)
   }
  }
  for(const dz of [-6,-2,2,6]){
   const x=0,Z=z+dz
   rolled(ink,x,2.919,Z,.528,.145,2.517,.06)
   box(chrome,x,2.84,Z,.455,.043,2.422)
   for(const s of signs)light(0xffedc3,s*.101,2.81,Z,.117,.034,2.307)
   for(const j of [-1,0,1])box(iron,x,2.786,Z+j*1.058,.413,.039,.025)
  }
 }
 for(let i=-2;i<=2;i++)coach(i)

 function locker({x,y,z,w,h,d}){
  rolled(blue,x,y,z,w,h,d,.052)
  for(const s of signs){
   const Z=z+s*d*.5
   for(const j of signs){
    const X=x+j*w*.25
    rolled(ink,X,y,Z+s*.009,w*.468,h-.173,.087)
    rolled(iron,X,y,Z+s*.046,w*.456,h-.214,.069)
    for(const y0 of [y-.779,y+.837]){
     box(rubber,X,y0,Z+s*.093,w*.376,.255,.04)
     picture('fan',X,y0,Z+s*.116,w*.366,face(s))
     if(!lite)for(let n=0;n<5;n++)box(chrome,X,y0-.107+n*.05,Z+s*.121,w*.376,.016,.03)
    }
    const handleX=X-j*.472
    cylinder(chrome,handleX,y-.084,Z+s*.173,.022,.284)
    for(const k of signs)line(ink,[handleX,y-.084+k*.116,Z+s*.079],[handleX,y-.084+k*.116,Z+s*.173],.019)
    picture(j*s>0?'breaker':'pressure',X,y+.297,Z+s*.087,.853,face(s))
    const indicator=j*s>0?0xffb220:0x8bd2bc
    light(indicator,X-j*.138,y-.244,Z+s*.094,.149,.058,.027)
    for(let k=0;k<3;k++)box(ink,X+j*(.073+k*.111),y-.244,Z+s*.094,.073,.064,.027)
   }
   for(const j of signs)box(ink,x+j*(w*.5-.077),y,Z,.09,h-.081,.128)
   picture('caution',x,y-.99,Z+s*.129,.76,face(s))
  }
  for(const s of signs){
   for(const dz of [-.28,-.093,.093,.28])cylinder(chrome,x+s*(w/2+.036),y,z+dz,.049,h-.22)
   for(const k of signs)box(ink,x+s*(w/2+.073),y+k*.857,z,.063,.08,.825)
  }
 }
 function freight({x,y,z,w,h,d,kind}){
  const tall=h>1.5,layers=tall?2:1
  for(const s of signs)box(wood,x+s*w*.361,.051,z,.126,.102,d-.066,null,'cloth')
  box(wood,x,.132,z,w,.069,d,null,'cloth')
  for(let j=0;j<layers;j++){
   const h1=(h-.169)/layers,Y=.169+h1*(j+.5)
   const c=kind==='sack'?0x928262:j===1?0x9f835c:0x746f4b
   rolled(c,x,Y,z,w-.066,h1-.028,d-.048,.107,null,'cloth')
   for(const s of signs){
    const X=x+s*(w*.5-.018),Z=z+s*(d*.5-.015)
    box(ink,X,Y,z,.028,h1-.133,.137)
    box(ink,x,Y,Z,.115,h1-.133,.025)
    for(const k of signs){
     box(ink,x+s*w*.27,Y,z+k*d*.49,.066,h1-.014,.045)
     box(iron,X,Y,z+k*d*.34,.044,h1-.014,.048)
     box(iron,x,Y+k*(h1*.5-.055),Z,w-.052,.082,.055)
     box(iron,X,Y+k*(h1*.5-.055),z,.052,.082,d-.054)
     rolled(rubber,x+s*(w*.5-.065),Y+k*(h1*.5-.083),Z,.119,.142,.081,.022)
     if(!lite)box(chrome,x+s*w*.27,Y-.032,z+k*d*.498,.102,.087,.033)
    }
    box(ink,x+s*w*.27,Y+h1*.5-.016,z,.063,.026,d-.048)
    picture('parcel',x-s*w*.121,Y+.077,z+s*(d*.5+.015),w*.19,face(s))
    picture('parcel',x+s*(w*.5+.018),Y+.052,z+s*d*.142,d*.21,side(s))
   }
  }
 }
 function airHandler({x,y,z,w,h,d,kind}){
  const Y=y-h/2
  rolled(ink,x,Y+.106,z,w,.212,d,.047)
  rolled(kind==='vent'?0xb1b8b1:iron,x,y+.044,z,w-.069,h-.116,d-.069,.06)
  for(const s of signs){
   const Z=z+s*d*.5
   box(ink,x,y,Z,w-.22,h-.4,.045)
   const n=Math.round((h-.39)/.092)
   for(let i=0;i<n;i++){
    box(iron,x,Y+.255+i*.092,Z,w-.23,.044,.09,Q(-s*.38,0,0))
   }
   for(const j of signs){
    box(iron,x+j*(w*.5-.153),y,Z,.072,h-.33,.145)
    box(ink,x+s*(w*.5-.028),y,z+j*(d*.5-.123),.112,h-.136,.075)
   }
   picture('vent',x,Y+h-.132,Z+s*.043,Math.min(.75,w-.09),face(s))
   if(kind==='vent')picture('breaker',x+s*(w*.5-.021),Y+h*.6,z,.868,side(s))
  }
  const r=Math.min(w*.35,d*.422)
  cylinder(ink,x,Y+h-.009,z,r,.051,null,'hull',24)
  cylinder(rubber,x,Y+h+.022,z,r*.897,.022,null,'hull',24)
  for(let k=-4;k<=4;k++){
   const u=k*.184
   box(iron,x+u*r,Y+h+.042,z,.026,.015,r*1.813*Math.sqrt(1-u*u))
  }
  cylinder(chrome,x,Y+h+.058,z,r*.166,.026)
  for(const s of signs){
   box(iron,x,Y+h-.021,z+s*d*.436,w-.084,.058,.041)
   picture('caution',x,Y+.092,z+s*(d*.5+.023),.5,face(s))
  }
 }
 function bench({x,z,d,s}){
  const X=x+s*.035
  for(const k of signs){
   box(ink,x,.18,z+k*d*.382,.793,.36,.092)
   line(iron,[X+s*.33,.498,z+k*d*.477],[X-s*.23,.693,z+k*d*.477],.036)
  }
  for(let i=-1;i<=1;i++){
   const Z=z+.924*i
   rolled(0x286271,X,.41,Z,.871,.203,.889,.096,null,'cloth')
   rolled(0x377485,X-s*.376,.862,Z,.174,.703,.889,.068,Q(0,0,s*.115),'cloth')
   rolled(0xc49356,X-s*.292,1.08,Z,.069,.193,.471,.031,null,'cloth')
   if(!lite)for(const side of signs)box(ink,X+s*.028,.509,Z+side*.305,.668,.017,.012)
  }
 }
 function stairsWell(st){
  const s=Math.sign(st.x),dir=st.dir
  const a=st.z-dir*.49,b=st.z+5.4*dir,Z=(a+b)/2
  const signZ=st.z-1.027*dir
  box(ink,s*2.349,2.545,signZ,.164,.382,1.48)
  picture('climb',s*2.261,2.545,signZ,1.395,side(-s))
  box(gold,s*.496,3.2,Z,.061,.049,5.893)
  box(gold,s*1.551,3.206,a-dir*.049,2.164,.034,.091)
  // The side guard is along the wall. No handrail across a playable lane.
  for(let i=0;i<5;i++){
   const z=st.z+dir*(.09+i*1.321),y=1.027+.734*i
   line(iron,[s*2.383,y-.559,z],[s*2.383,y,z],.038)
   if(y>3.206)cylinder(iron,s*2.383,3.2+(y-3.2)/2,z,.032,y-3.2)
  }
  line(gold,[s*2.383,1.027,st.z+.09*dir],[s*2.383,3.963,st.z+5.374*dir],.052)
  const z=st.z+dir*5.45
  box(ink,s*2.426,3.556,z,.127,.707,.144)
  light(0xffb328,s*2.426,3.958,z,.116,.126,.12)
 }
 function bulkhead({x,y,z,w,h,d,kind}){
  box(iron,x,y,z,w,h,d)
  if(kind==='lintel'){
   for(const s of signs){
    const center=z+s*(d*.5+.013)
    box(ink,x,y,center,w-.071,h-.051,.081)
    picture('caution',x-1.147*Math.sign(z),y-.021,center+s*.048,1.18,face(s))
    light(0x8ed5bb,x-.45*Math.sign(z),y-.01,center+s*.054,.142,.088,.027)
   }
  }else if(kind==='gangway'){
   const s=-Math.sign(z)
   for(let k=-2;k<=2;k++)box(rubber,x-s*(w/2+.029),y,z+k*.123,.112,h,.068)
   for(const k of signs)box(gold,x-s*.502,y,z+k*.296,.08,h,.096)
  }else{
   rolled(blue,0,1.238,z-Math.sign(z)*.123,1.43,2.478,.103)
   picture('stencil',0,1.51,z-Math.sign(z)*.186,1.036,face(-Math.sign(z)))
   for(const s of signs){
    box(ink,s*1.643,1.487,z-Math.sign(z)*.107,1.108,.996,.066)
    box(iron,s*1.643,1.487,z-Math.sign(z)*.147,.951,.842,.063)
    light(0xfc502a,s*1.97,.72,z+Math.sign(z)*.119,.41,.146,.063)
   }
  }
 }
 for(const b of plan.parts){
  const {x,y,z,w,h,d,kind}=b
  group=carOf(z)
  switch(kind){
   case 'roof':{
    box(iron,x,y-.002,z,w,h-.004,d)
    for(let car=-2;car<=2;car++){
     const low=Math.max(car*carLength-carLength*.5,z-d/2),high=Math.min(car*carLength+carLength*.5,z+d/2)
     if(high-low<.0001)continue
     group=car
     deck(x,3.2,(low+high)*.5,w,high-low)
    }
    break
   }
   case 'equipment': locker(b);break
   case 'freight':case 'sack': freight(b);break
   case 'vent':case 'hood':airHandler(b);break
   case 'bench':bench(b);break
   case 'step':{
    box(iron,x,y,z,w,h,d)
    box(ink,x,h+.006,z,w-.013,.012,.348)
    box(gold,x,h-.02,z-b.dir*.172,w-.022,.079,.043)
    if(!lite)for(const s of signs)box(chrome,x,h+.015,z+s*.061,w-.046,.009,.02)
    break
   }
   case 'bellows':
    box(rubber,x,y,z,w,h,d)
    for(const dz of [-.09,0,.09])box(ink,x+Math.sign(x)*.104,y,z+dz,.038,h,.049)
    break
   case 'gangway':case 'lintel':case 'end':bulkhead(b);break
   case 'window':emit(flat,0xc4ebff,x,y,z,d,h,1,side(Math.sign(x)),'pane');break
   case 'skin':case 'post':case 'beam':case 'sill':
    box(ivory,x,y,z,w,h,d);break
  }
 }
 for(const st of plan.stairs){group=carOf(st.z);stairsWell(st)}

 // A repeating section is one steel bridge bay, with cast ballast plates,
 // fastening clips, a cable tray and independent catenary stanchions.
 group='bridge'
 const bay=span/2
 box(iron,0,-2.226,0,9.6,.51,span)
 for(const s of signs){
  box(ink,s*3.39,-3.474,0,.328,2.434,span)
  box(iron,s*3.39,-4.716,0,.658,.062,span)
  box(chrome,s*4.684,-1.917,0,.167,.159,span)
  box(ink,s*1.3,-1.748,0,.15,.217,span)
  box(chrome,s*1.3,-1.655,0,.218,.046,span)
  box(ink,s*3.218,-1.876,0,.576,.193,span)
  for(let k=-1;k<2;k++)box(iron,s*3.218+k*.14,-1.789,0,.069,.08,span)
  for(const y of [-.64,-1.36])box(iron,s*4.728,y,0,.078,.071,span)
  for(let k=-bay;k<bay;k+=3)box(iron,s*4.729,-1.31,k,.08,1.272,.106)
  box(iron,s*3.39,-14,0,2,20,1.64)
  for(const k of signs)line(iron,[s*3.39,-9,0],[s*3.39,-4.6,k*6],.48,false)
  // The insulators sit outside the jump envelope, on the non-playable
  // half of the bridge. These pieces never cast flashing shadows.
  for(const z of [-.289,.289])box(iron,s*4.18,3.401,z,.217,10.78,.185)
  for(let k=-2;k<8;k++)line(iron,[s*4.18,k,-.273],[s*4.18,k+1,.273],.055,false)
  box(iron,s*4.18,8.5,0,.34,.15,.756)
  box(red,s*4.18,.82,0,.381,1.98,.821)
  box(ivory,s*4.18,1.025,0,.392,.343,.836)
  line(iron,[s*4.18,6.82,0],[s*2.63,8.454,0],.104,false)
  for(const y of [7.63,7.74,7.85,7.96,8.07,8.18])cylinder(0x657865,s*1.068,y,0,.177,.084)
  cylinder(iron,s*1.068,8.034,0,.059,.866)
  box(ink,s*1.068,7.494,0,.034,.04,span)
  for(let i=0;i<8;i++){
   const at=j=>[s*1.068,7.94+.224*Math.cos(j*Math.PI*.25),6*j-bay]
   line(iron,at(i),at(i+1),.021,false)
  }
  if(!lite)for(let i=0;i<48;i++)box(chrome,s*3.212,-1.742,i-23.5,.642,.039,.039)
 }
 box(iron,0,8.443,0,8.691,.237,.688)
 box(iron,0,8.916,0,8.691,.157,.541)
 for(let i=0;i<14;i++)line(iron,[i*.6-4.2,8.47,0],[i*.6-3.6,8.91,0],.055,false)
 for(let z=-bay;z<bay;z+=lite?1.5:.75){
  box(0x60584e,0,-1.929,z,4.25,.148,.229)
  if(!lite)for(const s of signs)box(iron,s*1.3,-1.849,z,.444,.047,.168)
 }
 // Moving shoreline. The nearest silhouettes have their own parallax,
 // while very distant ridges barely move during a single exchange.
 const horizon=384,spruce=new T.PlaneGeometry(1,1,1,6)
 // A continuous sawtooth outline follows the angled lower branches. The
 // opposite sides of each bough have slightly different depths and heights.
 const foliage=[[0,.5],[.22,.15],[.12,.21],[.36,-.094],[.21,-.015],[.49,-.37],[.11,-.46]]
 for(let j=0;j<foliage.length;j++){
  const [w,h]=foliage[j]
  spruce.attributes.position.setXYZ(2*j,-w,h,0)
  spruce.attributes.position.setXYZ(2*j+1,w*.91,h-j*.009,.16*w)
 }
 spruce.computeVertexNormals()
 for(const s of signs){
  for(const layer of [0,1,2]){
   const base=layer===0?0x35535d:layer===1?0x5f7378:0x778794
   group='terrain'+layer
   const steps=lite?92:172,rows=8
   const g=new T.PlaneGeometry(1,1,steps,rows),p=g.attributes.position
   const r=rand()*5
   const shade=new Float32Array(p.count)
   for(let k=0;k<=rows;k++)for(let i=0;i<=steps;i++){
    const t=i/steps,a=t*tau,v=k/rows
    const rock=Math.sin(a*12+r+v)*.64+Math.sin(a*22+2*v)*.48+Math.cos(a*43-v)*.26
    const crest=29+9*Math.sin(a*2+r)+Math.sin(a*4+r)*2.5+Math.cos(a*3-v)*4+15*layer
    const X=s*(74+layer*41+(1-v)*28+3*Math.sin(a*4+r)+Math.sin(4*v+a*10)+rock)
    const j=k*(steps+1)+i
    p.setXYZ(j,X,-26+(1-v)*(crest+rock*1.25),horizon*(t-.5))
    shade[j]=.7+.54*v+.22*Math.cos(a*6+r-v)+.085*rock
   }
   g.setAttribute('shade',new T.BufferAttribute(shade,1))
   g.computeVertexNormals()
   emit(g,base,0,0,0,1,1,1,null,'far')
   if(!layer)for(let i=0;i<steps;i++){
    const h=3+rand()*4.6,x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(y<-12||rand()<.19)continue
    // Root each silhouette in an actual sampled point of the ridge, so
    // thinning the horizon on low settings leaves no trees in mid-air.
    emit(spruce,0x304a49,x,y+.18*h,z,h*.78,h,h*.62,side(s),'far')
    if(!lite)emit(spruce,0x324e4f,x-s*.56,y+.094*h,z+.98,h*.61,h*.81,h*.53,side(s),'far')
   }
  }
  group='terrain0'
  // Elevated shoreline beyond the water with retaining walls, a lit
  // lighthouse gallery and cargo cranes of the existing Foundry district.
  for(let i=-9;i<=9;i++){
   const z=i*20
   if(Math.abs(z)<53||Math.abs(z)>139)continue
   box(0x53616e,s*76,-20,z,14,9,20,null,'far')
   box(0x8a8f95,s*69,-15.66,z,.89,.88,20,null,'far')
   for(let j=-2;j<=2;j++)box(ink,s*68.74,-19.31,z+j*4,.79,6,.59,null,'far')
   // Container stacks break up the long quay. Leave crane clearances.
   if(Math.abs(z+108)<14||Math.abs(z-84)<14)continue
   const palette=[0x8c493f,0xa27347,0x485e61,0x425465,0x577061]
   for(const k of signs){
    const n=1+Math.floor(rand()*3)
    for(let j=0;j<n;j++){
     const c=palette[Math.floor(rand()*palette.length)]
     box(c,s*72,-14.18+j*2.68,z+k*5,2.51,2.65,9.87,null,'far')
     box(ink,s*70.72,-13+j*2.68,z+k*5,.073,.168,9.82,null,'far')
    }
   }
  }
  for(const z of [-108,84]){
   const X=s*78
   box(0x595f68,X,-20,z,23,9,29,null,'far')
   for(const k of signs){
    box(0x814b3c,X,-5,z+8*k,.67,22,.7,null,'far')
    line(0x814b3c,[X,-13,z+k*8],[X,8,z],.266,false,'far')
   }
   box(0x814b3c,X,4,z,1.1,.981,37,null,'far')
   line(0x814b3c,[X,4,z+18],[X,8,z],.196,false,'far')
   line(0x814b3c,[X,4,z-18],[X,8,z],.196,false,'far')
  }
 }
 group='terrain0'
 for(let j=0;j<7;j++)cylinder(j%2?0xb15837:ivory,-61,-22+j*4,-34,3-j*.17,4,null,'far',12)
 cylinder(ink,-61,4.41,-34,2.782,.43,null,'far')
 cylinder(0xffcd65,-61,5.58,-34,1.618,1.968,null,'lamp')
 cylinder(red,-61,6.89,-34,1.994,.664,null,'far')
 const motion=[]
 mats.far.side=T.DoubleSide
 for(const b of batches.values()){
  const g=b.geometry(),m=mats[b.name]
  let mesh
  if(typeof b.group==='number'){
   mesh=new T.Mesh(g,m)
   mesh.castShadow=!lite&&(b.name==='hull'||b.name==='cloth')
   mesh.receiveShadow=!lite&&b.name!=='lamp'
   mesh.matrixAutoUpdate=false
  }else{
   const bridge=b.group==='bridge'
   const count=bridge?(lite?9:11):3
   const width=bridge?span:horizon
   mesh=new T.InstancedMesh(g,m,count)
   const shift=new T.Matrix4()
   for(let i=0;i<count;i++)mesh.setMatrixAt(i,shift.makeTranslation(0,0,(i-(count>>1))*width))
   mesh.frustumCulled=false
   motion.push({mesh,width,speed:bridge||b.group==='terrain0'?1:b.group==='terrain1'?.55:.2})
  }
  mesh.name='express/'+b.group+'/'+b.name
  scene.add(mesh)
 }
 batches.clear();cache.clear()
 // Distant water uses two crossing bands of the game's own high-frequency
 // normal texture. Keep waves small so horizon motion remains comfortable.
 const drift=uniform(0)
 if(textures){
  estuarySky(scene)
  const waves=swell(),water=new T.MeshBasicNodeMaterial()
  const xz=positionWorld.xz.sub(vec2(0,drift))
  const a=texture(waves,xz.mul(vec2(.022,.016))).xy.sub(.5)
  const b=texture(waves,xz.yx.mul(vec2(.042,.067))).xy.sub(.5)
  const n=vec3(a.x.mul(.423).add(b.x.mul(.264)),1,a.y.mul(.49).add(b.y.mul(.216))).normalize()
  const v=cameraPosition.sub(positionWorld).normalize()
  const fresnel=dot(n,v).clamp(0,1).oneMinus()
  const spec=dot(n,v.add(vec3(-.74,.416,-.53)).normalize()).clamp(0,1).pow(72)
  water.colorNode=mix(vec3(.038,.101,.127),vec3(.278,.383,.414),fresnel.pow(2)).add(vec3(3.7,2.12,.84).mul(spec))
  const surface=new T.Mesh(new T.PlaneGeometry(850,850),water)
  surface.rotation.x=-half;surface.position.y=-23.98
  scene.add(surface)
 }
 let prev,progress=11
 return function updateTrain(cam,t,rescue,play=true){
  const dt=prev==null?0:Math.min(.2,Math.max(0,t-prev))
  prev=t
  if(!play&&Math.abs(cam.position.x)>4.18)progress=11
  else progress+=dt*trainBounds.speed*(play?1:.08)
  for(const {mesh,width,speed} of motion)mesh.position.z=(progress*speed+width*.5)%width-width*.5
  drift.value=progress
 }
}
