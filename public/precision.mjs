// Exact ray against the swept segment and its two spherical end caps.
export function capsule(x,y,z,dx,dy,dz,ax,ay,az,bx,by,bz,r){
 const u=bx-ax,v=by-ay,w=bz-az
 x-=ax;y-=ay;z-=az
 const m=u*u+v*v+w*w,q=u*dx+v*dy+w*dz,h=u*x+v*y+w*z,j=dx*x+dy*y+dz*z,k=x*x+y*y+z*z-r*r
 const a=m-q*q,b=m*j-h*q,c=m*k-h*h
 const disc=b*b-a*c
 if(disc>=0&&a>1e-10){
  const d=(-b-Math.sqrt(disc))/a,s=h+d*q
  if(s>0&&s<m&&d>=0)return d
 }
 const cap1=j*j-k,cap2=(j-q)*(j-q)-(k+m-2*h)
 let dist=Infinity
 if(cap1>=0&&j<=0)dist=Math.max(0,-j-Math.sqrt(cap1))
 if(cap2>=0&&j-q<=0)dist=Math.min(dist,Math.max(0,q-j-Math.sqrt(cap2)))
 return dist
}
// Finite cylinder, including end caps, with an optional coaxial opening.
// For a sloped wall r(y) = r0 + slope*(y-lo), solve the conic in ray space.
export function spindle(x,y,z,dx,dy,dz,r,lo,hi,bore=0,slope=0){
 let hit=Infinity
 if(dy){
  for(let v of [lo,hi]){
   const t=(v-y)/dy,k=(x+t*dx)**2+(z+t*dz)**2
   if(t>=0&&k<=(r+slope*(v-lo))**2&&k>=bore*bore)hit=Math.min(hit,t)
  }
 }
 function wall(rad,dr){
  const o=rad+dr*(y-lo),a=dx*dx+dz*dz-(dr*dy)**2,b=x*dx+z*dz-o*dr*dy,c=x*x+z*z-o*o
  const h=b*b-a*c
  if(h<0)return
  const root=Math.sqrt(h)
  for(let t of Math.abs(a)<1e-10?[-c/(2*b)]:[(-b-root)/a,(-b+root)/a]){
   if(t>=0&&t<hit&&y+t*dy>=lo&&y+t*dy<=hi)hit=t
  }
 }
 wall(r,slope)
 if(bore)wall(bore,0)
 return hit
}
// Decorative pieces that stop shots have a separate spatial index. They don't
// create tiny navigation islands or make the player climb every bolt.
export function details({blocks,box,machines,rails,towers,cars,stairs,girders,rayBox,halfWidth,industry}){
 const cells=new Map()
 function add(l,lo,n,r,hi,s,hit,tag='metal'){
  let b={l,lo,n,r,hi,s,hit,tag}
  for(let i=Math.floor(l/8);i<=Math.floor(r/8);i++)for(let j=Math.floor(n/8);j<=Math.floor(s/8);j++){
   const id=i+j*64
   if(!cells.has(id))cells.set(id,[])
   cells.get(id).push(b)
  }
 }
 function slab(x,y,z,w,h,d,tag){
  add(x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2,null,tag)
 }
 function pipe(a,b,h,tag){
  add(...a.map((x,i)=>Math.min(x,b[i])-h),...a.map((x,i)=>Math.max(x,b[i])+h),
   (x,y,z,u,v,w)=>capsule(x,y,z,u,v,w,...a,...b,h),tag)
 }
 function column(X,Z,r,lo,hi,top=r,tag='metal'){
  const k=Math.max(r,top)
  add(X-k,lo,Z-k,X+k,hi,Z+k,(x,y,z,u,v,w)=>spindle(x-X,y,z-Z,u,v,w,r,lo,hi,0,(top-r)/(hi-lo)),tag)
 }
 for(const {a,b,r} of industry.braces)pipe(a,b,r)
 for(const b of blocks.slice()){
  const {x,z,y,w,d,h,tag}=b
  if(tag==='vessel'){
   const slope=(b.topRadius-b.baseRadius)/h
   b.hit=(px,py,pz,u,v,w)=>spindle(px-x,py,pz-z,u,v,w,b.baseRadius,b.lo,b.hi,0,slope)
   b.normal=(px,py,pz)=>{
    if(py>=b.hi-.0001)return [0,1,0]
    if(py<=b.lo+.0001)return [0,-1,0]
    const scale=Math.hypot(1,slope),r=Math.hypot(px-x,pz-z)*scale||1
    return [(px-x)/r,-slope/scale,(pz-z)/r]
   }
  }
  if(['coil','car','ring','tower','pipes','rail','ladle','roof'].includes(tag))b.noBullet=true
  if(tag==='pillar'||tag==='crane'){
   for(let side of [-1,1])box(x,y,z+side*d/2,w*1.34,h-.052,.09,'','flange')
   if(tag==='crane'){
    box(x,.36,z,2.6,.7,2.84,'','foot');box(x,1,z,2.34,1.7,2.56,'','foot')
   }else{
    box(x,.34,z,w*1.75,.68,d*1.6,'','foot')
    slab(x,.73,z,w*1.6,.12,d*1.5)
   }
  }
  if(tag==='pole')box(x,b.lo+.56,z,.362,1.12,.362,'','lampBase').radius=.185
  if(tag==='pipeRack'){
   box(x,.192,z,.58,.384,.62,'','foot')
   slab(x,.439,z,.54,.11,.58)
   for(let j=0;j<4;j++)slab(x,6.72+j*.56,(z+29*Math.sign(z))*.5,.37,.104,1.16)
  }
  if(tag==='stack'){
   const height=70-Math.round((x+15)/11)*6
   b.noBullet=true;b.radius=3.42
   column(x,z,3.42,0,height,1.93,'stack')
  }
  if(tag==='deck'||tag==='bridge')for(let side of [-1,1])slab(x+side*(w/2-.108),y-.23,z,.14,.36,d-.076)
  if(tag==='ladle'){
   column(x,z,1.6,4.6,7.4,2.1);column(x,z,2.17,7.255,7.485)
   slab(x,11,0,1.24,1.17,46)
   for(let side of [-1,1])pipe([x+side,7,z],[x+side,11,z],.063)
  }
 }
 for(const {x,z,len,y,along} of rails){
  const pt=(i,h)=>[x+(along?0:i),y+h,z+(along?i:0)]
  for(let h of [.58,1.08])pipe(pt(-len/2,h),pt(len/2,h),.036,'bar')
  let n=Math.ceil(len/2.5)
  for(let j=0;j<=n;j++){let k=j*len/n-len/2;pipe(pt(k,0),pt(k,1.1),.04,'bar')}
 }
 for(const s of stairs)for(let side of [-1,1]){
  const X=s.x+side*(s.w/2-.03),pt=(t,h)=>[X,s.y+s.rise*t+h,s.z+s.dir*s.n*.36*t]
  pipe(pt(0,-.14),pt(1,-.14),.117)
  for(let t=0;t<=1;t+=.25)pipe(pt(t,0),pt(t,1.06),.04,'bar')
  pipe(pt(0,1.06),pt(1,1.06),.043,'bar')
  for(let j=0;j<s.n;j+=2){
   const k=Math.min(2,s.n-j),a=pt((j+k/2)/s.n,.54)
   box(...a,.082,1.04,.36*k,'','rail').noBullet=true
  }
 }
 for(let {x,z,profile} of cars){
  slab(x,1.01,z,14.91,.59,2.95);slab(x,1.36,z,15,.175,3.2)
  for(let s of [-1,1])for(let k of [-6.6,-5.2,5.2,6.6])pipe([x+k,.54,z+s*.81-.15],[x+k,.54,z+s*.81+.15],.42)
  for(let i of [-5,0,5]){
   let X=x+i
   if(profile===0&&i===0)continue
   if(profile===1&&i===-5){
    for(let j=0;j<3;j++)for(let k=0;k<=2-j;k++){
     let Y=1.69+j*.44,Z=z-.53+k*.53+j*.265
     pipe([X-1.65,Y,Z],[X+1.65,Y,Z],.258)
    }
    continue
   }
   for(let k of [-1,1])slab(X+k*.95,1.66,z,.46,.44,2.6)
   add(X-1.33,1.46,z-1.243,X+1.33,4.12,z+1.243,
    (a,b,c,u,v,w)=>spindle(a-X,c-z,b-2.79,u,w,v,1.33,-1.243,1.243,.41),'coil')
  }
 }
 for(let z of [-29,29])for(let j=0;j<4;j++)pipe([3-halfWidth,7+j*.56,z],[halfWidth-3,7+j*.56,z],.23)
 for(const s of [-1,1])pipe([-55,9.09,5*s],[55,9.09,5*s],.066)
 for(let X of [35.5,40.5])for(let y of [-1.1,-1.85,-2.6])pipe([X,y,-48],[X,y,48],.25)
 for(let x of girders){
  for(let z of [50,70]){
   slab(x,16,z,42,2.02,1.54)
   for(let side of [-1,1]){
    let a=x+side*15
    pipe([a,10,z],[a-side*5,15,z],.37);pipe([a,9,z],[a,15,z+(z===50?6:-6)],.37)
   }
  }
  for(let side of [-1,1])slab(x+15*side,16,60,1.33,1.7,20)
  for(const side of [-1,1])for(const end of [-1,1])
   pipe([x+5+side,10,60+end*3],[x+5+side,17.5,60+end*3],.052)
  slab(x+5,9.87,60,3,.58,7);slab(x+5,17.8,60,4,1.3,22);slab(x+10,13.84,70,3,2.32,2.6)
 }
 for(let x=-60;x<60;x+=12)for(let z of [-25,0]){
  if(x===-24&&z===-25)continue
  const sn=Math.sin(.221),cs=Math.cos(.221)
  const b={l:-6.17,r:6.17,n:z,s:z+25,lo:-.13,hi:.13}
  add(x-.06,15.69,z,x+12.06,18.76,z+25,(a,y,c,u,v,w)=>{
   a-=x+6;y-=17.22
   return rayBox(a*cs+y*sn,y*cs-a*sn,c,u*cs+v*sn,v*cs-u*sn,w,b)
  },'roof')
 }
 for(let x of [-30,-28,-26,-24,-20,-18,-16,-14])box(x,13.68,-22.93,1.57,.92,.19,'','screen')
 for(let x of [-29,-27,-25,-19,-17,-15])slab(x,13.64,-23.38,.078,3.23,.118)
 for(let X of towers){
  add(X-17.48,5.68,-87.48,X+17.48,6,-52.52,
   (x,y,z,u,v,w)=>spindle(x-X,y,z+70,u,v,w,17.48,5.68,6,13.52),'ring')
  const bar=box(X,6.5,-70,27.68,1,27.68,'','rail')
  bar.noBullet=true
  bar.contact=(x,z,r)=>Math.abs(Math.hypot(x,z)-13.8)<r+.04
  for(let i=0;i<60;i++){
   let a=i*Math.PI/30,b=(i+1)*Math.PI/30
   const pos=(a,y,r)=>[X+r*Math.cos(a),y,-70+r*Math.sin(a)]
   for(let s of [-1,1])if(i%15>=3&&i%15<=12&&!(X===51&&i>=20&&i<=24)){
    pipe(pos(a,0,19.5),pos(a+s*.2,7,18.86),.286,'tower')
    for(let j=0;j<4;j++){
     let t=(2.835+j*1.19)/7
     const p=pos(a,0,19.5),q=pos(a+s*.2,7,18.86)
     box(p[0]+(q[0]-p[0])*t,t*7,p[2]+(q[2]-p[2])*t,.94,1.19,.94,'','brace').noBullet=true
    }
   }
   pipe(pos(a,7,13.8),pos(b,7,13.8),.04,'bar')
   pipe(pos(a,6,13.8),pos(a,7,13.8),.04,'bar')
  }
  if(X===51){
   const pos=(i,h,r)=>[X+Math.cos(i*Math.PI/30)*r,h,-70+Math.sin(i*Math.PI/30)*r]
   for(let i=19;i<25;i++){
    for(let h of [3.96,6.8])pipe(pos(i,h,19.06),pos(i+1,h,19.06),.174)
    for(let s of [-1,1])pipe(pos(i,5.38+s*1.42,19.06),pos(i+1,5.38-s*1.42,19.06),.085)
   }
   for(let i of [19,25])pipe(pos(i,0,19.42),pos(i,7,18.86),.327)
  }
  // The shell is hollow. Solve only its radial intersections, excluding end caps.
  for(let j=0;j<30;j++){
   let lo=7+j*1.72,hi=lo+1.72,rad=h=>11.83+.0069*(h-39)**2,k=rad(lo),slope=(rad(hi)-k)/1.72,r=Math.max(k,rad(hi))
   add(X-r,lo,-70-r,X+r,hi,-70+r,(x,y,z,u,v,w)=>{
    x-=X;z+=70
    const d=k+(y-lo)*slope,a=u*u+w*w-(slope*v)**2,b=x*u+z*w-d*slope*v,c=x*x+z*z-d*d,h=b*b-a*c
    if(h<0)return Infinity
    let best=Infinity
    for(let t of [(-b-Math.sqrt(h))/a,(-b+Math.sqrt(h))/a])if(t>=0&&y+t*v>=lo&&y+t*v<=hi)best=Math.min(best,t)
    return best
   },'tower')
  }
 }
 for(let {x,z,w,h,type} of machines){
  const b=blocks.find(k=>k.tag==='machine'&&k.x===x&&k.z===z)
  if(type==='bay'&&w===2.25){
   b.noBullet=true;b.radius=1.076;b.hi=2.988
   slab(x,.17,z,2.25,.34,2.25,'concrete')
   column(x,z,1.025,.34,2.82)
   for(let y of [.39,.64,1.95,2.7])column(x,z,1.076,y-.048,y+.048)
   column(x,z,1.02,2.708,2.988,.68);column(x,z,.25,2.975,3.235)
   pipe([x+.74,.03,z+.74],[x+.74,2.78,z+.74],.067)
  }else if(type==='divider'){
   // The wide stand sits below knee height. Above it only the panel and its stiffeners stop rounds.
   b.noBullet=true
   const orient=w>2?1:0
   const part=(u,y,v,a,f,d,tag)=>slab(x+(orient?u:v),y,z+(orient?v:-u),orient?a:d,f,orient?d:a,tag)
   part(0,.265,0,4.15,.53,1.44,'concrete')
   part(0,1.39,0,4.11,1.77,.42,'concrete')
   part(0,2.28,0,4.15,.12,.53)
   for(let s of [-1,1])part(s*1.81,1.37,0,.165,1.83,.65)
  }else if(type==='kiln'){
   b.radius=2.73;b.noBullet=true
   const base=box(x,.23,z,5.72,.46,5.72,'','foot')
   base.radius=2.86;base.noBullet=true
   column(x,z,2.86,0,.46,2.86,'concrete')
   for(let y of [1,2.34,4,5.9])column(x,z,2.82,y-.07,y+.07)
   for(let s of [-1,1]){
    pipe([x+s*2.04,.41,z+1.87],[x+s*2.04,6.13,z+1.87],.105)
    box(x+2.764*s,1.67,z,.344,1.258,1.258,'','port').noBullet=true
    slab(x+2.681*s,1.67,z,.146,1.258,1.258)
    for(const [a,c,r] of [[2.73,2.84,.577],[2.84,2.932,.434]]){
     add(x+Math.min(s*a,s*c),1.67-r,z-r,x+Math.max(s*a,s*c),1.67+r,z+r,
      (X,Y,Z,u,v,w)=>spindle(Y-1.67,s*(X-x),Z-z,v,u*s,w,r,a,c))
    }
   }
   column(x,z,2.7,0,5.9);column(x,z,2.7,5.9,8.1,1.1);column(x,z,.89,8.1,15)
   for(let h of [8.16,9.92,14.83])column(x,z,1.01,h-.07,h+.07)
  }else if(type==='pylon'){
   b.hi=.96;b.mat='';b.tag='concrete'
   for(let s of [-1,1])for(let t of [-1,1])box(x+s*2.36,1.8,z+t*2.36,.25,1.8,.25,'','brace').noBullet=true
   for(let j=0;j<9;j++){
    let y=1+j*3.7,r=2.4-.225*j
    for(let s of [-1,1])for(let t of [-1,1]){
     const p=[x+s*r,y,z+t*r]
     pipe(p,[x+s*(r-.225),y+3.7,z+t*(r-.225)],.11)
     pipe(p,[x-s*(r-.225),y+3.7,z+t*(r-.225)],.063)
     pipe(p,[x+s*(r-.225),y+3.7,z-t*(r-.225)],.063)
    }
   }
  }else if(type==='pump'){
   for(let s of [-1,1])column(x+s,z,.28,h*.67,h+.45)
   slab(x,h+.42,z,2.42,.54,.56)
  }else if(type==='transformer'){
   for(let j=-2;j<=2;j++){
    column(x+j,z,.171,3.81,4.68)
    for(let k=0;k<6;k++){
     const pt=t=>[x+j,4.7+2*t-.36*4*t*(1-t),z+2.1*t]
     pipe(pt(k/6),pt((k+1)/6),.03)
    }
   }
   for(let s of [-1,1])box(x+3*s,3.35,z+2.1,.18,6.7,.18,'','power')
   slab(x,6.68,z+2.1,6.2,.18,.17)
  }
 }
 return cells
}
