// Plant maintenance fittings, dimensions in metres. Tangential hardware stays
// inside the wall and pipe clearances of the service gallery.
import * as T from 'three/webgpu'
const PI=Math.PI

export function kiln({x,z,B,cyl,line,detail,smoke}){
 // Band plates and the tapered crown share their circumferences at 5.9 m.
 cyl('beam',x,2.95,z,2.7,5.9,36)
 cyl('beam',x,7,z,2.7,2.2,36,1.1)
 cyl('crete',x,.23,z,2.86,.46,36)
 cyl('black',x,.531,z,2.78,.142,36)
 for(const y of [1,2.34,4,5.9])cyl('iron',x,y,z,2.82,.14,36)
 cyl('black',x,11.55,z,.89,6.9,24)
 for(let h of [8.16,9.92,14.83])cyl('grate',x,h,z,1.01,.14)
 line('iron',[x,7.68,z+.97],[x,7.68,z+1.66],.159)
 line('iron',[x,7.66,z+1.66],[x,8.2,z+1.66],.159)
 cyl('grate',x,8.19,z+1.66,.213,.064,16)
 smoke.push([x,8.34,z+1.66,1.3])
 for(const s of [-1,1]){
  const X=x+s*2.04,Z=z+1.87,Y=1.67
  line('gold',[X,.41,Z],[X,6.13,Z],.105)
  for(const h of [1.31,4.38,5.99])cyl('grate',X,h,Z,.15,.136,12)
  // Recessed observation port, with a gasket and protected sight glass.
  const part=(c,offset,r,h)=>B(c,x+s*offset,Y,z,r,h,h)
  part('beam',2.681,.146,1.258)
  line('iron',[x+s*2.73,Y,z],[x+s*2.84,Y,z],.577)
  line('black',[x+s*2.84,Y,z],[x+s*2.915,Y,z],.434)
  B('light',x+s*2.923,Y,z,.027,.147,.516)
  detail(true)
  for(let k=0;k<8;k++){
   const a=k*PI/4
   B('grate',x+s*2.858,Y+.477*Math.cos(a),z+.477*Math.sin(a),.061,.076,.076)
  }
  for(let j=-2;j<=2;j++)B('grate',x+s*2.956,Y,z+j*.107,.048,.262,.032)
  for(let h of [1.24,4.32])B('iron',X,h,Z,.374,.085,.34)
  detail(false)
 }
 detail(true)
 for(let j=0;j<18;j++){
  const a=j*PI/9,u=Math.cos(a),v=Math.sin(a)
  B('iron',x+2.702*u,3.3,z+2.702*v,.072,5.16,.062,-a)
  for(let h of [1,2.34,4,5.9])B('grate',x+2.825*u,h,z+2.825*v,.064,.081,.083,-a)
  if(j%3===1)line('grate',[x+2.679*u,6,z+2.679*v],[x+1.107*u,8.1,z+1.107*v],.053,.109)
 }
 detail(false)
}
export function gallery({B,line,cable,emit,smoke}){
 const ring=new T.TorusGeometry(.196,.017,7,28)
 const xAxis=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),PI/2)
 const h=[-1.1,-1.85,-2.6]
 for(let side of [-1,1]){
  let x=38+side*2.5,w=38+side*2.92,wall=38+side*2.28
  const tint=side===1?0x9d523b:0x7c8991
  for(let j=0;j<19;j++){
   const z=j*5-46
   // Saddle bracket and cast flanges.
   B('beam',w,-1.966,z,.105,2.914,.163)
   for(let k=0;k<3;k++){
    const y=h[k]
    B('iron',(wall+w)*.5,y-.343,z,.764,.083,.16)
    line('iron',[w,y-.634,z],[x-side*.147,y-.376,z],.033,.08)
    line('black',[x,y,z-.032],[x,y,z+.012],.29)
    line('iron',[x,y,z-.081],[x,y,z-.018],.319)
    for(let i=0;i<5;i++){
     let a=PI*(i/4-.5),px=x-.288*Math.cos(a)*side,py=y+.288*Math.sin(a)
     line('grate',[px,py,z-.098],[px,py,z+.161],.022)
    }
    if((j+2*k)%5===0){
     line(k===1?'white':'gold',[x,y,z+.46],[x,y,z+.57],.255)
     line(k===1?'white':'gold',[x,y,z+.63],[x,y,z+.662],.255)
    }
   }
   if((j+(side>0?0:2))%4===1){
    let y=-1.91,z0=z+1.268
    // Gate valve, threaded stem, spokes and hand wheel.
    line('beam',[x,y,z0-.203],[x,y,z0+.203],.254)
    line('iron',[x,y,z0],[x-side*.263,y,z0],.142)
    line('beam',[x-side*.258,y,z0],[x-side*.273,y,z0],.188)
    line('grate',[x-side*.272,y,z0],[x-side*.313,y,z0],.047)
    let X=x-side*.299
    emit(ring,side>0?'red':'gold',X,y,z0,1,1,1,xAxis)
    for(let l=0;l<5;l++){
     let a=PI*2*l/5
     line('beam',[X,y,z0],[X,y+.196*Math.sin(a),z0+.196*Math.cos(a)],.013)
    }
    if(j%3===1)smoke.push([x-side*.31,y+.102,z0,.48])
   }
   // Wall skirting, inset drain grate and suspended communications trunk.
   B('iron',38+side*2.801,-3.83,z+1,.34,.31,4.986)
   B('black',38+side*2.28,-3.994,z+1,.273,.018,4.991)
   for(let i=0;i<4;i++)B('grate',38+side*(2.16+i*.078),-3.98,z+1,.024,.022,4.995)
   for(let i=0;i<16;i++)B('iron',38+side*2.278,-3.975,z-1.37+i*.312,.262,.018,.035)
   B('beam',38+side*1.389,-.831,z+1,.37,.057,4.998)
   B('iron',38+side*1.389,-.637,z,.064,.334,.052)
   for(let i=0;i<3;i++){
    let x=38+side*(1.246+i*.124)
    line(i===1?tint:'black',[x,-.745,z-1.5],[x,-.745,z+3.5],.053)
   }
   if(j<18&&j%4!==0)cable([wall,-.571,z],[wall,-.571,z+5],.25+.067*Math.sin(j*8),.028)
  }
 }
 for(let s of [-1,1]){
  const Z=11*s,X=38+1.35*s
  for(let face of [-1,1]){
   const z=Z+face*.265
   for(let x of [X-1.468,X,X+1.467])B('grate',x,-2.211,z,.142,3.42,.068)
   for(let y of [-3.71,-3.47,-1.11,-.82])B('iron',X,y,z,3.24,.093,.062)
   B('black',X-s*1.463,-2.15,z+.046*face,.197,2.47,.042)
   for(let i=0;i<9;i++)B('gold',X-s*1.463,-1.137-i*.25,z+face*.081,.19,.08,.013)
   B('iron',X-s*.918,-2.272,z+face*.066,.604,.78,.128)
   B('black',X-s*.918,-2.25,z+face*.142,.5,.424,.03)
   for(let i=-1;i<=1;i++)B(i===1?'cyan':'iron',X-s*.918+i*.12,-2.31,z+face*.161,.066,.048,.031)
  }
 }
}
export function bayHardware(f,len,width,h,seed,paint){
 // Face panels sit on a recessed gasket. Nothing bridges a gap between
 // mechanical details and the enclosure, even seen edge-on.
 const edge=width/2,y=h*.59,w=Math.min(.88,len*.195),height=h*.54
 const enamel=seed%3===1?0x77786b:paint
 for(let s of [-1,1]){
  const x=s*len*.32
  f(0x292926,x,y,edge-.039,w+.089,height+.046,.102)
  f(enamel,x,y,edge+.008,w,height,.037)
  for(let k of [-1,1]){
   const side=x-s*w*.384
   f('iron',x+s*w*.50,y+k*height*.31,edge+.039,.047,.126,.051)
   f(0xa59984,x+s*w*.501,y+k*height*.31,edge+.067,.025,.087,.014)
   f('black',side,y+k*.068,edge+.042,.047,.043,.055)
   f('grate',s*(len/2-.094),y+k*height*.34,edge+.02,.062,.061,.039)
  }
  f('iron',x-s*w*.384,y,edge+.079,.033,.183,.039)
  f('grate',x,y+height*.32,edge+.031,w*.59,.103,.019)
  const handle=x+s*w*.19
  if(s>0){
   f('black',handle,y,edge+.032,.133,.16,.027)
   f(seed%2?'red':'gold',handle,y,edge+.061,.067,.09,.057)
  }else{
   for(let j=0;j<4;j++)f('black',x,y-.13-j*.06,edge+.033,w*.55,.028,.027)
  }
 }
 f('iron',0,h*.43,edge+.019,len*.312,.044,.079)
 for(let i=-2;i<=2;i++)f('iron',len*.053*i,h*.61,edge+.018,.027,h*.354,.026)
}

// Shared dimensions in world.mjs keep the walk-surface, the ray cutouts
// and the model aligned. Fine hardware is culled with the near sectors.
export function works({industry,B,line,cyl,cable,truss,emit,detail,smoke,glows}){
 const sides=[-1,1]
 const tilt=a=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a)
 const rings=new Map()
 function collar(c,x,y,z,r,h,n=24){
  // An open band avoids coincident end caps across the tank walls.
  if(!rings.has(n))rings.set(n,new T.CylinderGeometry(.5,.5,1,n,1,true))
  emit(rings.get(n),c,x,y,z,2*r,h,2*r)
 }
 for(const {a,b,r,tint} of industry.braces)line(tint,a,b,r)
 for(const {x,z,side} of industry.shops){
  const paint=x>0?0x476167:0x894833
  for(let s of sides){
   const Z=z+6.84*s,gate=x+side*s*7.5
   B('beam',x,5.62,Z,31.16,.16,.43)
   B('iron',x,7.25,Z,31.22,.14,.41)
   for(let j=0;j<12;j++){
    const X=x-15.5+(j+.5)*31/12,lit=(j+(x<0?1:0)+s+side)%5===0
    B(lit?'light':'glass',X,6.43,Z,2.51,1.47,.074,0,lit?'window':'glass')
    B('iron',X-1.284,6.43,Z,.086,1.57,.206)
    B('beam',X,6.39,Z,2.55,.045,.127)
   }
   B('iron',x+15.44,6.43,Z,.097,1.57,.206)
   B(paint,gate,5.05,Z+s*.2,6.92,.68,.24)
   B('black',gate,4.663,Z+s*.19,6.82,.135,.19)
   for(let a of sides){
    // Reveal the jamb inside the opening, clear of the brick cut edge.
    const X=gate+3.244*a
    B('iron',X,2.31,Z,.148,4.62,.46)
    B('gold',X,1.08,Z,.17,2.16,.503)
    for(let h of [.36,.84,1.32,1.8])B('black',X,h,Z,.204,.241,.513,tilt(a*.27))
   }
   B('grate',x+15.34*s,3.95,z,.42,7.9,.36)
   B('beam',x+15.43*s,7.04,z,.38,.21,13.6)
   const vent=x+9*s
   B('iron',vent,9.015,z,2.47,.097,2.36)
   B('black',vent,8.33,z,2.4,.092,2.37)
   line('black',[vent,5.86,z],[vent,7.88,z],.051)
   line('beam',[vent,6.81,z-6.73],[vent,6.81,z+6.73],.09,.21)
   detail(true)
   for(let a of sides){
    for(let k=0;k<5;k++)B('iron',vent,8.42+k*.106,z+a*1.123,2.11,.054,.116)
    for(let j=0;j<9;j++){
     const X=gate-3.024+j*.754
     if(a>0)B('grate',X,5.04,Z+s*.324,.058,.67,.054)
     B('black',X,5.04+a*.23,Z+s*.365,.049,.057,.037)
    }
    for(let i=0;i<=30;i++){
     const X=x+i-15
     if(Math.abs(X-gate)<3.3)continue
     B('iron',X,3.448,Z+a*.144,.061,4.286,.061)
    }
    if(a>0)for(let i=-2;i<=2;i++)B('iron',x+15.51*s,6.31,z+i*2.32,.061,1.6,.087)
   }
   detail(false)
  }
  for(let j=-2;j<=2;j++){
   const X=x+j*6.2
   B('beam',X,7.63,z,.107,.42,13.37)
   for(let s of sides)if(Math.abs(j*6.2-side*s*7.5)>3.5)B('beam',X,4.19,z+s*6.704,.193,7.27,.255)
  }
  for(let s of sides){
   B('iron',x,5.83,z+s*5.22,1.1,.3,.98)
   B('black',x,5.71,z+s*5.22,.57,.36,.52)
   B('beam',x,6.67,z+5.22*s,30.6,.247,.33)
  }
  const winch=z+side*1.9
  B('beam',x,5.58,winch,1.087,.51,1.21)
  for(let s of sides)line('black',[x+s*.33,5.42,winch],[x+s*.29,4.02,winch],.026)
  B('gold',x,3.98,winch,.79,.41,.55)
  for(let k=-1;k<=1;k++)B('black',x+k*.23,3.98,winch,.109,.39,.565,tilt(-.29))
 }
 for(const {x,z,h,r,paint,storage} of industry.columns){
  const side=x>134?-1:1,X=x+side*(r+.36),bands=Math.ceil(h/3.8)
  for(let i=1;i<bands;i++)collar('iron',x,h*i/bands,z,r+.047,.093,32)
  cyl('iron',x,1.22,z,r+.092,.115,32)
  cyl('grate',x,h-.14,z,r+.12,.28,32)
  collar(storage?0xaf6b35:'white',x,h-1.24,z,r+.028,.48,32)
  if(!storage){
   collar(paint===0xab6943?0x634934:0xb35b39,x,h-2.03,z,r+.036,.92,32)
   const y=h*.55
   cyl('beam',x,y-.13,z,r+.73,.26,32)
   for(let j=0;j<12;j++){
    const a=j*PI/6
    const p=(ang,h,d)=>[x+Math.cos(ang)*d,h,z+Math.sin(ang)*d]
    line('gold',p(a,y,r+.64),p(a,y+1.08,r+.64),.043)
    for(let q of [.53,1.04])line('gold',p(a,y+q,r+.64),p(a+PI/6,y+q,r+.64),.04)
    if(j%2===1)line('iron',p(a,y-1.18,r-.04),p(a,y-.19,r+.66),.067,.12)
   }
   smoke.push([x,h+1.6,z,1.52])
  }else{
   for(let u of sides)line('iron',[x+u*.33,.38,z+r+.16],[x+u*.33,h+1.14,z+r+.16],.066)
   for(let j=.71;j<h+1;j+=.42)line('iron',[x-.33,j,z+r+.16],[x+.33,j,z+r+.16],.044)
  }
  const V=x+side*(r+.38),a=side<0?PI:0
  for(let Y of [.82,1.98,h*.79-.34])cyl('iron',X,Y,z,.232,.11,12)
  detail(true)
  for(let j=0;j<12;j++){
   const theta=j*PI/6,p=(d,y)=>[x+d*Math.cos(theta),y,z+d*Math.sin(theta)]
   B('grate',...p(r+.09,.75),.31,.43,.13,-theta)
   B('black',...p(r+.19,.541),.12,.05,.16,-theta)
   B('iron',...p(r+.19,.613),.086,.105,.09,-theta)
  }
  for(let H of [1.36,2.56]){
   const end=z+(H>2?-1:1)*.38
   line('grate',[V,H,z],[V,H,end],.092)
   line('iron',[V,H,end],[V+side*.24,H,end],.053)
   const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),a+PI/2)
   emit(new T.TorusGeometry(.171,.021,5,12),'red',V+side*.23,H,end,1,1,1,q)
   for(let j=0;j<3;j++)line('red',[V+side*.23,H,end],[V+side*.23,H+.16*Math.cos(j*PI*2/3),end+.16*Math.sin(j*PI*2/3)],.016)
  }
  detail(false)
 }
 for(const {x,z} of industry.hoppers){
  for(const y of [3.51,4.33])cyl('beam',x,y,z,1.4,.22,20)
  for(const y of [8.76,10.1,12.83,13.79])cyl('iron',x,y,z,4.36,.164,32)
  for(let j=0;j<12;j++){
   const a=j*PI/6,p=(d,y)=>[x+Math.cos(a)*d,y,z+Math.sin(a)*d]
   line('beam',p(1.29,4.47),p(4.26,8.82),.081,.136)
   line('beam',p(4.24,8.76),p(4.24,13.81),.095,.136)
  }
  for(let s of sides){
   B('beam',x,8.9,z+s*3.53,7.7,.48,.35)
   B('beam',x+s*3.53,8.91,z,.35,.51,7.56)
   B('gold',x+s*1.38,3.94,z,.25,.32,2.2)
   line('iron',[x+s*1.38,3.94,z-.84],[x,3.94,z-.84],.121)
  }
  B('grate',x,3.264,z,2.85,.216,1.61)
  detail(true)
  for(let i of sides)for(let j of sides){
   const X=x+i*3.53,Z=z+j*3.53
   for(let u of [-.31,.31])for(let v of [-.29,.29])B('iron',X+u,.821,Z+v,.084,.077,.089)
   B('gold',X,1.27,Z,.721,.41,.631)
   for(let t of [-.14,.14])B('black',X,1.27+t,Z,.736,.063,.652)
  }
  detail(false)
 }
 for(let s of sides){
  truss(-137+s*1.9,14.12,-17.91,35.82,1.1,true,'beam')
  for(let j=-17;j<=17;j+=1.52)B('beam',-137+1.57*s,16.71,j,.114,1.18,.151)
 }
 for(const {x,z} of industry.cranes){
  cyl('black',x,9.56,z,3.92,.34,32)
  cyl('gold',x,10.59,z,3.86,.22,32)
  for(let j=0;j<14;j++){
   const a=j*PI/7,p=(d,y)=>[x+Math.cos(a)*d,y,z+Math.sin(a)*d]
   line('beam',p(4.54,1.23),p(2.18,9.45),.121,.26)
   B('iron',...p(4.53,1.32),.28,.17,.23,-a)
  }
  for(let s of sides){
   const Z=z+s*2.34
   for(let k=0;k<5;k++){
    const at=(j,far)=>[x+2.8+(far?3.5:-2.65)*(1-j/5),13.8+j*2.516,Z]
    line('iron',at(k,k%2),at(k+1,!(k%2)),.127,.196)
   }
   for(let k=0;k<12;k++){
    const at=(j,upper)=>[x-2.2-j*2.05,upper?14.8+9.22*j/12:12+11.08*j/12,Z-s*1.51*j/12]
    line('gold',at(k,k%2),at(k+1,!(k%2)),.115,.19)
    if(s>0&&k%2===0){
     const p=at(k+1,false)
     line('iron',p,[p[0],p[1],z*2-p[2]],.123,.18)
    }
   }
   cable([x+2.8,26.38,Z],[x-26.8,24.02,z+s*.83],.74,.084)
   cable([x+2.8,26.38,Z],[x-16.55,20.18,z+s*1.46],.44,.073)
   line('black',[x-26.8,24.02,z+s*.64],[x-26.8,7.3,z+s*.64],.071)
   B('beam',x-26.8,6.83,z+s*.93,2.66,2.08,1.86)
   line('iron',[x-26.8,9.45,z+s*.64],[x-26.8,6.91,z+s*1.76],.129)
   B('iron',x+.62,13.04,z+s*2.96,6.05,1.14,.092)
   for(let j=0;j<6;j++)B('grate',x+.62,12.54+j*.19,z+s*3.03,5.94,.086,.094)
   B('grate',x+7.86,11.03,z+s*3.088,1.77,.46,.059)
   for(let j=-2;j<=2;j++)B('gold',x+7.86+j*.339,11.03,z+s*3.121,.162,.446,.026,tilt(-.34))
  }
  line('black',[x-26.8,23.5,z-.91],[x-26.8,23.5,z+.91],.752)
  line('iron',[x+2.8,26.38,z-2.63],[x+2.8,26.38,z+2.63],.565)
  B('grate',x-1.92,17.6,z+1.25,2.64,.185,2.81)
  B('glass',x-1.92,16.25,z+1.25,2.47,1.78,2.609)
  for(let s of sides)for(let t of sides)B('beam',x-1.92+s*1.16,16.25,z+1.25+t*1.27,.212,1.88,.118)
  B('light',x-2.42,13.74,z+2.982,.76,.328,.084)
  glows.push([x-2.42,13.74,z+3.04,0xff9837,3])
 }
}
