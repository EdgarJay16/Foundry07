// Starbay's repeatable façade kit. The authoritative footprint is kept intact:
// deep projections start above the movement capsule. The same bay formats
// fit ticket counters, twelve metre shops, and corner attraction buildings.
import * as T from 'three/webgpu'
import {quarter,galleryWidth,galleryHeight} from './park-zones.mjs'

const cream=0xffefc5,gold=0xf3af3b,brass=0xc78033,ink=0x142535,
 red=0xc73537,teal=0x138383,sea=0x19cecd,pink=0xed6691,
 warm=0xffbf5b,ice=0x78edff,vanilla=0xffdfa7,berry=0xc13561
const sides=[-1,1]
const modules=[
 {paint:red,trim:gold,light:warm,edge:cream,plinth:0x641c36,spacing:2.42},
 {paint:teal,trim:ink,light:ice,edge:0x97cac6,plinth:0x172833,spacing:2.37},
 {paint:0x252451,trim:brass,light:vanilla,edge:gold,plinth:0x311e38,spacing:2.94},
 {paint:berry,trim:0x66d9c7,light:0xff8fa6,edge:0xffddb4,plinth:0x91314b,spacing:1.98}
]
export function architecture({box,link,tank,ball,instance,glow,steel,V,bulbs,lite,stalls,canopy,attraction}){
 const bar=new T.BoxGeometry()
 const roof=new T.CylinderGeometry(.54,1,1,12,1)
 const turn=a=>new T.Quaternion().setFromAxisAngle(V(0,1,0),a)
 function sweep(make){
  const s=new T.Shape()
  make(s)
  return new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false,curveSegments:lite?5:9})
 }
 // Profile-library axes are a metre of span, a metre of rise, one of depth.
 const arch=sweep(s=>{
  s.moveTo(-.5,0);s.bezierCurveTo(-.48,1.29,.48,1.29,.5,0)
  s.lineTo(.435,0);s.bezierCurveTo(.4,1.04,-.4,1.04,-.435,0);s.closePath()
 })
 const scallop=sweep(s=>{
  s.moveTo(-.5,0);s.lineTo(.5,0);s.lineTo(.5,-.35)
  s.bezierCurveTo(.45,-1.17,-.45,-1.17,-.5,-.35);s.closePath()
 })
 const gable=sweep(s=>{
  s.moveTo(-.5,0);s.lineTo(.5,0);s.lineTo(.5,.93);s.lineTo(.32,.93);s.closePath()
 })
 const folded=new T.CylinderGeometry(0,1,1,8)
 function corner(b,x,z,i){
  const {hi:h}=b,k=modules[i],hero=b.tag==='pavilion'
  if(i===0){
   tank(x,h/2,z,.43,h,k.edge)
   for(const y of [.14,.67,h-.21,h+.1])tank(x,y,z,.56,.175,k.trim)
   tank(x,h+.57,z,.31,.96,k.paint)
   const a=hero?.97:.55
   instance(folded,steel,x,h+.89+a*.5,z,a*.62,a,a*.62,red)
   ball(x,h+1+a,z,.25,.26,.25,warm,glow)
  }else if(i===1){
   box(x,h/2,z,.39,h+.044,.39,ink)
   for(let y=.14;y<.85;y+=.28)box(x,y,z,.42,.139,.42,gold)
   box(x,h-.23,z,.57,.63,.57,teal)
   box(x,h+.11,z,.44,.12,.44,ice,glow)
  }else if(i===2){
   box(x,h*.5,z,.39,h+.046,.39,brass)
   for(const j of sides){
    box(x+j*.163,h*.5,z,.13,h+.25,.42,ink)
    box(x,h*.5,z+j*.163,.42,h+.25,.13,ink)
   }
   box(x,h*.51,z,.23,h*.91,.48,vanilla,glow)
   box(x,h*.51,z,.48,h*.896,.23,vanilla,glow)
   for(let j=0;j<3;j++)box(x,h+.18+j*.32,z,.85-.2*j,.32,.85-.2*j,j===1?brass:ink)
  }else{
   tank(x,h*.5,z,.481,h,cream)
   // Spiral ribbons are cut from a single pitched helix, not stacked bands.
   const n=Math.ceil(h*(lite?7:12)),pt=j=>[x+.222*Math.sin(j*h*5.32/n),h*j/n,z+.222*Math.cos(j*h*5.32/n)]
   for(let j=0;j<n;j++)link(pt(j),pt(j+1),.153,j<n*.48?pink:berry)
   for(const y of [.25,h])tank(x,y,z,.63,.26,k.trim)
   ball(x,h+.4,z,.87,.92,.87,pink)
   ball(x,h+1,z,.49,.55,.49,sea)
  }
 }
 // A side has local coordinates (width, height, outward offset). Modules on
 // opposing faces are thus mirrored without putting lettering on backwards.
 function facade(b,nx,nz,i){
  const k=modules[i],h=b.h,w=nx?b.d:b.w
  const x=b.x+nx*b.w/2,z=b.z+nz*b.d/2
  const hero=b.tag==='pavilion',mid=h>3.9,display=nx?-Math.sign(b.x)===nx:-Math.sign(b.z)===nz
  const q=turn(Math.atan2(nx,nz))
  const P=(u,y,v)=>[x+nz*u+nx*v,y,z-nx*u+nz*v]
  const cube=(u,y,v,a,b,c,color,m=steel)=>box(...P(u,y,v),nx?c:a,b,nx?a:c,color,m)
  // East/west rails terminate at the inner edge of each north/south
  // return. This matters on the balcony, where all four tops are visible.
  const rail=(y,v,b,d,color,m=steel)=>cube(0,y,v,w+2*v+(nx?-d:d)-.004,b,d,color,m)
  const extrude=(shape,u,y,v,a,b,c,color,m=steel)=>instance(shape,m,...P(u,y,v),a,b,c,color,q)
  const W=w-.52,n=Math.max(1,Math.round(W/k.spacing)),span=W/n
  const top=Math.min(h-.09,2.64)
  rail(.27,.03,.45,.13,k.plinth)
  rail(.53,.06,.081,.105,k.edge)
  cube(0,1.12,.065,W,.14,.21,k.trim)
  cube(0,1.8,.027,W,1.28,.065,ink)
  cube(0,2.45,.075,W,.12,.17,k.edge)
  stalls.front(b,i,nx,nz,W,display)
  for(let j=0;j<=n;j++){
   const u=-W/2+j*span
   cube(u,1.51,.084,.143,2.06,.178,k.edge)
   if(i===2)cube(u,1.59,.19,.049,1.97,.063,k.light,glow)
   if(j===n)continue
   const c=u+.5*span
   // Lower storeys share a datum but use different panel rhythms.
   cube(c,.808,.058,span-.16,.443,.05,k.plinth)
   if(i===0){
    extrude(arch,c,2.05,.143,span,.78,.212,k.edge)
    cube(c,2.772,.336,.14,.24,.091,brass)
    cube(c, .8,.099,span-.34,.106,.05,gold)
   }else if(i===1){
    const lean=span*.38
    link(P(c-lean,.12,.162),P(c+lean,.984,.162),.127,ink,steel,bar)
    link(P(c+lean,.12,.164),P(c-lean,.984,.164),.11,ink,steel,bar)
   }else if(i===2){
    for(let j=-1;j<=1;j++)cube(c,.815+j*.122,.099,span-.32,.049,.064,brass)
   }else{
    for(const s of sides)ball(...P(c+s*.22,.82,.096),.236,.214,.236,s<0?k.trim:cream)
   }
  }
  const over=hero?1.16:mid?.74:.51
  if(i===0){
   // Victorian arcade with twin copper rails and pier-mounted lamps.
   rail(h-.13,.137,.113,.53,brass)
   if(h-top>.49)rail(top+.23,.137,.113,.53,brass)
   if(mid)for(let j=0;j<=n;j++){
    const u=-W/2+j*span
    ball(...P(u,2.91,.398),.164,.25,.164,warm,glow)
   }
   if(mid)for(let j=0;j<n;j++)extrude(arch,-W/2+(j+.5)*span,h-.16,.088,span,.61,.091,gold)
  }else if(i===1){
   // Exposed steel truss beneath a cantilevered timing gantry.
   rail(top,.19,.29,.68,ink)
   rail(top,.535,.053,.05,ice,glow)
   const Y=h+.165
   for(const y of [Y,Y+.63])rail(y,.025,.116,.264,ink)
   for(let j=0;j<n;j++){
    const c=-W/2+span*j
    for(const t of [0,1])link(P(c+t*span*.5,Y+t*.63,0),P(c+(t+1)*span*.5,Y+(1-t)*.63,0),.089,teal,steel,bar)
   }
   // Checkered flag band on a dark backing, not a generic warning strip.
   stalls.checks(...P(0,top+.204,.196),W,.244,nx,nz)
  }else if(i===2){
   // Multi-tiered marquee; lamps sit just outside the lip for a visible halo.
   for(let j=0;j<3;j++){
    const reach=over-j*.16
    rail(top+j*.168,reach*.5,.164,reach+.15,j===1?ink:brass)
    rail(top+j*.168,reach+.09,.053,.038,j===1?0xfe5b45:warm,glow)
   }
   for(let j=0;j<n;j++)bulbs.push([...P(-W*.5+(j+.5)*span,top-.02,over+.137),0xaf5219,1.54])
   if(mid)for(const s of sides)for(let j=0;j<3;j++){
    const y=hero?4.68:3.66
    const len=(hero?4.35:2.45)-j*.48
    const u=s*(w*.5-.315-j*.174)
    cube(u,y,.211,.16,len,.343,j===0?ink:brass)
    cube(u,y,.395,.062,len-.1,.048,j===2?0xe05a43:vanilla,glow)
   }
  }else{
   // Soft confectionery valance, contrasting piping and fluted apron.
   const count=Math.max(4,Math.ceil(w/.82))
   for(let j=0;j<count;j++){
    const u=-w/2+(j+.5)*w/count
    const stripe=j%2?cream:k.trim
    cube(u,top+.173,over*.45,w/count,.232,over,stripe)
    extrude(scallop,u,top+.22,over-.11,w/count,.48,.123,stripe)
   }
   rail(top+.337,over*.46,.114,over+.12,pink)
   if(mid){
    for(let j=0;j<count;j++){
     ball(...P(-w/2+(j+.5)*w/count,h+.026,.073),w/count*1.35,.63,.68,cream)
    }
   }
  }
  if(mid&&hero){
   const y=hero?4.14:3.685
   const span=Math.min(w*(i===2?.695:.815),7.54),height=Math.min(hero?1.34:1.02,span*.245)
   cube(0,y,.126,span+.23,height+.19,.211,k.edge)
   cube(0,y,.245,span+.105,height+.085,.074,ink)
   stalls.sign(b,i,...P(0,y,.294),span,height,nx,nz,display)
   if(display)bulbs.push([...P(0,y+height*.42,.421),i===1?0x195f91:0x663120,2.28])
  }else if(display&&mid){
   for(const s of sides){
    cube(s*W*.31,3.45,.147,W*.23,.114,.091,brass)
    ball(...P(s*W*.19,3.45,.161),.181,.181,.131,k.light,glow)
   }
   stalls.face(20+i,...P(0,3.47,.153),Math.min(2.64,W*.43),.62,nx,nz,.9)
  }
  if(h>4.2&&i!==3){
   const n=Math.floor(w/.63)
   for(let j=0;j<n;j++)cube(-w/2+(j+.5)*w/n,h-.29,.078,.121,.128,.163,k.light,glow)
  }
 }
 function roofline(b,i){
  const {x,z,w,d,h}=b,k=modules[i],hero=b.tag==='pavilion'
  box(x,h,z,w+.21,.179,d+.21,k.trim)
  if(i===0&&!hero){
   const r=Math.min(w,d)*.442
   if(h<=3.05){
    instance(roof,steel,x,h+.57,z,r,.91,r,red)
    tank(x,h+1.03,z,r*1.09,.112,gold)
   }else{
    for(const s of sides)canopy(x,h+.09,z+s*d*.239,r,1.72,red)
   }
  }
  if(i===1){
   // Sawtooth pits. The high bay carries an illuminated racing wing.
   const n=Math.max(1,Math.round(d/3.64))
   for(let j=0;j<n;j++){
    const Z=z-d/2+d*(j+.5)/n
    instance(gable,steel,x-w/2,h+.094,Z,d/n,h>3?1.48:.94,w,teal,turn(Math.PI/2))
    box(x,h+(h>3?.82:.56),Z-d/(2*n)+.007,w*.91,.138,.115,ice,glow)
   }
   if(hero){
    for(const side of sides){
     const X=x+side*2.82
     link([X,h,z-1.84],[X,h+3.67,z+.56],.39,brass,steel,bar)
     link([X,h,z+2.54],[X,h+3.67,z+.56],.31,ink,steel,bar)
     box(x+side*5.7,h+3.84,z+.56,.23,1.29,3.61,red)
    }
    for(const j of [0,1]){
     box(x,h+3.57+j*.48,z+.62+j*.39,11.49,.212,2.42,ink)
     box(x,h+3.57+j*.48,z-.61+j*.39,11.59,.109,.11,ice,glow)
    }
   }
  }
  if(i===2){
   for(let j=0;j<3;j++)box(x,h+.195+j*.416,z,w*(1-j*.195),.391,d*(1-j*.195),j===1?brass:k.paint)
  }
  if(i===3){
   const n=Math.max(2,Math.round(Math.max(w,d)/2.4))
   for(let j=0;j<n;j++){
    const f=(j+.5)/n-.5
    const X=x+(w>=d?w*f:0),Z=z+(d>w?d*f:0)
    ball(X,h+.22,Z,w>=d?w/n*1.31:w,.97,d>w?d/n*1.31:d,j%2?pink:cream)
   }
  }
  if(hero&&i!==1)attraction(x,z,k.paint)
 }
 // An east-west service arcade through each large venue. Side booths
 // supply real cover. Both entrances leave the full centre lane open.
 function arcade(b,i){
  const {x,z,w,d}=b,k=modules[i]
  const gap=galleryWidth*.5,Y=galleryHeight,wing=d*.5-gap
  for(const side of sides){
   const Z=z+side*gap
   box(x,Y/2,Z+side*wing*.5,w,Y,wing,k.paint)
   // Interior pilasters and recessed faces. No silhouette spans the lane.
   for(let j=-2;j<=2;j++){
    const X=x+j*1.96
    box(X,1.64,Z-side*.024,1.76,2.42,.077,k.plinth)
    stalls.interior(i,X,1.69,Z-side*.073,1.58,1.02,-side,j)
    for(const y of [1.1,2.26])box(X,y,Z-side*.094,1.71,.082,.098,k.trim)
    box(X-.908,1.58,Z-side*.047,.11,3.16,.117,k.edge)
    box(X,.36,Z-side*.08,1.84,.12,.13,k.trim)
   }
   // One side module consists of an entrance and a shop bay on each side.
   const X=x+w*.5*side
   for(const s of sides){
    const J=z+s*(gap+wing*.5)
    const inset=X+.08*side
    box(inset,1.42,J,.18,2.64,wing-.31,k.plinth)
    stalls.side(i,X+side*.181,1.53,J,wing-.56,1.06,side)
    for(const y of [.21,.96,2.1,2.68])box(inset+side*.104,y,J,.147,.106,wing-.22,k.trim)
    box(inset,1.72,z+s*(gap+.123),.24,3.44,.38,k.edge)
    box(inset+side*.128,1.59,z+s*(gap+.137),.047,2.82,.092,k.light,glow)
    if(i===2){
     for(let j=1;j<=3;j++){
      box(inset+side*.11,3.56,z+s*(d*.5-.14-j*.18),.21,5.29-j*.41,.14,brass)
      box(inset+side*.23,3.56,z+s*(d*.5-.14-j*.18),.048,5.13-j*.41,.057,warm,glow)
     }
    }
   }
   const head=Y+.058
   box(X+side*.17,head,z,.53,.32,d+.27,k.edge)
   box(X+side*.411,head-.072,z,.086,.065,d+.33,k.light,glow)
   if(i===0){
    instance(arch,steel,X+.18*side,2.38,z,galleryWidth,.89,.26,k.edge,turn(side*Math.PI/2))
    for(let j=-3;j<=3;j++){
     const a=j*.341
     ball(X+.44*side,2.41+.82*Math.cos(a),z+gap*Math.sin(a),.11,.15,.147,warm,glow)
    }
   }else if(i===1){
    stalls.checks(X+side*.457,Y+.041,z,d-.43,.297,side,0)
    for(let j=-2;j<=2;j++){
     const shade=[red,red,gold,sea,sea][j+2]
     ball(X+.29*side,2.837,z+j*.54,.259,.28,.28,shade,glow)
     box(X+side*.14,2.97,z+j*.54,.35,.39,.34,ink)
    }
   }else if(i===2){
    for(let j=0;j<3;j++){
     box(X+side*(.3+j*.21),Y-.36+j*.164,z,.96,.16,d+.48-j*.05,ink)
     box(X+side*(.80+j*.21),Y-.356+j*.164,z,.056,.061,d+.51-j*.05,j===1?0xe84631:warm,glow)
    }
   }else{
    for(let j=0;j<12;j++){
     const J=z+(j-5.5)*d/12
     instance(scallop,steel,X+.47*side,Y+.13,J,d/12,.54,.14,j%2?cream:sea,turn(side*Math.PI/2))
     ball(X+.061*side,5.91,J,.66,.66,1.02,cream)
    }
   }
   const extra=i===2?.09:0
   box(X+side*.13,4.42+extra,z,.23,1.74,7.07,k.edge)
   box(X+side*.24,4.42+extra,z,.139,1.59,6.96,ink)
   stalls.sign(b,i,X+side*.326,4.42+extra,z,6.76,1.48,side,0,true)
   for(let j=-6;j<=6;j++)box(X+side*.06,5.63,z+j*.71,.171,.112,.108,k.light,glow)
   for(const s of sides)bulbs.push([X+side*.52,2.93,z+s*1.94,i===1?0x194c64:0xa1551d,1.86])
  }
  for(let j=-2;j<=2;j++){
   box(x+j*2.2,Y-.13,z,.32,.23,galleryWidth,k.plinth)
   box(x+j*2.2,Y-.26,z,.167,.058,2.53,k.light,glow)
  }
 }
 function cover(b){
  const {x,y,z,h,w,d}=b
  const i=quarter(x,z),k=modules[i],hub=Math.hypot(x,z)<15
  if(hub)return false
  box(x,y,z,w,h,d,k.plinth)
  const pad=i===1?ink:k.paint
  box(x,h-.089,z,w+.062,.181,d+.062,pad)
  box(x,.085,z,w+.05,.17,d+.05,ink)
  for(const s of sides){
   const X=x+s*(w/2+.037),Z=z+s*(d/2+.037)
   if(i===1){
    // Speed barriers use alternating plastic skins and a chequered ribbon.
    const n=Math.max(2,Math.round(w/1.53))
    for(let j=0;j<n;j++)box(x+w*((j+.5)/n-.5),y,Z,w/n-.023,h-.19,.093,j%2?cream:red)
    stalls.checks(x,y,Z+s*.065,w-.06,h*.27,0,s)
    box(X,y,z,.103,h-.27,d-.15,teal)
    for(const t of sides)box(X,y+t*.266,z,.12,.09,d,cream)
   }else if(i===2){
    // Flight trunks with latches, banding and a recessed brass handle.
    for(const t of sides){
     box(x,y+t*(y-.121),Z,w,.062,.075,brass)
     box(X,y+t*(y-.121),z,.075,.062,d,brass)
     box(x+t*(w/2-.26),y,Z,.157,h,.091,brass)
     box(x+t*(w/2-.26),y+.019,Z+s*.082,.214,.215,.092,ink)
    }
    box(X,y,z,.123,.29,.56,ink);box(X+s*.085,y,z,.093,.063,.39,brass)
    box(x,y,Z+s*.055,.59,.262,.07,ink);box(x,y,Z+s*.105,.36,.053,.06,brass)
   }else if(i===3){
    // Ribbon and cream-piped strawberry crates.
    box(x,y,Z,w,.21,.09,k.trim);box(X,y,z,.1,.21,d,k.trim)
    if(s<0){
     box(x,y,z,.32,h+.049,d+.15,k.edge)
     box(x,y,z,w+.16,h+.087,.32,k.edge)
    }
    for(const t of sides)tank(x+s*(w*.5-.07),y,z+t*(d*.5-.06),.27,h+.016,pink)
   }else{
    const count=Math.max(2,Math.round(w/1.44))
    for(let j=0;j<count;j++){
     const X=x+w*((j+.5)/count-.5)
     box(X,y,Z,w/count-.124,h*.63,.076,red)
     instance(arch,steel,X,y-.128,Z+s*.042,w/count-.143,.437,.046,brass,turn(s>0?0:Math.PI))
    }
    box(X,y,z,.1,.145,d,brass)
    for(const t of sides)box(x+s*(w*.5-.094),y+.09,z+t*(d*.5-.054),.236,h-.148,.19,gold)
   }
  }
  return true
 }
 function shop(b){
  const i=quarter(b.x,b.z),k=modules[i]
  box(b.x,b.y,b.z,b.w,b.h,b.d,k.paint)
  if(b.tag==='pavilion'){
   arcade(b,i)
   b={...b,h:b.hi}
  }
  for(const s of sides){
   if(b.tag!=='pavilion')facade(b,s,0,i)
   facade(b,0,s,i)
   for(const j of sides)corner(b,b.x+s*(b.w/2-.097),b.z+j*(b.d/2-.097),i)
  }
  roofline(b,i)
 }
 // Continue each district's trim around the outer walk. Keep the front
 // flush with the actual boundary so players can slide along its whole run.
 function perimeter(b){
  const along=b.w>b.d,nx=-Math.sign(b.x),nz=-Math.sign(b.z)
  const count=along?20:16,span=Math.max(b.w,b.d)/count
  for(let j=0;j<count;j++){
   const a=span*(j+.5-count/2)
   const X=b.x+nz*a,Z=b.z-nx*a,i=quarter(X,Z),k=modules[i]
   const P=(x,y,z)=>[X+x*nz+z*nx,y,Z-x*nx+z*nz]
   const trim=(x,y,z,w,h,d,c,m)=>box(...P(x,y,z),along?w:d,h,along?d:w,c,m)
   trim(0,b.y,-.066,span,b.h,.518,k.plinth)
   trim(0,1.83,.247,span-.02,2.64,.101,k.paint)
   trim(0,.52,.236,span,.12,.152,k.edge)
   trim(0,3.28,.228,span,.205,.19,k.trim)
   trim(-span/2+.14,1.74,.205,.27,3.48,.215,ink)
   trim(-span/2+.14,3.19,.302,.155,.34,.11,k.light,glow)
   if(i===1){
    stalls.checks(...P(0,2.71,.302),span-.28,.421,nx,nz)
   }else if(i===2){
    for(const s of sides)trim(s*2.95,1.88,.309,.091,2.6,.029,brass)
   }else if(!lite){
    const profile=i===0?arch:scallop
    for(const u of [-1,1])instance(profile,steel,...P(1.674*u,i===0?2.38:3.18,.298),3.34,.751,.024,k.edge,turn(Math.atan2(nx,nz)))
   }
   if(j%5===1){
    trim(0,1.63,.305,4.28,1.16,.019,k.trim)
    stalls.face(20+i,...P(0,1.63,.321),4.06,.99,nx,nz,.89)
   }
  }
 }
 return {shop,cover,perimeter}
}
