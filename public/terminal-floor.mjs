// The ground level is a single continuous terrazzo floor. Doors on both
// train platforms use flush steel thresholds. All coordinates are metres.
export function terminalFloor(g,W,D,box,circle,pool,random){
 const ink='#2e3946',ivory='#ecdbb7',brass='#d6a24c'
 const west='#275465',east='#8e4530'
 const tau=Math.PI*2
 function label(x,z,copy,size,color,a=0){
  g.save();g.translate(x,z);g.rotate(a)
  g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
  g.font='900 '+size+'px Arial';g.fillText(copy,0,0);g.restore()
 }
 function line(x,z,angle,col){
  g.save();g.translate(x,z);g.rotate(angle)
  for(const s of [-1,1]){
   g.save();g.rotate(s*.63)
   box(0,.63,.2,1.48,col);g.restore()
  }
  g.restore()
 }
 box(0,0,W*2,D*2,'#524a43')
 // Rectified limestone in the nave, slate and cream on the side halls.
 for(let x=-W;x<W;x+=2)for(let z=-D;z<D;z+=2){
  const j=x+1,k=z+1
  const shade=(Math.abs(j)>58?111:167)+Math.floor(random()*14)+(x+z)%4*2
  box(j,k,1.964,1.964,'rgb('+(shade+7)+','+shade+','+(Math.abs(j)>58?shade+6:shade-12)+')')
 }
 for(const s of [-1,1]){
  const region=s<0?west:east
  for(const x of [8,23,47,58,78,85]){
   box(s*x,0,.43,2*D,ink)
   box(s*x,0,.122,2*D,brass)
  }
  for(const z of [7,19,31,45,60]){
   box(0,s*z,2*W,.43,ink)
   box(0,s*z,2*W,.11,brass)
  }
  // Baggage and passenger directions use parallel tactile strips.
  for(const dz of [-1,1]){
   box(s*44,dz*1.91,75,.445,region)
   box(s*44,dz*2.35,75,.12,brass)
   box(s*36+dz*4.7,0,.86,2*D,ink)
   for(const k of [-1,0,1])box(s*36+dz*4.7+k*.22,0,.099,2*D,brass)
   box(s*36+dz*2.69,0,.27,2*D,'#fac450')
   box(s*36+dz*6.3,0,.19,2*D,region)
   for(const z of [-33,-11,11,33]){
    box(s*36+dz*3.64,z,.91,7.54,ivory)
    for(let j=-3;j<=3;j++)box(s*36+dz*3.64,z+j,.78,.47,region)
   }
  }
  // Train threshold sheets. Floor sounds use these same limits.
  box(s*36,0,5,2*D,'#535c62')
  for(const z of [-33,-11,11,33]){
   box(s*36,z,4.98,8.11,'#8e9597')
   for(let i=-11;i<=11;i++)box(s*36+i*.208,z,.064,8.08,'#505d60')
   pool(36*s,z,5,6,'255,185,108')
  }
  for(const z of [-58,-44,-33,-11,11,33,44,58]){
   for(const side of [-1,1]){
    const x=s*36+side*7.74
    box(x,z,2.38,4.2,region)
    label(x,z,s<0?'01':'02',1.98,ivory,-side*Math.PI*.5)
   }
  }
  for(const z of [-49,-35,-20,0,20,35,49]){
   line(s*49,z,s*Math.PI*.5,region)
   line(s*19,z,-s*Math.PI*.5,ink)
  }
  // Narrow braids border both sets of stairs. A coloured line runs to
  // the north/south crossing, never painted through the clock medallion.
  for(const t of [-1,1]){
   for(const [x,z,d] of [[14,10.5,-1],[53,10.5,-1],[25,39.5,1],[46,39.5,1],[67,48,1]]){
    const base=t<0?'#236572':'#ae4426'
    box(x*s,t*(z+d*.7),5,1.33,base)
    for(const a of [-1,1])for(let k=0;k<4;k++)box(x*s+a*(1.98-k*.36),t*(z+d*.7),.16,1,ivory)
    label(x*s,t*(z+d*.7),'2F',1.07,ivory,d*t>0?0:Math.PI)
   }
   const x=s*66,z=t*43
   g.save();g.translate(x,z)
   for(let i=-13;i<=13;i++){
    g.save();g.translate(1.2*i,11*t);g.rotate(Math.PI*.25)
    box(0,0,.74,.74,region);box(0,0,.38,.38,brass)
    g.restore()
   }
   g.restore()
   // Footprints of the ceiling lights on polished stone.
   for(const x of [10,24,47,69,84]){
    for(const z of [7,18,28,43,57])pool(s*x,t*z,5.3,7.4,x>58?'154,200,228':'255,194,135')
   }
  }
  // Hall mosaic, based on the destination wayfinding colour.
  circle(s*54,0,4.51,.26,region)
  for(let k=0;k<24;k++)circle(s*54,0,4.89,.3,k%2?region:brass,k*tau/24,(k+1)*tau/24)
  label(s*54,.25,s<0?'W':'E',3.26,region)
 }
 // A brass compass rose and dial directly under the hanging clock.
 circle(0,0,6.72,.34,ink)
 circle(0,0,6.35,.24,brass)
 circle(0,0,5.92,.19,ink)
 for(let k=0;k<60;k++){
  g.save();g.rotate(k*tau/60)
  box(0,-5.38,k%5?.127:.24,k%5?.42:.83,ink)
  if(!(k%5)){
   g.fillStyle=k%10?ink:'#aa7442'
   g.beginPath();g.moveTo(-.32,-1.14);g.lineTo(0,-4.6);g.lineTo(.32,-1.14);g.fill()
  }
  g.restore()
 }
 circle(0,0,1,.32,brass);circle(0,0,.58,.49,ink)
 pool(0,0,13,10,'254,216,140')
}
