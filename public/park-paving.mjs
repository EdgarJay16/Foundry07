// Theme-scale paving and guidance lines, drawn into the same atlas as
// ambient occlusion. Physics and the radius markers remain in world metres.
import {quarter} from './park-zones.mjs'

const tau=Math.PI*2
export function parkPaving(g,W,D,box,circle,rand){
 const ink='#293241',cream='#ffdec1',brass='#efb65c'
 function line(x1,z1,x2,z2,w,col){
  g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x1,z1);g.lineTo(x2,z2);g.stroke()
 }
 function tiles(x,z,w,h,size,row,cols){
  for(let i=0;i*row<h;i++)for(let j=0;j*size<w;j++)
   box(x+j*size,z+i*row,size-.054,row-.054,cols[Math.floor(rand()*cols.length)])
 }
 function plaza(){
  // Brick setbacks and a banded radial fan around the carousel.
  box(35,28,W,D,'#634747')
  tiles(4,4,W,D,1.4,.7,['#c27b62','#b67255','#bd886e','#a96255','#d89974'])
  g.save();g.translate(33,27)
  for(let j=0;j<32;j++){
   const a=tau*j/32
   g.fillStyle=j%2?'#d59575':'#993948'
   g.beginPath();g.moveTo(0,0);g.arc(0,0,19,a,a+tau/32);g.closePath();g.fill()
  }
  for(let i=1;i<=27;i++)circle(0,0,i*.69,.053,'#53333366')
  for(const r of [7,11.41,14.51,18.9])circle(0,0,r,.21,brass)
  for(let j=0;j<32;j++){
   g.save();g.rotate(tau*j/32+tau/64)
   g.translate(0,13);g.rotate(tau/8)
   box(0,0,1.12,1.12,'#712c46');box(0,0,.79,.79,cream)
   g.restore()
  }
  g.restore()
  for(let j=0;j<4;j++)circle(33,27,20.4+j*.48,.16,j%2?brass:cream)
 }
 function track(){
  // Paired straights, finish grid, painted kerbs and rubber laid into turns.
  box(35,28,W,D,'#686f73')
  for(let i=0;i<2;i++){
   const cx=i?58.5:10.64,from=i?15:10,to=i?53:38,middle=(from+to)/2
   for(const s of [-1,1]){
    box(cx+s*3.71,middle,.28,to-from,'#deece1')
    box(cx+s*4.24,middle,.69,to-from,'#277e81')
    for(let j=from;j<=to;j+=1.4)box(cx+s*4.92,j,.63,1.4,Math.floor((j-from+.1)/1.4)%2?'#d25642':cream)
    for(let j=from+1.8;j<to;j+=5.9)box(cx+s*1.77,j,.148,3.8,'#d3a43a')
   }
   for(let j=0;j<4;j++)for(let k=0;k<12;k++)box(cx+(k-5.5)*.6,28+j*.6,.6,.6,(j+k)%2?cream:ink)
   for(let j=0;j<8;j++){
    const x=cx-1.36+rand()*3.2
    line(x,from,x+rand()-.5,to,.09+rand()*.31,'#1916193a')
   }
  }
  for(let j=0;j<4;j++){
   const r=14+j*.36
   circle(33,27,r,.21,j%2?'#e2b342':'#40c4af')
  }
  for(let j=0;j<6;j++){
   circle(33+rand()*2,26+rand(),8+rand()*4,.21+rand()*.29,'#080e1759',-1,3.25)
  }
  for(let x=21;x<46;x+=2.72)for(let j=0;j<3;j++)for(const s of [-1,1])
   line(x-1.16,11+j*1.18+s*1.11,x,11+j*1.18,.32,'#edc051')
 }
 function palace(){
  // Black marble flagstones. The red carpet runs right up to the box office.
  box(35,28,W,D,'#423538')
  tiles(4,4,W,D,2,2,['#6c6277','#575065','#646074','#6a677a','#655a68'])
  for(let j=-3;j<=3;j++){
   const a=j*.55
   line(44,27,44-39*Math.cos(a),27+39*Math.sin(a),.134,brass)
  }
  for(let j=0;j<2;j++){
   g.save();g.translate(33,27);g.rotate(j*tau/4)
   box(-4,0,42,5.71,'#973545')
   for(const s of [-1,1]){
    box(-4,s*2.82,42,.25,'#edb768');box(-4,s*2.42,42,.089,cream)
    for(let k=-7;k<6;k++)box(k*3,s*2.12,.51,.177,'#dc865a')
   }
   g.restore()
  }
  for(let j=0;j<3;j++){
   const r=10.1+j*.52
   for(let i=0;i<4;i++)line(33+r*Math.cos(tau*i/4),27+r*Math.sin(tau*i/4),33+r*Math.cos(tau*(i+1)/4),27+r*Math.sin(tau*(i+1)/4),.21,brass)
  }
 }
 function bonbon(){
  // Interlocking candy terrazzo and a curved raspberry promenade.
  box(35,28,W,D,'#916678')
  g.save();g.translate(33,27);g.rotate(Math.PI*.25)
  for(let i=-24;i<=24;i++)for(let j=-24;j<=24;j++){
   const x=i*1.98,z=j*1.98
   box(x,z,1.91,1.91,(i+j)%2?'#73b9ab':'#edc6a5')
   if(!((i-j)%3))circle(x,z,.27,.34,'#b95e78')
  }
  g.restore()
  for(const [r,w,c] of [[12.3,7.72,cream],[12.3,6.93,'#c35178'],[12.3,5.93,'#ec8b9c'],[12.3,4.78,'#c75e7e']])circle(33,27,r,w,c)
  for(let i=0;i<31;i++){
   const a=i*tau/31,x=33+12.3*Math.sin(a),z=27+12.3*Math.cos(a)
   circle(x,z,.56,.37,cream);circle(x,z,.21,.32,'#f9c870')
  }
 }
 for(const s of [-1,1])for(const t of [-1,1]){
  g.save();g.scale(s,t)
  g.beginPath();g.rect(4.2,4.2,W-4.2,D-4.2);g.clip()
  ;[plaza,track,palace,bonbon][quarter(s,t)]()
  g.restore()
 }
 // Indoor passage mats and two contrasting threshold strips per arcade.
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const x=46*sx,z=28*sz,i=quarter(x,z)
  box(x,z,10,4,['#8d3241','#37454b','#852343','#be4a67'][i])
  for(const a of [-1,1]){
   box(x,z+1.43*a,10,.189,i===1?'#46dad5':brass)
   box(x+4.74*a,z,.25,4,cream)
   for(let j=-3;j<=3;j++)box(x+1.08*j,z+1.09*a,.24,.239,cream)
  }
 }
 // The neutral cross-shaped promenade always leads back to the wheel.
 for(const s of [-1,1])for(const d of [3.39,3.87,4.17]){
  box(0,s*d,W*2,d>4?.19:.087,d>4?brass:ink)
  box(s*d,0,d>4?.19:.087,D*2,d>4?brass:ink)
 }
 circle(0,0,6.85,13.7,'#505674')
 for(let j=0;j<32;j++){
  const a=tau*j/32
  line(6*Math.cos(a),6*Math.sin(a),13.53*Math.cos(a),13.53*Math.sin(a),.146,j%2?brass:'#89e2da')
 }
 for(const r of [7.15,7.54,12.84,13.47,13.88])circle(0,0,r,.155,cream)
}

// Individual heraldry is deliberately recognisable from any approach.
// The centre wheel keeps its compass. Sector medallions share only a rim.
export function seal(i,g,circle){
 const cream='#ffe4af',gold='#f1ad47',blue='#50dfce'
 const edge=[gold,cream,gold,gold,blue][i]
 circle(0,0,3,6,['#a33248','#e6ae97','#273956','#262045','#193e46'][i])
 for(const r of [5.45,5.92])circle(0,0,r,.18,edge)
 if(i===0){
  for(let j=0;j<16;j++){
   g.rotate(tau/16)
   g.beginPath();g.moveTo(0,.85);g.lineTo(-.78,4.75);g.lineTo(.78,4.75);g.closePath()
   g.fillStyle=j%2?cream:gold;g.fill()
   circle(0,4.89,.39,.45,j%2?cream:gold)
  }
  circle(0,0,.88,.49,gold);circle(0,0,.31,.58,cream)
 }else if(i===1){
  for(let j=0;j<6;j++){
   g.rotate(tau/6);g.beginPath();g.moveTo(0,0)
   g.bezierCurveTo(1.74,1.09,5.8,.37,5.12,1.61)
   g.bezierCurveTo(4.3,3.14,1.68,.8,0,0)
   g.fillStyle=j%2?'#c94571':'#1e9e9e';g.fill()
  }
  circle(0,0,.4,.74,cream)
 }else if(i===3){
  g.beginPath()
  for(let j=0;j<10;j++){
   const a=tau*j/10,r=j%2?2.17:5.23
   g.lineTo(Math.sin(a)*r,-Math.cos(a)*r)
  }
  g.closePath();g.fillStyle='#af3943';g.fill()
  g.strokeStyle=gold;g.lineWidth=.42;g.stroke()
  circle(0,0,1.29,.22,gold)
 }else if(i===4){
  g.translate(-1.48,0)
  for(let j=0;j<3;j++){
   g.beginPath();g.moveTo(-2.21,1.9);g.lineTo(.55,0)
   g.lineTo(-2.21,-1.9);g.strokeStyle=j===1?cream:blue;g.lineWidth=.75;g.stroke()
   g.translate(1.77,0)
  }
 }else{
  for(const r of [1.4,4.29,5])circle(0,0,r,.127,gold)
  for(let k=0;k<16;k++){
   const r=k%2?2.46:3.94
   g.beginPath();g.moveTo(0,r);g.lineTo(-.49,.96);g.lineTo(.49,.96);g.closePath()
   g.fillStyle=k%2?'#3d9797':'#ffc768';g.fill()
   g.beginPath();g.moveTo(0,r);g.lineTo(-.49,.96);g.lineTo(0,.96);g.fillStyle=cream;g.fill()
   g.rotate(tau/16)
  }
 }
}
