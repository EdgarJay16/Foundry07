// A single dimensional plan is used by the server, portable host and renderer.
// +Z faces the classroom windows. All heights and dimensions are in metres.
export const campusBounds={halfWidth:26,halfDepth:11,levelHeight:4}
export const campusSpawns=[
 {x:-12,y:0,z:9.64,yaw:-.42,pitch:-.086},
 {x:12,y:4,z:9.64,yaw:.42,pitch:-.086},
 {x:-11,y:8,z:9.64,yaw:.34,pitch:-.086},
 {x:11,y:12,z:9.64,yaw:-.34,pitch:-.086}
]
const view=(x,y,z,u,h,v)=>[x,y,z,Math.atan2(u-x,z-v),Math.atan2(h-y,Math.hypot(x-u,z-v))]
export const campusViews=[
 view(-.23,5.64,8.93,5.8,6.03,5.25),
 view(-16.95,1.62,-1.15,-8.4,1.76,.24),
 view(-12,1.6,9.46,-6.2,2.05,5.28),
 view(-19.23,5.57,-.25,-22,7.63,-10.564),
 view(24.3,1.59,9.63,21.55,1.29,3.57),
 view(-12.78,13.61,6.41,-16.31,13.382,5.59),
 view(6.77,13.77,-8.995,-1.21,8.83,-4.2),
 view(4.82,5.65,9.52,-3.91,5.38,3.1),
 view(-4.74,9.63,9.46,3.8,9.58,3.35)
]
export const campusBriefings=[
 ['南廊','South corridor','每间教室都有前后两扇门，靠窗一侧另有相互连通的侧门。','Each classroom opens onto the corridor twice. A second route links the windows.'],
 ['高三1班','Class 1, Grade 12','接力队的奖杯旁有通往二班的侧门。沿窗边穿行可以避开主走廊。','Use the side door by the relay trophies. Follow the windows to avoid the main corridor.'],
 ['西楼梯','West staircase','东、西两组双跑楼梯连接四层。留意半层平台的转角。','Two return stairs link all four floors. Watch the turn at each half landing.'],
 ['班主任办公室','Homeroom office','办公区连接主廊与窗边通道，书柜旁留有侧路。','The office connects the corridor and the window route, with a path past the cabinets.'],
 ['素描教室','Drawing studio','顶层三间美术教室摆放画架、颜料和石膏写生台。','Find easels, paints and plaster casts in the three top-floor studios.'],
 ['采光中庭','Atrium','环廊分两侧绕行。可以观察其他楼层，也要提防上方。','Take either side of the gallery. The open atrium gives views across floors.'],
 ['嘉豪工坊','Jiahao’s workshop','二层高三5班是机器人社的工坊。课桌之间视线断续，沿窗侧门可转进四班或六班。','Grade 12, Class 5 hosts the robotics club on floor 2. Use the window-side doors to reach Classes 4 and 6.'],
 ['合唱团教室','Choir classroom','三层高三8班夹在山行社与帆船队之间。走廊两扇门相隔数排课桌，换门打断追击。','Class 8 on floor 3 sits between the hiking and sailing clubs. Cut across the desks and leave by the other corridor door.']
]
// Wall graphics, shelf contents and furniture trims share one visual key.
export const societies=[
 ['接力队','秋季运动会','4 × 100 米接力赛',0xad432f,0xe8ae49],
 ['桦林诗社','校刊征稿','散文、短诗交给语文课代表',0x26675c,0xc6c578],
 ['观星小组','秋季星图','天黑后在北操场集合',0x284974,0xe1b55b],
 ['校园电台','午间一刻','留声机旁的点歌本',0x2d5e67,0xf4944b],
 ['嘉豪工坊','机器人社','嘉豪的循迹小车',0x285575,0xe7cb67],
 ['光影社','校园摄影展','九月的窗边',0x7e483d,0xeda867],
 ['山行社','地理调查','沿江岩层剖面记录',0x436148,0xdca141],
 ['合唱团','秋季音乐会','周五放学后排练',0x6b3953,0xe3a56f],
 ['帆船队','校际帆船赛','沿岸航线训练',0x245873,0xe66a44]
]
export const departments=[
 ['教学处','考务安排','上午  语文、数学','下午  英语、综合'],
 ['班主任办公室','班会备忘','周一  班干部碰头会','周五  社团成果汇报'],
 ['年级组办公室','年级组值班','上午  备课室巡查','下午  自习纪律检查'],
 ['广播站','播音值班','午间一刻  十二点半','放学音乐  五点十分'],
 ['地理教研室','野外调查','出发前领用罗盘','归还时核对数量'],
 ['生涯指导室','志愿咨询','周二  专业选择','周四  院校答疑'],
 ['美术教研室','写生安排','上午  石膏像素描','下午  静物色彩'],
 ['画材室','领用登记','画架按编号归还','水粉笔洗净后晾干']
]
const officeNames=Array.from({length:4},(_,i)=>[departments[2*i][0],departments[2*i+1][0]])
const studios=['素描教室','色彩教室','造型教室']
let cached
export function campusPlan(){
 if(cached)return cached
 const parts=[],rooms=[],stairs=[],rails=[],sites=[],lights=[]
 const solid=(kind,x,y,z,w,h,d,tag='wall',info={})=>{
  const p={kind,x,y,z,w,h,d,tag,...info}
  parts.push(p);return p
 }
 const plate=(x1,x2,z1,z2,y)=>solid('floor',(x1+x2)/2,y-.14,(z1+z2)/2,x2-x1,.28,z2-z1,'deck')
 const guard=(x,y,z,len,along=false)=>{
  rails.push({x,y,z,len,along})
  solid('guard',x,y+.68,z,along?.096:len,1.36,along?len:.096,'rail',{along})
 }
 const stair=(x,z,y,dir)=>{
  const w=3.62,n=10
  stairs.push({x,z,y,dir,w,n,rise:2})
  for(let i=0;i<n;i++)solid('tread',x,y+.2*i+.1,z+(i+.5)*dir*.36,w,.2,.36,'step',{dir})
 }
 const site=(x,y,z)=>sites.push({x,y,z})
 const light=(x,y,z)=>lights.push({x,y,z})
 function frontage(x,y,width,doors){
  const l=Math.max(-25.76,x-width/2),r=Math.min(25.76,x+width/2)
  let a=l
  for(const dx of doors){
   const door=x+dx,edge=door-.98
   solid('corridorWall',(a+edge)/2,y+1.36,1.08,edge-a,2.72,.24)
   a=door+.98
  }
  solid('corridorWall',(a+r)/2,y+1.36,1.08,r-a,2.72,.24)
  solid('clerestory',(l+r)/2,y+3.015,1.08,r-l,.59,.12,'glass')
  solid('lintel',(l+r)/2,y+3.515,1.08,r-l,.41,.24)
 }
 function room(x,f,width,name,kind,doors){
  const y=f*4
  const series=kind==='office'?2*f+(x>0?1:0):3*f+1+Math.round(x/12)
  rooms.push({x,y,f,width,name,kind,series,doors:doors.map(u=>x+u)})
  frontage(x,y,width,doors)
  light(kind==='office'?x-1.8:x,y,kind==='office'?3.9:5.67)
  if(kind==='office'){
   for(const a of [-1,1])for(const z of [4.14,7.18]){
    solid('officeDesk',x+a*1.81,y+.392,z,1.77,.784,.88,'furniture',{sign:a})
    solid('monitor',x+a*1.81-.1,y+1.132,z-.077,.565,.369,.057,'furniture')
    solid('officeChair',x+a*1.81,y+.505,z+.82,.624,1.01,.617,'furniture')
   }
   const s=Math.sign(x)
   solid('file',x+s*3.34,y+1.018,5.18,.63,2.036,5.1,'furniture',{sign:s})
   for(const [u,z] of [[0,2.47],[-2.16,6],[.14,6.26],[1.33,9.69]])site(x+u,y,z)
   return
  }
  solid('supply',x+5.49,y+.813,5.25,.61,1.626,4.81,'furniture')
  if(kind==='class'){
   solid('platform',x-4.73,y+.045,5.66,2.18,.09,5.8,'deck')
   solid('lectern',x-4.16,y+.601,5.57,.87,1.022,2.24,'furniture')
   for(const dx of [-2.23,-.35,1.53,3.41])for(const z of [2.71,5,7.39]){
    solid('desks',x+dx+.276,y+.435,z,1.134,.87,1.42,'furniture')
   }
  }else{
   solid('stillLife',x-4.31,y+.449,5.49,1.15,.898,3.36,'furniture')
   solid('cast',x-4.31,y+1.359,5.58,.61,.922,.63,'furniture')
   for(const dx of [-2.15,.3,2.75])for(const z of [3.33,7.22]){
    solid('easel',x+dx,y+.932,z,.85,1.864,1.043,'furniture')
    solid('stool',x+dx+.95,y+.235,z,.435,.47,.435,'furniture')
   }
   solid('paletteTable',x+1.42,y+.42,5.31,2.46,.84,.83,'furniture')
  }
  for(const [dx,z] of [[-4.33,2.12],[4.03,1.18],[-2.13,9.53],[2.1,9.53],[4.47,9.29]])site(x+dx,y,z)
 }
 // The slab leaves an open atrium and two U-shaped stairwells. The
 // half-landings run to the outside wall and never share a floor face.
 plate(-26,26,-11,11,0)
 for(let y of [4,8,12,16]){
  plate(-26,26,-3.6,11,y)
  const extent=y===16?26:18.26
  plate(-extent,extent,-11,-8.56,y)
  for(let s of [-1,1])plate(s===1?7.28:-extent,s===1?extent:-7.28,-8.56,-3.6,y)
 }
 for(let f=0;f<4;f++){
  const y=f*4
  for(const z of [-10.88,10.88]){
    solid('sill',0,y+.423,z,51.52,.846,.24)
    solid('outsideGlass',0,y+2.024,z,51.52,2.356,.064,'glass')
    solid('header',0,y+3.461,z,51.52,.518,.24)
  }
  for(const s of [-1,1]){
   const X=22*s
   solid('endWall',25.88*s,y+2,-7.3,.24,4,7.4)
   solid('endWall',25.88*s,y+1.86,3.7,.24,3.72,14.6)
   solid('stairSide',18.14*s,y+1.86,-7.18,.24,3.72,7.16)
   solid('spine',22*s,y+2,-5.4,.24,4,3.6)
   if(f<3){
    solid('stairSpandrel',22.01*s,y+3.86,-10.88,7.5,.28,.24)
    stair(20.07*s,-3.6,y,-1)
    stair(23.93*s,-7.2,y+2,1)
    solid('landing',X,y+1.86,-8.98,7.48,.28,3.56,'deck')
   }else guard(20.07*s,y,-3.52,3.6)
   if(!f)solid('store',23.93*s,1.9,-3.74,3.62,3.8,.28)
   if(f)guard(s*7.37,y,-6.08,4.96,true)
   solid('display',14.64*s,y+.93,-2.23,1.64,1.86,.676,'furniture')
   solid('pier',s*7.236,y+1.86,-3.706,.32,3.72,.238,'pillar')
   solid('pier',s*17.85,y+1.86,-3.706,.32,3.72,.238,'pillar')
   solid('fountain',s*15.16,y+.76,-10.43,.49,1.52,.474,'furniture')
   solid('planter',6.2*s,y+.427,.18,1.68,.854,.89,'furniture')
   solid('books',12.63*s,y+1.02,-6.09,3.19,2.04,.87,'furniture')
   solid('seat',16.72*s,y+.428,-8.21,.812,.856,3.13,'furniture',{sign:s})
   solid('notice',9.01*s,y+.746,-9.85,1.67,1.492,.61,'furniture')
   light(12*s,y,-1.18)
   for(const [u,z] of [[9.24,-4.68],[15.16,-9.42],[19.5,-1.18],[5.13,-9.63]])site(s*u,y,z)
  }
  if(f){
   guard(0,y,-3.49,14.76)
   guard(0,y,-8.67,14.76)
  }else{
   for(const x of [-4.73,4.73]){
    solid('atriumPlant',x,.458,-6.16,2.4,.916,1.9,'furniture')
    solid('trunk',x,2.483,-6.16,.186,3.134,.186,'furniture')
   }
  }
  for(const x of [-18,-6,6,18]){
   solid('roomWall',x,y+1.86,5.01,.24,3.72,7.62)
   solid('sideLintel',x,y+3.22,9.79,.24,1,1.94)
  }
  for(const i of [0,1,2])room((i-1)*12,f,12,f===3?studios[i]:'高三'+(3*f+i+1)+'班',f===3?'studio':'class',[-4.32,4.32])
  room(-22,f,8,officeNames[f][0],'office',[0])
  room(22,f,8,officeNames[f][1],'office',[0])
 }
 cached={parts,rooms,stairs,rails,sites,lights}
 return cached
}

// The movement envelope is deliberately continuous across paired desks.
// Rounds pass between the legs and through openings in the balustrades.
// These optional bases match the renderer's tilted drawing boards and
// wooden braces. Project only when the ray enters a furniture envelope.
function upright(dx,dy,dz){
 const k=1/Math.hypot(dx,dy,dz)
 dx*=k;dy*=k;dz*=k
 const t=1/(1+dy)
 return [1-dx*dx*t,-dx,-dx*dz*t,dx,dy,dz,-dx*dz*t,-dz,1-dz*dz*t]
}
function brace(a,b,width){
 const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
 return [a[0]+x/2,a[1]+y/2,a[2]+z/2,width,Math.hypot(x,y,z),width,upright(x,y,z)]
}
function fineHit(b,boxes){
 const shapes=boxes.map(([X,Y,Z,A,B,C,basis])=>({X,Y,Z,A:A/2,B:B/2,C:C/2,basis}))
 b.hit=(x,y,z,u,v,w)=>{
  x-=b.x;y-=b.lo;z-=b.z
  const dx=1/(u||1e-10),dy=1/(v||1e-10),dz=1/(w||1e-10)
  let best=Infinity
  for(const {X,Y,Z,A,B,C,basis:m} of shapes){
   const I=X-x,J=Y-y,K=Z-z
   const P=m?m[0]*I+m[1]*J+m[2]*K:I,Q=m?m[3]*I+m[4]*J+m[5]*K:J,R=m?m[6]*I+m[7]*J+m[8]*K:K
   const U=m?1/((m[0]*u+m[1]*v+m[2]*w)||1e-10):dx
   const V=m?1/((m[3]*u+m[4]*v+m[5]*w)||1e-10):dy
   const W=m?1/((m[6]*u+m[7]*v+m[8]*w)||1e-10):dz
   const l=(P-A)*U,r=(P+A)*U,a=(Q-B)*V,c=(Q+B)*V,n=(R-C)*W,s=(R+C)*W
   const t=Math.max(0,Math.min(l,r),Math.min(a,c),Math.min(n,s))
   if(t<best&&t<=Math.min(Math.max(l,r),Math.max(a,c),Math.max(n,s)))best=t
  }
  return best
 }
 // Align decals to the contacted part, including internal and sloped faces.
 b.normal=(x,y,z)=>{
  x-=b.x;y-=b.lo;z-=b.z
  let best=Infinity,out=[0,1,0]
  for(const {X,Y,Z,A,B,C,basis:m} of shapes){
   const I=x-X,J=y-Y,K=z-Z
   const P=m?m[0]*I+m[1]*J+m[2]*K:I,Q=m?m[3]*I+m[4]*J+m[5]*K:J,R=m?m[6]*I+m[7]*J+m[8]*K:K
   const a=Math.abs(P)-A,c=Math.abs(Q)-B,d=Math.abs(R)-C,t=Math.max(a,c,d)
   if(Math.abs(t)>=best)continue
   best=Math.abs(t)
   const i=a===t?0:c===t?1:2,s=Math.sign([P,Q,R][i])||1
   out=m?[s*m[3*i],s*m[3*i+1],s*m[3*i+2]]:[i===0?s:0,i===1?s:0,i===2?s:0]
  }
  return out
 }
}
export const deskSections=[[-.276,.74,0,.58,.064,1.42],[-.276,.636,0,.498,.15,1.34]]
for(const s of [-1,1]){
 deskSections.push([.303,.43,.355*s,.423,.054,.446],[.524,.754,.355*s,.058,.219,.438,upright(Math.sin(.084),Math.cos(.084),0)])
 for(const t of [-1,1]){
  deskSections.push([-.276+t*.215,.301,.627*s,.038,.602,.038])
  for(const q of [-1,1])deskSections.push([.301+t*.174,.206,.355*s+q*.181,.032,.412,.032])
 }
}
export function populateCampus({box,drop,lamp,stairs,rails}){
 const plan=campusPlan()
 for(const p of plan.parts){
  const {x,y,z,w,h,d,tag,kind}=p
  const b=box(x,y,z,w,h,d,tag==='deck'||tag==='step'?'crete':'panel',tag)
  b.campusRole=kind
  if(kind==='desks')fineHit(b,deskSections)
  if(kind==='trunk')b.radius=.093
  if(kind==='officeChair'){
   const list=[[0,.24,0,.071,.47,.071],[0,.483,0,.58,.128,.54],[0,.752,.261,.587,.517,.105,upright(0,Math.cos(.127),Math.sin(.127))]]
   for(const s of [-1,1])list.push([s*.275,.64,0,.045,.049,.341])
   for(let j=0;j<5;j++){
    const a=j*Math.PI*.4,X=.284*Math.cos(a),Z=.284*Math.sin(a)
    list.push(brace([X,.067,Z],[0,.099,0],.05),[X,.039,Z,.078,.078,.073])
   }
   fineHit(b,list)
  }
  if(kind==='officeDesk'){
   const X=p.sign*.524
   fineHit(b,[[0,.752,0,w,.064,d],[-.802,.36,0,.058,.72,.779],[.802,.36,0,.058,.72,.779],
    [0,.474,-.334,1.593,.48,.056],[X,.353,0,.436,.704,.741]])
  }
  if(kind==='stillLife'||kind==='paletteTable'){
   const a=kind==='stillLife'?.496:1.159,c=kind==='stillLife'?1.609:.354
   const list=[[0,h-.042,0,w,.084,d]]
   for(const s of [-1,1])for(const t of [-1,1])list.push([a*s,h/2,c*t,.079,h,.079])
   fineHit(b,list)
  }
  if(kind==='easel'){
   const tilt=a=>upright(-Math.sin(a),Math.cos(a),0)
   const list=[[.06,1.181,0,.061,.998,.858,tilt(.139)],[.104,1.189,0,.034,.971,.835,tilt(.139)],
    [.112,.661,0,.243,.072,1.04],[.011,1.686,0,.147,.081,.273],[-.042,1.112,0,.092,1.522,.096,tilt(.13)]]
   for(const s of [-1,1])list.push(brace([.349,0,.447*s],[-.117,1.738,.283*s],.068),
    brace([-.38,0,.293*s],[-.041,1.456,.327*s],.052),[.053,1.018,.31*s,.067,.067,.108])
   fineHit(b,list)
  }
  if(kind==='stool'){
   const list=[[0,.448,0,.434,.044,.434]]
   for(let j=0;j<3;j++){
    const a=j*Math.PI*2/3,s=Math.sin(a),c=Math.cos(a)
    list.push(brace([.186*s,0,.186*c],[.118*s,.44,.118*c],.038))
   }
   fineHit(b,list)
  }
  if(kind==='guard'){
   const list=[],len=p.along?d:w,n=Math.ceil(len/.98)
   const bar=(a,y,c,h)=>list.push(p.along?[0,y,a,.096,h,c]:[a,y,0,c,h,.096])
   for(let i=0;i<=n;i++)bar((i/n-.5)*(len-.066),.66,.053,1.32)
   for(const Y of [.137,.728,1.321])bar(0,Y,len,.074)
   fineHit(b,list)
  }
 }
 stairs.push(...plan.stairs)
 rails.push(...plan.rails)
 const types=[18,2,21,1,16,7,8,14,4,20,3,22,0,19,12,2,15,23,6,17,9,13]
 for(const [i,{x,y,z}] of plan.sites.entries())drop(x,z,types[i%types.length],y)
 for(const {x,y,z} of plan.lights)lamp(x,z,3.365,false,y,false)
}

const low=(pos,limit,a,b)=>pos+Math.min((limit-pos)*a,(limit-pos)*b)
const high=(pos,limit,a,b)=>pos+Math.max((limit-pos)*a,(limit-pos)*b)
// Project each batch conservatively through the actual slab openings.
// A depth-only or distance-only test pops furniture out of the atrium
// when a viewer steps sideways from the hall onto the gallery.
export function visibleCampusBatch(p,b,room){
 const {min,max}=b
 for(let h=3.86;h<15;h+=4){
  if(!((p.y<h&&min.y>h)||(p.y>h&&max.y<h)))continue
  const a=(h-p.y)/(min.y-p.y),c=(h-p.y)/(max.y-p.y)
  const near=low(p.z,min.z,a,c)-.21
  if(near>-3.6)return false
  const left=low(p.x,min.x,a,c)-.21,right=high(p.x,max.x,a,c)+.21
  const atrium=left<=7.28&&right>=-7.28&&high(p.z,max.z,a,c)>=-8.77
  if(!atrium&&left> -18.26&&right<18.26)return false
 }
 if(!room||min.z<1.2)return true
 if(p.z>1.21){
  const wall=room.x+(p.x>room.x?.5:-.5)*room.width
  if(Math.abs(p.x-room.x)<room.width*.5+.12)return true
  const a=(wall-p.x)/(min.x-p.x),c=(wall-p.x)/(max.x-p.x)
  if(high(p.z,max.z,a,c)<8.66)return false
 }else if(p.z<.86&&max.z<8.71){
  const a=(1.08-p.z)/(min.z-p.z),c=(1.08-p.z)/(max.z-p.z)
  if(high(p.y,max.y,a,c)>room.y+2.59)return true
  const left=low(p.x,min.x,a,c),right=high(p.x,max.x,a,c)
  for(const u of room.doors)if(left<=u+1.12&&right>=u-1.12)return true
  return false
 }
 return true
}
