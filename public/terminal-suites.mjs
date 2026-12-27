// The third floor has a different use at each end of the station. All
// working surfaces sit on the same solids that stop the capsule and shots.
export function stationSuites(kit,signs,bulbs){
 const {box,link,tank,lite,glow,steel,cube,concrete}=kit
 const ink=0x182838,cream=0xe6cd9f,peach=0xffb46b,ice=0x86deed,brass=0xbb7b39,slate=0x465660,wood=0x6b3823
 const sides=[-1,1]
 function roof(b){
  const {x,y,z,w,h,d,lo}=b
  const east=x>0,s=Math.sign(x),panel=east?slate:wood,tint=east?ice:peach
  box(x,y,z,w,h,d,panel)
  box(x,lo-.035,z,w-.43,.067,d-.52,east?0x9ca6ac:0xcdad88,concrete)
  for(const j of sides){
   box(x+j*7.91,lo-.13,z,.135,.32,d,ink)
   box(x+j*7.89,lo-.27,z,.16,.111,d,tint,glow)
   box(x,lo-.13,z+j*9.89,w-.33,.32,.16,ink)
   for(const t of sides){
    const X=x+t*5.35,Z=z+j*7.91
    // Tension rods to the roof ribs and braces on the rear piers.
    link([X,y,Z],[X,20.26,Z],.22,slate)
    link([X,y+.06,Z],[X+t*1.43,16.72,Z],.154,brass,steel,cube)
   }
   box(x,13.91,j*9.58,7.27,.43,.54,panel)
   box(x,13.67,j*9.58,7.51,.12,.58,brass)
   box(x,13.02,j*9.58,5.87,1.27,.26,ink)
   signs.face(east?6:5,x,13.02,j*9.738,5.62,1.21,0,j)
   signs.face(east?24:25,x,13.02,j*9.425,5.62,1.21,0,-j)
   box(x,12.31,j*9.58,5.87,.117,.26,tint,glow)
   for(const k of sides){
    box(x+k*2.8,lo-.12,z+j*4.61,1.6,.25,8.71,ink)
    box(x+k*2.8,lo-.25,z+j*4.61,1.34,.075,8.53,tint,glow)
    bulbs.push([x+k*2.8,lo-.38,z+j*4.61,east?0x35657e:0x854515,3.45])
   }
  }
  if(east){
   for(let j=-6;j<=6;j++)box(x+j*1.15,lo-.071,z,.097,.143,d-.24,slate)
  }else{
   for(let j=-4;j<=4;j++)box(x,lo-.15,z+j*2,w-.24,.146,.188,wood)
   for(const j of sides){
    for(const t of sides){
     const X=x+s*5.39,Z=j*4.63+t*1.48
     tank(X,13.53,Z,.053,1.54,brass)
     tank(X,12.88,Z,.612,.27,wood)
     tank(X,12.69,Z,.57,.124,cream)
     box(X,12.62,Z,.31,.132,.31,peach,glow)
     bulbs.push([X,12.45,Z,0xa2541d,2.51])
    }
   }
  }
  // Inlaid brass mat at the landing. Leave the circular task footprint
  // clear and use the same palette as the two suites' light fittings.
  for(const j of sides){
   box(x+j*6.61,10.02,z,.099,.017,18.1,brass)
   box(x,10.02,z+j*8.92,13.1,.017,.08,brass)
  }
 }
 function wall(b){
  const {x,y,z,w,h,d,hi,lo}=b
  const east=x>0,s=Math.sign(x),wide=Math.abs(x)>70,trim=east?slate:wood
  box(x,y,z,w,h,d,trim)
  for(const side of sides){
   const X=x+side*(w*.5+.056)
   for(const v of [lo+.24,hi-.23]){
    box(X,v,z,.103,.29,d,ink)
    box(X+side*.027,v+.164,z,.037,.061,d,brass)
   }
   if(!wide){
    if(side===s){
     signs.face(east?6:5,X+side*.05,y+.11,z,d*.94,1.23,side,0)
    }else{
     signs.face(east?24:25,X+side*.05,y,z,d*.94,1.41,side,0)
    }
    continue
   }
   const interior=side!==s
   for(let j=-2;j<=2;j++){
    const Z=z+j*3.71
    box(X,y+.18,Z,.11,2.23,3.62,ink)
    if(!interior){
     signs.face(east?27:26,X+side*.077,y+.22,Z,3.57,1.55,side,0,.79)
     continue
    }
    if(east){
     signs.face(24+4*(j&1),X+side*.073,y+.28,Z,3.49,1.27,side,0,1.35)
     signs.face(j%2?17:16,X+side*.074,y-.68,Z,3.38,.612,side,0,1.09)
    }else{
     box(X+side*.075,y+.17,Z,.054,2.08,3.47,0x4a2117)
     for(const k of [-1,0,1]){
      const Y=y+.081+k*.58
      box(X+side*.093,Y,Z,.083,.086,3.47,brass)
      if(!lite)for(let i=-6;i<=6;i++){
       const c=[slate,cream,wood,brass][(j*5+k+i+24)%4]
       box(X+side*.141,Y+.203,Z+i*.237,.123,.31,.173,c)
      }
     }
    }
   }
   if(interior)box(X+side*.116,hi-.39,z,.12,.088,d-.32,east?ice:peach,glow)
  }
  if(wide)box(x,hi+.37,z,w,.75,d,trim)
 }
 function desk(b){
  const {x,y,z,w,h,d,hi}=b
  const east=x>0,t=Math.sign(z)
  box(x,y,z,w-.16,h,d-.085,east?slate:wood)
  box(x,hi-.089,z,w,.169,d,east?ink:brass)
  for(const j of sides){
   box(x,y-.38,z+j*d*.5,w-.22,.071,.07,brass)
   if(!lite)for(let i=-4;i<=4;i++)box(x+i*.424,y,z+j*d*.5,.053,h-.32,.052,east?ink:brass)
  }
  if(east){
   for(const k of [-1,0,1]){
    const X=x+k*1.36
    box(X,hi+.056,z+t*.23,1.24,.097,.532,slate)
    box(X,hi+.19,z+t*.277,.174,.292,.096,ink)
    box(X,hi+.364,z+t*.277,1.25,.364,.084,ink)
    signs.face(k===0?24:28,X,hi+.369,z+t*.217,1.181,.328,0,-t,1.2)
    box(X,hi+.048,z-t*.31,.95,.065,.336,slate)
    if(!lite)for(let i=-4;i<=4;i++)box(X+i*.087,hi+.092,z-t*.31,.063,.029,.271,ink)
    for(const i of [-1,1])box(X+i*.547,hi+.12,z+t*.21,.054,.04,.087,i===1?ice:peach,glow)
   }
  }else{
   for(const k of [-1,0,1]){
    const X=x+k*1.32
    tank(X,hi+.043,z,.73,.066,ink)
    tank(X,hi+.083,z,.41,.031,cream)
    tank(X,hi+.183,z,.244,.2,cream)
    tank(X,hi+.292,z,.193,.013,wood)
    tank(X+.148,hi+.197,z,.067,.081,brass)
   }
  }
 }
 return {roof,wall,desk}
}
