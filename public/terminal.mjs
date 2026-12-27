import {lampGlare} from './optics.mjs'
import {stationSigns} from './terminal-panels.mjs'
import {hall} from './terminal-hall.mjs'
import {stationSuites} from './terminal-suites.mjs'
import * as T from 'three/webgpu'

export function terminal(scene,kit){
 const {box,link,tank,steel,concrete,glow,lite,halo}=kit
 const signs=stationSigns(scene,lite),bulbs=[]
 const suites=stationSuites(kit,signs,bulbs)
 const dark=0x1d2f37,ink=0x13202b,cream=0xe0d8bd,leaf=0x76908e,slate=0x46606a,gold=0xefad4f
 const teal=0x236e78,oxide=0xbc4c2a,bronze=0xaa793c,gray=0x9aa19c
 const sides=[-1,1]
 const across=(x,y,z,w,h,d,c,m)=>box(x,y,z,d,h,w,c,m)
 const north=z=>z<0?teal:oxide,wing=x=>x<0?teal:oxide
 const tone=x=>x<0?0x86e9ee:0xffbe74
 const outline=new T.Shape()
 outline.moveTo(-.35,-.458);outline.lineTo(.35,-.458);outline.quadraticCurveTo(.458,-.458,.458,-.35)
 outline.lineTo(.458,.35);outline.quadraticCurveTo(.458,.458,.35,.458)
 outline.lineTo(-.35,.458);outline.quadraticCurveTo(-.458,.458,-.458,.35)
 outline.lineTo(-.458,-.35);outline.quadraticCurveTo(-.458,-.458,-.35,-.458)
 const shell=new T.ExtrudeGeometry(outline,{depth:.92,bevelThickness:.04,bevelSize:.042,bevelSegments:1,curveSegments:2})
 shell.translate(0,0,-.46)
 // Build the exposed half of a train on each side. All cross-platform
 // passages line up with the open, roofed vestibules in the collision kit.
 function train(b){
  const {x,y,z,w,h,d,tag,hi}=b
  if(tag==='vestibule'){
   box(x,y,z,w,h,d,slate)
   box(x,3.535,z,w-.26,.12,d-.09,cream)
   for(const s of sides){
    box(x+s*2.47,3.71,z,.085,.16,d,wing(x))
    box(x+s*1.1,3.43,z,.26,.099,d-.36,0xffdfaf,glow)
    bulbs.push([x+s*1.1,3.31,z,0x955a2a,3.58])
    // Full-height cab bulkhead seals the two door jambs.
    const Z=z+s*(d/2-.046)
    box(x,1.72,Z,4.2,3.4,.08,dark)
    box(x,1.58,Z-s*.06,2.04,3.14,.098,gray)
    box(x,1.64,Z-s*.13,.069,3.18,.06,ink)
    signs.face(x<0?18:19,x,2.96,Z-s*.176,2.72,.61,0,-s,.91)
    for(const t of sides){
     box(x+t*.52,1.91,Z-s*.144,.72,.88,.028,dark)
     box(x+t*1.87,1.62,Z-s*.137,.19,3.16,.1,gold)
    }
   }
   return
  }
  // Beltline glazing is recessed between chamfered shoulder and sill.
  box(x,y,z,w-.23,h-.05,d-.04,cream)
  box(x,hi-.096,z,4.28,.21,d-.05,gray)
  for(const s of sides){
   const X=x+s*2.44
   box(X,.55,z,.1,1.08,d-.01,wing(x))
   box(X,1.25,z,.12,.33,d-.01,cream)
   box(X,1.54,z,.108,.28,d-.03,wing(x))
   box(X,2.27,z,.097,1.22,d-.019,ink)
   box(X,3.16,z,.12,.6,d-.019,cream)
   box(X,3.56,z,.13,.216,d-.03,wing(x))
   box(X,3.74,z,.085,.162,d-.05,dark)
   for(const v of [1.12,3.46])box(X+s*.065,v,z,.063,.055,d-.03,gold)
   for(const k of [-1,0,1]){
    const Z=z+k*4.19
    signs.face(20,X+s*.068,2.27,Z,3.81,1.033,s,0,.84)
    if(!lite)box(X+s*.076,2.28,Z,.056,1.14,.087,dark)
   }
   for(const t of sides){
    const Z=z+t*(d/2-.22)
    box(X,2.33,Z,.131,2.48,.34,wing(x))
    box(X+s*.034,2.33,Z,.101,2.48,.085,gold)
    if(tag==='coach'){
     box(X+s*.06,1.21,Z,.052,.14,.12,0x52fdcc,glow)
    }
   }
   // Small rooftop louvers and ventilation grille.
   box(x+s*.96,4.18,z,1.49,.22,d*.62,leaf)
   if(!lite)for(let j=-7;j<=7;j++)box(x+s*.96,4.32,z+j*.5,1.31,.055,.25,slate)
   signs.face(x<0?7:8,X+s*.072,.55,z,2.32,.55,s,0,.86)
  }
  if(tag==='cab'){
   const s=Math.sign(z),Z=z+s*d/2
   box(x,1.98,Z,4.84,3.98,.04,cream)
   box(x,2.61,Z+s*.051,4.37,1.69,.093,dark)
   box(x,.86,Z+s*.04,4.46,.84,.072,wing(x))
   box(x,.28,Z+s*.084,1.29,.49,.128,ink)
   signs.face(x<0?7:8,x,3.18,Z+s*.116,2.08,.43,0,s)
   for(const j of sides){
    box(x+j*1.64,1.16,Z+s*.147,.63,.29,.17,0xff6742,glow)
    bulbs.push([x+j*1.64,1.17,Z+s*.31,0x9b3612,1.67])
   }
  }
 }
 function perimeter(b){
  const {x,y,z,w,h,d}=b
  const side=w<d,bar=side?across:box
  const nx=-Math.sign(x),nz=-Math.sign(z),S=side?d:w
  const point=(a,v,p)=>[x+a*nz+nx*p,v,z-a*nx+nz*p]
  bar(x,y,z,S,h,.65,side?slate:leaf,concrete)
  for(const Y of [1.19,5.44,9.76,14.87,16.38]){
   bar(...point(0,Y,.358),S,.31,.14,dark)
   bar(...point(0,Y+.16,.43),S,.089,.095,gold)
  }
  const n=side?14:18,pitch=S/n
  for(let i=0;i<n;i++){
   const a=(i+.5)*pitch-S/2
   const c=side?wing(x):north(z)
   bar(...point(a,2.97,.355),pitch-.29,5.12,.092,c)
   bar(...point(a,2.1,.43),pitch*.63,4.18,.071,slate)
   bar(...point(a,1.96,.498),pitch*.56,3.86,.069,ink)
   bar(...point(a,1.96,.549),.091,3.86,.064,gray)
   bar(...point(a,4.5,.49),pitch*.54,.126,.16,0xffd098,glow)
   bar(...point(a-pitch*.5+.19,8.16,.498),.36,16.3,.37,dark)
   if(i===2||i===n-3){
    signs.face(side?x<0?1:2:z<0?13:14,...point(a,3.43,.595),3.85,.83,nx,nz)
    bulbs.push([...point(a,4.37,.65),0x976039,2.5])
   }
   if(side){
    bar(...point(a,10.2,.48),pitch-.62,7.46,.25,i%4===2?0x466c7b:0x668391,glow)
    for(const v of [-1,0,1])bar(...point(a+v*2.21,10.2,.64),.16,7.46,.16,dark)
    for(const v of [-1,0,1])bar(...point(a,10.2+v*1.8,.682),pitch,.15,.16,dark)
    bar(...point(a,6.43,.71),pitch,.26,.76,bronze)
   }
  }
 }
 function kiosk(b){
  const {x,y,z,w,h,d,lo,hi,tag}=b
  const tall=tag==='ticker',lift=tag==='lift'
  const c=lo>3?north(z):wing(x),thin=Math.min(w,d)
  box(x,y,z,w-.08,h,d-.08,lift?gray:tall?slate:cream,lift?steel:concrete)
  for(const s of sides){
   const X=x+s*(w/2-.017),Z=z+s*(d/2-.017)
   for(const [Y,H,C] of [[lo+.14,.28,dark],[hi-.33,.58,c],[hi-.079,.134,bronze]]){
    const strip=C===bronze?.127:.083
    box(x,Y,Z,w,H,strip,C);box(X,Y,z,strip,H,d,C)
   }
   for(const j of sides)box(X,y,z+j*(d/2-.068),.13,h,.13,dark)
   for(const side of [false,true]){
    const nx=side?s:0,nz=side?0:s
    const span=side?d:w,width=span-.35
    const face=(id,Y,W,H,depth=.073,power=1)=>signs.face(id,x+nx*(w/2+depth),Y,z+nz*(d/2+depth),W,H,nx,nz,power)
    const panel=(Y,W,H,D,C,M)=> (side?across:box)(x+nx*w/2,Y,z+nz*d/2,W,H,D,C,M)
    if(span<thin+.1&&!lift&&Math.max(w,d)>thin*1.28){
     panel(y,width,h*.41,.066,ink)
     face(21,y,width-.09,h*.4,.053,.79)
     continue
    }
    if(lift){
     panel(y,width*.72,h-.35,.089,dark)
     panel(y-.14,width*.62,h-.76,.104,slate)
     panel(y-.14,.067,h-.76,.127,ink)
     if(s*(side?x:z)<0)face(11,hi-.48,Math.min(3.08,width),.55,.084)
    }else if(tall){
     panel(y,width,h-.69,.119,ink)
     const copies=Math.ceil(width/5.1)
     const cw=width/copies
     for(let k=0;k<copies;k++){
      const a=(k+.5)*cw-width/2
      const deck=lo>0,front=s*(side?x:z)<0
      const id=deck?Math.abs(x)===47.8&&front?z<0?3:4:z<0?26:27
       :Math.abs(x)===5?front?18:19:side&&front?16+Number(s>0):k%2?28:31
      signs.face(id,x+nx*(w/2+.084)+nz*a,y+.1,z+nz*(d/2+.084)-nx*a,cw-.08,Math.min(h-.92,cw*.34),nx,nz,1.04)
      if(!lite&&id===31)for(const t of [-1,1]){
       const dx=nx*(w/2+.092)+nz*(a+cw*t*.248),dz=nz*(d/2+.092)-nx*(a+cw*t*.248)
       box(x+dx,y-.49,z+dz,nx?.076:cw*.153,.119,nx?cw*.153:.076,gray)
      }
     }
    }else{
     panel(y,width,h*.44,.071,dark)
     panel(lo+.92,width,.121,.29,bronze)
     const id=lo>4?z<0?3:4:x<0?9:10
     if(s*(side?x:z)<0&&side===(w<d))face(id,hi-.42,Math.min(3.1,width),.55,.065)
     panel(hi-.84,width,.065,.149,tone(x),glow)
     if(!lite&&span>3.25)face(z>0?21:31,y,width-.14,h*.34,.06,.73)
    }
   }
  }
  if(!tall&&!lift)bulbs.push([x,hi-.79,z-Math.sign(z||1)*(d*.5+.2),x<0?0x287483:0x915323,2.39])
 }
 function pillar(b){
  const {x,y,z,w,h,d,lo,hi,tag}=b
  const stone=tag==='column'
  box(x,y,z,w*.93,h,d*.93,stone?cream:slate,concrete)
  for(const [Y,H,C] of [[lo+.273,.546,dark],[lo+.646,.12,bronze],[hi-.216,.421,dark],[hi-.52,.182,bronze]]){
   box(x,Y,z,w+.027,H,d+.027,C)
  }
  if(stone){
   for(const s of sides)for(const j of sides)box(x+s*.899,y,z+j*.899,.18,h,.18,slate)
   for(const s of sides){
    box(x,4.29,z+s*.96,1.49,2.95,.097,wing(x))
    box(x,5.86,z+s*.966,1.56,.12,.116,tone(x),glow)
    box(x+s*.96,4.29,z,.097,2.95,1.49,wing(x))
    if(!lite)for(const dir of [-1,1]){
     const X=x+dir*.54
     box(X,10.85,z+s*.941,.094,8.6,.044,bronze)
     box(x+s*.941,10.85,z+dir*.54,.044,8.6,.094,bronze)
    }
    if(s*z<0&&Math.abs(z)<20){
     const id=Math.abs(x)<=12?0:x<0?7:8
     signs.face(id,x,4.48,z+s*1.03,1.44,.5,0,s)
    }
   }
   box(x,16.44,z,2.6,.29,2.6,dark)
  }
 }
 function low(b){
  const {x,y,z,w,d,h,hi,lo,tag}=b
  if(tag==='cart'){
   // Baggage trucks: paired casters, rubber fenders, nested suitcases.
   box(x,lo+.29,z,w,.18,d,dark)
   for(const s of sides)for(const j of sides)tank(x+s*(w*.5-.25),lo+.11,z+j*(d*.5-.26),.25,.233,ink)
   const n=Math.ceil(w/1.35),D=(d-.08)*.5
   for(let i=0;i<n;i++)for(const j of [-1,1]){
    const X=x+((i+.5)/n-.5)*w,Z=z+j*D*.5
    const H=h-.38-.04*((j+i+4)%3)
    kit.instance(shell,steel,X,lo+.38+H/2,Z,w/n-.08,H,D-.046,[teal,bronze,oxide,slate][(i+j+4)%4])
    box(X,lo+.38+H*.55,Z,w/n-.067,.046,D-.036,dark)
    const Y=lo+.38+H
    for(const t of sides){
     box(X+t*.148,Y+.023,Z,.046,.073,.073,dark)
     box(X+t*.218,Y-.13,Z+j*(D*.5-.026),.093,.145,.044,cream)
    }
    box(X,Y+.071,Z,.31,.048,.071,ink)
   }
   return
  }
  box(x,y,z,w-.08,h,d-.08,gray,concrete)
  box(x,lo+.11,z,w,.219,d,ink)
  box(x,hi-.11,z,w+.02,.21,d+.01,slate)
  box(x,hi-.22,z,w,.047,d,bronze)
  for(const j of sides){
   const n=Math.ceil(w/1.14)
   for(let i=1;i<n;i++)box(x+(i/n-.5)*w,y,z+j*(d*.5-.026),.071,h-.38,.069,dark)
  }
 }
 function building(b){
  switch(b.tag){
   case 'stationWall':perimeter(b);break
   case 'stationRoof':break // replaced with the vault, not a second ceiling
   case 'suiteRoof':suites.roof(b);break
   case 'cab':case 'coach':case 'vestibule':train(b);break
   case 'pillar':case 'column':pillar(b);break
   case 'lift':case 'ticker':case 'office':kiosk(b);break
   case 'panelling':suites.wall(b);break
   case 'counter':case 'cart':b.lo===10?suites.desk(b):low(b);break
   default:return false
  }
  return true
 }
 function finish(){
  hall(scene,{...kit,bulbs,signs})
  // Prominent art-deco direction boards over both banks of stairs.
  for(const s of sides)for(const t of sides){
   const z=25*t,c=north(z)
   for(const x of [14,46]){
    const X=s*x
    box(X,9.18,z,6.48,1.56,.38,dark)
    box(X,10,z,6.51,.12,.41,c)
    box(X,8.36,z,6.51,.094,.39,gold)
    for(const s of sides){
     const dx=x<30?X+s*2.7:X+s*2.7-Math.sign(X)*42
     const height=16.62+(x<30?12.4:5.23)*Math.sqrt(1-(dx/(x<30?30:12))**2)
     link([X+s*2.7,10.05,z],[X+s*2.7,height,z],.089,ink)
     signs.face(t<0?3:4,X,9.18,z+s*.203,6.17,1.34,0,s)
    }
   }
   const X=36*s,Z=t*11
   box(X,5.68,Z,5.88,1.37,.24,ink)
   for(const j of sides){
    signs.face(s<0?7:8,X,5.68,Z+j*.146,5.44,1.16,0,j)
    link([X+j*2.29,4.01,Z],[X+j*2.29,4.98,Z],.12,dark)
   }
  }
  signs.finish()
  scene.add(lampGlare(bulbs,halo))
 }
 return {building,finish}
}
