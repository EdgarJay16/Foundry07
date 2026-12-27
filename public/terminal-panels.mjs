import {panelSheet,lettering} from './panels.mjs'

// One local atlas. The same names, numbers and colours appear on the floor,
// the destination signs, and the miniature network diagram inside each car.
export function stationSigns(scene,lite){
 const {paint,face,finish}=panelSheet(scene,lite,4,8)
 const paper='#f0e7cb',night='#122334',gold='#ffbd60',ice='#87f3e1',red='#c64022',blue='#246b76'
 const panels=[
  ['1F','中央钟庭','CLOCK COURT',night,gold],
  ['W','客运西厅','WEST HALL',blue,paper],
  ['E','邮运东厅','EAST HALL',red,paper],
  ['2F','北跨线桥','NORTH BRIDGE',blue,paper],
  ['2F','南跨线桥','SOUTH BRIDGE',red,paper],
  ['3F','观景茶座','SKY LOUNGE','#54432c',gold],
  ['3F','列车调度台','DISPATCH',night,ice],
  ['01','西站台','WEST PLATFORM',blue,paper],
  ['02','东站台','EAST PLATFORM',red,paper],
  ['W','售票处','TICKETS',night,ice],
  ['E','行包托运','BAGGAGE',night,gold],
  ['↕','升降机停运','LIFT CLOSED',night,gold],
  ['↑','跨线换乘','TRANSFER',night,ice],
  ['N','星港总站','STARPORT CENTRAL',night,gold],
  ['S','星港总站','STARPORT CENTRAL',night,gold],
  ['→','安全出口','EXIT',blue,paper]
 ]
 panels.forEach(([code,name,en,bg,light],i)=>paint(i,g=>{
  g.fillStyle=bg;g.fillRect(0,0,512,128)
  g.fillStyle=light;g.fillRect(14,12,112,104);g.fillRect(136,112,358,4)
  g.fillStyle='rgba(255,255,255,.06)';g.fillRect(0,0,512,44)
  lettering(g,code,70,69,code.length>1?62:78,bg,100)
  lettering(g,name,314,43,51,paper,327)
  lettering(g,en,314,90,23,light,323)
 }))
 const times=['08:21','08:32','08:45','09:02'],places=['星湾乐园','临海货场','白桦校区','星港总站']
 for(const i of [16,17])paint(i,g=>{
  g.fillStyle='#0b1722';g.fillRect(0,0,512,128)
  g.fillStyle='#264452';g.fillRect(8,7,496,25)
  const columns=[78,208,346,451]
  ;['发车时间','到达站','站台','状态'].forEach((t,j)=>lettering(g,t,columns[j],19,18,paper))
  for(let j=0;j<4;j++){
   const z=(j+i)%4,y=44+22*j
   g.fillStyle='#21343f';g.fillRect(9,y+10,493,1)
   ;[times[j],places[z],'0'+(z%2+1),j===0?'延误':'候车'].forEach((t,k)=>lettering(g,t,columns[k],y,17,k<2?paper:j===0?gold:ice))
  }
  g.fillStyle='rgba(0,0,0,.16)'
  for(let y=2;y<128;y+=3)g.fillRect(0,y,512,1)
 })
 for(const i of [18,19])paint(i,g=>{
  const base=i===18?blue:red
  g.fillStyle=paper;g.fillRect(0,0,512,128)
  g.fillStyle=base;g.fillRect(0,0,512,15);g.fillRect(0,60,512,6)
  for(let j=0;j<4;j++){
   const x=65+j*127
   g.beginPath();g.arc(x,63,10,0,Math.PI*2)
   g.fillStyle=j===3?base:paper;g.fill();g.strokeStyle=night;g.lineWidth=4;g.stroke()
   lettering(g,places[j],x,j%2?92:36,21,night,116)
  }
 })
 paint(20,g=>{
  const sky=g.createLinearGradient(0,0,0,128)
  sky.addColorStop(0,'#162439');sky.addColorStop(.45,'#34525e');sky.addColorStop(1,'#162736')
  g.fillStyle=sky;g.fillRect(0,0,512,128)
  for(let i=0;i<7;i++){
   const x=i*74
   g.fillStyle='#193440';g.fillRect(x,60,64,68)
   g.fillStyle='#d8d1b8';g.fillRect(x+7,62,51,12)
   g.fillStyle='#607b84';g.fillRect(x+6,57,52,6)
  }
  g.fillStyle='#ebd390';g.fillRect(0,10,512,6)
  g.fillStyle='#66848d44'
  for(let i=-120;i<512;i+=176){
   g.beginPath();g.moveTo(i,0);g.lineTo(i+100,0);g.lineTo(i+52,128);g.lineTo(i-48,128);g.fill()
  }
 })
 paint(21,g=>{
  g.fillStyle=night;g.fillRect(0,0,512,128)
  for(let j=0;j<3;j++)for(let k=0;k<12;k++){
   const x=12+k*41,y=8+j*40
   g.fillStyle='#314451';g.fillRect(x,y,35,35)
   g.fillStyle=k%4===2?gold:ice;g.fillRect(x+28,y+4,4,3)
   g.fillStyle='#142130';g.fillRect(x+5,y+9,5,18)
  }
 })
 paint(22,g=>{
  g.fillStyle=night;g.fillRect(0,0,512,128)
  g.fillStyle=gold
  for(let j=0;j<16;j++)g.fillRect(36+j*30,57,22,5)
  for(let i=-1;i<=1;i+=2){
   g.save();g.translate(256,62)
   for(const s of [-1,1]){
    g.save();g.translate(-218*i,0);g.rotate(s*i*.68)
    g.fillRect(-6,-4,11,40*s);g.restore()
   }
   g.restore()
  }
  lettering(g,'换 乘    TRANSFER',256,95,23,paper)
 })
 paint(23,g=>{
  g.fillStyle=night;g.fillRect(0,0,512,128)
  g.fillStyle=gold;g.fillRect(10,9,492,3)
  lettering(g,'星   港   总   站',256,54,62,paper)
  lettering(g,'S T A R P O R T   C E N T R A L',256,101,21,gold)
 })
 // The east suite is a live track diagram. The west suite is an older
 // tea bar. A few coherent non-verbal graphics replace repeated signs.
 paint(24,g=>{
  g.fillStyle='#0c2431';g.fillRect(0,0,512,128)
  for(let j=0;j<32;j++){
   g.fillStyle='#203448'
   g.fillRect(j*16,0,1,128);g.fillRect(0,j*16,512,1)
  }
  for(const y of [33,64,95]){
   g.strokeStyle=y===64?gold:ice;g.lineWidth=3
   for(const x of [14,139,264,389]){
    g.beginPath();g.moveTo(x,y);g.lineTo(x+117,y);g.stroke()
    g.fillStyle=paper;g.fillRect(x+59,y-3,7,7)
    if(y===64)continue
    g.beginPath();g.moveTo(x+43,y);g.lineTo(x+71,64);g.stroke()
    g.fillStyle=y===33?'#ff6651':ice;g.fillRect(x+4,y-10,15,7)
   }
  }
  lettering(g,'01',43,12,12,ice)
  lettering(g,'02',43,115,12,gold)
 })
 paint(25,g=>{
  const wash=g.createLinearGradient(0,0,512,0)
  wash.addColorStop(0,'#281918');wash.addColorStop(.5,'#713e21');wash.addColorStop(1,'#281918')
  g.fillStyle=wash;g.fillRect(0,0,512,128)
  g.lineWidth=2;g.strokeStyle=gold;g.strokeRect(12,11,488,106)
  for(const j of [-1,1])for(let i=1;i<=6;i++){
   g.beginPath();g.moveTo(256+j*104,62);g.lineTo(256+j*231,6+i*16);g.stroke()
  }
  g.beginPath();g.ellipse(306,67,18,12,0,0,Math.PI*2);g.stroke()
  g.beginPath();g.arc(256,46,48,0,Math.PI);g.fillStyle=paper;g.fill()
  g.fillRect(195,97,122,5)
  for(const x of [240,255,270]){
   g.beginPath();g.moveTo(x,41);g.quadraticCurveTo(x-13,34,x,21);g.stroke()
  }
 })
 for(const [id,bg,tint] of [[26,blue,ice],[27,red,gold]])paint(id,g=>{
  g.fillStyle=bg;g.fillRect(0,0,512,128)
  for(let k=0;k<3;k++){
   g.beginPath();g.moveTo(0,101+k*7)
   for(let x=0;x<512;x+=16)g.lineTo(x,75+k*14+Math.cos(x*.024)*14)
   g.strokeStyle=tint;g.lineWidth=4;g.stroke()
  }
  for(let k=0;k<12;k++){
   const x=10+42*k
   g.fillStyle=paper;g.fillRect(x,27,30,17)
   g.fillStyle=night;g.fillRect(x+3,30,24,9)
  }
  g.fillStyle=paper;g.fillRect(0,46,512,3)
 })
 paint(28,g=>{
  g.fillStyle=night;g.fillRect(0,0,512,128)
  for(const [x,w] of [[18,71],[149,208],[426,68]]){
   g.fillStyle='#417175';g.fillRect(x,9,w,110)
   g.fillStyle='#172838';g.fillRect(x+2,12,w-4,103)
   for(let y=19;y<112;y+=13){
    g.fillStyle=y%3===0?gold:ice;g.fillRect(x+9,y,w/4,5);g.fillRect(x+w*.44,y,w/2-6,5)
   }
  }
 })
 for(let i=0;i<2;i++)paint(29+i,g=>{
  const bg=i?red:blue
  g.fillStyle=bg;g.fillRect(0,0,512,128)
  for(let k=0;k<10;k++){
   const x=12+49*k
   g.beginPath();g.moveTo(x,23);g.lineTo(x+23,64);g.lineTo(x,105)
   g.strokeStyle=k%3?paper:gold;g.lineWidth=12;g.stroke()
  }
 })
 paint(31,g=>{
  g.fillStyle=night;g.fillRect(0,0,512,128)
  for(let k=0;k<4;k++){
   const x=8+127*k
   g.fillStyle='#182d3a';g.fillRect(x,16,116,94)
   g.fillStyle='#6cb3bd';g.fillRect(x+17,28,81,41)
   g.fillStyle='#0a1626';g.fillRect(x+29,79,58,12)
   g.fillStyle=gold;g.fillRect(x+24,101,68,3)
  }
 })
 return {face,finish}
}
