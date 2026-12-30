import {buildDistrict,district} from './district.mjs'
import {expedition,coop,train,school,campus,arenaName,activateArena,capacity} from './arena.mjs'
import {trainBounds,trainGround,trainSpawns,populateTrain} from './train.mjs'
import {details} from './precision.mjs'
import {bays} from './cover.mjs'
// Coordinates in metres. +Z is rail yard, -Z is coast. Feet are the player origin.
export let halfWidth,halfDepth,initialRadius
export const roadY=(x,z)=>train?trainGround(x,z):!expedition&&!school&&Math.abs(x-38)<3&&Math.abs(z)<55.2?-4:0
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const mix=(a,b,f)=>a+(b-a)*f
export function rng(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export const guns=[
 {id:'rifle',name:'SR-7',mag:12,delay:.332,load:2.1,damage:53,head:2.03,kick:.03,spread:.027,ads:.00081,zoom:1.62,range:90,heat:.51,falloff:.11},
 {id:'smg',name:'K-39',mag:32,delay:.084,load:1.68,damage:20,head:1.58,kick:.011,spread:.024,ads:.004,zoom:1.43,range:64,heat:.23,falloff:.32},
 {id:'pistol',name:'P-12',mag:15,delay:.199,load:1.38,damage:28,head:1.84,kick:.019,spread:.028,ads:.0045,zoom:1.35,range:55,heat:.34,falloff:.27},
 {id:'blade',name:'M-4',mag:1,delay:.465,load:0,damage:74,head:1.4,kick:.011,spread:0,ads:0,zoom:1.13,range:2.24,heat:0,falloff:0},
 {id:'carbine',name:'V-21',mag:28,delay:.101,load:1.97,damage:25,head:1.7,kick:.016,spread:.029,ads:.0027,zoom:1.47,range:81,heat:.22,falloff:.2},
 {id:'scatter',name:'SG-8',mag:6,delay:.68,load:2.49,damage:14,pellets:8,head:1.24,kick:.047,spread:.078,ads:.027,zoom:1.24,range:38,heat:.67,falloff:.76},
 {id:'bolt',name:'BR-9',mag:5,delay:1.19,load:3.25,damage:92,head:2.22,kick:.061,spread:.057,ads:.00036,zoom:1.84,range:95,heat:.81,falloff:.075},
 {id:'belt',name:'LM-42',mag:72,delay:.094,load:5.05,damage:22,head:1.57,kick:.019,spread:.042,ads:.004,zoom:1.46,range:84,heat:.235,falloff:.24},
 {id:'pdw',name:'CX-5',mag:24,delay:.071,load:1.53,damage:18,head:1.61,kick:.012,spread:.02,ads:.0049,zoom:1.4,range:53,heat:.25,falloff:.38},
 {id:'heavy',name:'AR-68',mag:20,delay:.143,load:2.32,damage:32,head:1.79,kick:.024,spread:.035,ads:.00195,zoom:1.58,range:87,heat:.32,falloff:.15},
 {id:'twin',name:'TW-2',mag:2,delay:.185,load:2.04,damage:12,pellets:10,head:1.18,kick:.056,spread:.051,ads:.043,zoom:1.2,range:26,heat:.79,falloff:.82},
 {id:'revolver',name:'R-6',mag:6,delay:.36,load:2.8,damage:59,head:1.72,kick:.039,spread:.032,ads:.0022,zoom:1.44,range:68,heat:.57,falloff:.41},
 {id:'bow',name:'CB-40',mag:40,delay:1.04,load:0,damage:82,head:1.94,kick:.007,spread:.018,ads:.00055,zoom:1.57,range:92,heat:.46,falloff:.08,arrowSpeed:86,gravity:9.81}]
const freightLanes=[-100,-60,-20,20,60,100].map(x=>({x,y:0,z:93}))
export let spawns,blocks,bins,containers,rails,lamps,stairs,machines,loot,towers,stacks,cars,girders,markers,slabs,industry
let rand,detailed
function index(b){
 for(let x=Math.floor(b.l/8);x<=Math.floor(b.r/8);x++)for(let z=Math.floor(b.n/8);z<=Math.floor(b.s/8);z++){
  let k=x+z*64;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(b)
 }
 return b
}
export function box(x,y,z,w,h,d,mat='iron',tag=''){
 const b={x,y,z,w,h,d,mat,tag,l:x-w/2,r:x+w/2,n:z-d/2,s:z+d/2,lo:y-h/2,hi:y+h/2}
 blocks.push(b);return index(b)
}
function rail(x,y,z,len,along=false){
 rails.push({x,y,z,len,along})
 box(x,y+.57,z,along?.1:len,1.14,along?len:.1,'','rail')
}
function lamp(x,z,h=7,cyan=false,y=0,pole=true){
 lamps.push({x,z,h:h+y,cyan,y,pole})
 if(pole)box(x,y+h/2,z,.2,h,.2,'','pole')
}
function stair(x,z,y,rise,dir,w=3){
 let n=Math.round(rise*5),dz=dir*.36
 stairs.push({x,z,y,rise,dir,w,n})
 for(let i=0;i<n;i++)box(x,y+i*.2+.1,z+(i+.5)*dz,w,.2,.36,'grate','step')
}
function drop(x,z,t,y=0){loot.push({x,y,z,t})}
function cargo(x,z,along=false,level=0,color=0){
 let y=1.45+level*2.9
 containers.push({x,y,z,along,color})
 box(x,y,z,along?2.6:12.1,2.9,along?12.1:2.6,'','cargo')
}
// Extend the ends of selected service enclosures into the long sightlines
// opened up by the new perimeter. Keep the mounting centres, orientation
// and access gaps. The same footprint drives rendering, movement and rays.
const serviceFootprints=new Map([
 [-64,-94,2.6,7],[68,-92,2.6,7.25],[28,-70,2.6,8.25],[-72,-66,2.6,7],[-118.65,-65,7.2,5.3],
 [-66,-50,2.6,8.25],[28,-48,2.6,8.5],[60,-46,2.6,7],[-72,-42,2.6,6.75],[-20,-40,8.75,2.4],
 [26,-34,2.6,7.25],[86,-30,2.6,7],[8,-24,2.6,6.75],[26,-8,2.6,7.5],[68,-2,2.6,6.75],
 [-64,4,9.25,2.4],[110,8,7,2.9],[-8,14,2.6,7.25],[8,22,4.1,6],[-144,22,6.25,2.55],
 [-84,48,2.6,6.5],[6,48,2.6,7.5],[-42,94,2.6,6.75],[-10,96,7,3.15]
].map(([x,z,w,d])=>[x+512*z,[w,d]]))
function machine(x,z,w=3,d=2,h=2.6,type='pump'){
 if(type==='bay'){
  const size=serviceFootprints.get(x+512*z)
  if(size)[w,d]=size
 }
 machines.push({x,z,w,d,h,type});box(x,h/2,z,w,h,d,'','machine')
}
function switchgear(){
 // Ground-level sight breaks. Cabinet doors face the service aisles.
 // Cargo is concentrated between the sidings, not on either track.
 for(const [x,z] of [
  // Paired stacks offset from the loading gates. Leave the rail beds
  // clear and let both corners of the central aisle be approached on foot.
  [-32,-43.5],[-114,-41.5],[47,-40],[111,-71],[70,26],[-37,19],
  [11,-1.5],[1.5,51],[-103.5,69],[54.5,69],
  [136,35.5],[27.5,62],[-43,37],[78.5,62],[97,94],[-26,69],[-138,31.5],
  [-86,-96],[14.5,-76.5],[5,-46],[115,-35.5],[-45,-31],[61,-28.5],
  [-21,-19],[25,-15],[-11,-13.5],[43,2],[33,4.5],[27.5,9],
  [-8.5,21.5],[-72,25],[-109,30.5],[11,41],[51,42],[-45,42.5],
  [-54,47],[-146.5,51],[-77,58],[23,59],[-78.5,69],[97,75],
  [-82,78.5],[74,94],[-97.5,95.5],[61,96.5],[-61,96.5]
 ])machine(x,z,2.3,2.3,2.21,'pallet')
 for(const [x,z,east] of [
  [-72.5,-93,0],[-78,-76.5,0],[-112.5,-70,1],[100.5,-57.5,0],[-80.5,-56.5,0],[47,-45,0],
  [67.5,-41.5,0],[70,-35,1],[-16,-33,0],[-72.5,-30.5,0],[-102.5,-30,0],[95,0.5,1],
  [-47.5,10,1],[142,69.5,1],[32.5,80,0],[66.5,4,1]
 ])machine(x,z,east?4.15:1.44,east?1.44:4.15,2.34,'divider')
 // Trackside junction boxes and sectional cabinets face the service aisles.
 // Positive lengths run east-west. Negative lengths run north-south.
 for(const [x,z,span] of [
  // Edge switch rooms seat directly against the perimeter. Stagger
  // the inner rows behind the rail line and at the ends of the hall.
  [-124.5,-73.5,-4.11],[-11.5,-57.5,4.11],[131.5,2.5,4.11],
  [64.5,.5,1.24],[-1.5,6,-2.54],[123,-28,-2.54],
  [-65,-98,-3.6],[13,-98,-3.6],[97,-98,-3.6],
  [-65,98,-3.6],[16,98,-3.6],[100,98,-3.6],
  [-98,72,-2.54],[-14,72,-2.54],[58,72,-2.54],[138,72,-2.54],
  [-65,56.75,-2.54],[64,-34.25,-2.54],[17,-2.875,-2.54],
  [-41,41.25,-2.54],[93,26.55,-2.54],[22,-17.5,-2.54],[-15,23.25,-2.54],
  [35.375,-3,2.54],[73.25,-26,2.54],[-70.375,12,2.54],
  [-110.375,23,2.54],[-134.375,-15,2.54],
  [54,56.75,-2.54],[114,-73.375,-2.54],[-72,79.75,-2.54],
  [-82,67.625,-2.54],[-26,-33.6,-2.54],[38,-44.5,-2.54],
  [139,58,2.54],[-74.5,50,2.54],[9.75,22,2.54],[-139.875,82,2.54],
  [26.25,38,2.54],[130,31,2.54],[-13.625,78,2.54],[104.875,-26,2.54],
  [-29,26,-1.24],[122,56.75,-2.54],[138,46,2.54],
  [-113,-18,1.24],[-54,-43.5,-1.24],[42.5,-30.5,-1.24],[115,-70,2.54],
  [10,-60,-1.24],[92.5,-49.5,1.24],[-68.5,-56.5,-1.24],[16.5,-91,1.24],
  [-27,57,-2.54],[-88,26,-1.24],[138.5,7.5,1.24],[33.5,-39.5,1.24],
  [-51.5,-92,-2.54],[-26,-69.5,-4.16],[-116,-32.5,-4.16],[-66.5,-6.5,-2.54],
  [21.5,-1.5,4.16],[64,-14.5,4.16],[44,-57,-2.54],[54.5,52,4.16],[-66,59,4.16],
  [-89,67,1.24],[67.5,50,1.24],[51.5,-22,1.24],[32,-50,1.24],[13,61,1.24],
  [-77.5,7.5,-1.24],[138.5,32,-1.24],[-9,5.5,1.24],[-8.5,69.5,1.24],[1.5,56,1.24],
  [11.5,-43.5,-1.24],[-94.5,74,-1.24],[38,-62,1.24],[66,26,1.24],[97,-52,1.24],
  [15,-95,-1.24],[12,-33,1.24],[33,59,1.24],
  [101.5,-80,-2.54],[-106,-76.5,1.24],[106,-69,-1.24],[-21.5,-66.5,-1.24],[-109,-66,-1.24],[0.5,-57.5,-2.54],
  [-121.5,-54.5,1.24],[106,-46.5,-1.24],[30.5,-45.5,1.24],[24,-40,-1.24],[-60.5,-35,1.24],[21.5,-32.5,-1.24],
  [-35,-16,1.24],[-23.5,-14.5,1.24],[-38,-4.5,-1.24],[10,4,-2.54],[6,10.5,-1.24],[122.5,21.5,1.24],
  [4.5,21.5,1.24],[-114,22.5,-1.24],[-29,24,-1.24],[-31.5,27,1.24],[46.5,52,1.24],[-30,52,1.24],
  [95.5,52,1.24],[-108,52,1.24]
 ]){
  const length=Math.abs(span),depth=length>2?.46:.68,height=length>2?2.23:2.06
  const paint=z<-30?0x657876:z>45?0x946448:x>0?0x737866:0x59666a
  box(x,height*.5,z,span>0?length:depth,height,span>0?depth:length,paint,'switchgear')
 }
}
// The west ore quay, east refinery and four walk-in machine shops share
// construction dimensions with the visual model and the shot tests.
function workshop(x,z){
 const side=Math.sign(x*z)
 industry.shops.push({x,z,side})
 box(x,8,z,31.54,.32,14.54,'iron','shopRoof')
 for(let s of [-1,1]){
  box(x+s*15.33,3.92,z,.34,7.84,13.36,'brick','shopEnd')
  const Z=z+6.84*s,gate=side*s*7.5
  for(let [l,r] of [[-15.5,gate-3.2],[gate+3.2,15.5]]){
   const X=x+(l+r)*.5
   box(X,.64,Z,r-l,1.28,.32,'brick','shopWall')
   box(X,3.45,Z,r-l,4.34,.29,'panel','shopWall')
  }
  box(x+gate,5.11,Z,6.4,1.02,.29,'panel','shutter')
  box(x,6.43,Z,31,1.62,.09,'','glass')
  box(x,7.54,Z,31,.6,.32,'panel','shopWall')
  box(x+9*s,8.57,z,2.3,.82,2.25,'grate','roofVent')
  lamp(x+s*9,z,5.68,x>0&&s<0,0,false)
 }
 // A winding aisle between opposing bay doors. Keep the centre clear on
 // the short axis so the near wall never hides both exits.
 machine(x-5*side,z-1.7,x>0?5:4,2.65,2.78)
 machine(x+5*side,z+1.7,2.3,2.3,2.21,'pallet')
 machine(x+12*side,z-2.5,2.8,2,1.35,'crate')
 machine(x-12*side,z+2.5,2.8,2,1.35,'crate')
 box(x,6.12,z,.63,.71,13.4,'gold','hoist')
}
// Closed, tapered sections of the same shell meet edge-to-edge. Contacts
// use the larger radius, and shots intersect the tapered surface itself.
function shell(x,z,lo,hi,r,top,tint){
 const radius=Math.max(r,top)
 const b=box(x,(lo+hi)*.5,z,2*radius,hi-lo,2*radius,'','vessel')
 Object.assign(b,{radius,baseRadius:r,topRadius:top,tint})
}
function brace(tint,a,b,r){
 industry.braces.push({tint,a,b,r})
}
function refinery(x,z,h,r,paint,storage=false){
 industry.columns.push({x,z,h,r,paint,storage})
 shell(x,z,0,.52,r+.33,r+.33,'crete')
 shell(x,z,.52,.91,r+.11,r+.11,'iron')
 shell(x,z,.91,h,r,r,paint)
 shell(x,z,h,h+.75,r,r*(storage?.28:.67),'panel')
 shell(x,z,h+.75,h+1.37,r*.25,r*.25,'iron')
 const side=x>134?-1:1
 const X=x+side*(r+.36)
 shell(X,z,0,h*.79,.161,.161,storage?'beam':'gold')
 brace('iron',[X,h*.79,z],[x,h*.79,z],.161)
}
function freight(x,z,profile){
 cars.push({x,z,profile});box(x,.8,z,15,1.42,3,'','car')
 // Retaining bulkheads catch slippage of a coil, breaking the sightline
 // along the otherwise unobstructed outer lip of the freight deck.
 for(const side of [-1,1])box(x+side*7.27,1.75,z,.19,1.66,3.38,'beam','headboard')
 for(let u of [-5,0,5]){
  if(profile===0&&u===0)continue
  if(profile===1&&u===-5)box(x+u,2.16,z,3.4,1.5,2.3,'','pipes')
  else box(x+u,2.78,z,2.7,2.54,2.65,'','coil')
 }
}
function harbor(){
 for(const [x,z,h,r,c] of [[126,-19,16,3.1,0x768281],[143,-13,23,3.5,0xab6943],[127,-3,26,2.81,0x969b91],[143,4,17,3.28,0x798488],[126,13,19,3.16,0x98543c],[143,20,12,2.92,0x7b8a85]])refinery(x,z,h,r,c)
 for(const [x,z,h,r,c] of [[127,-83,7,5.05,0x7a7261],[143,-72,11,4.87,0x7f8e8b],[128,-58,8,4.64,0x95553e],[141,-44,9,5.38,0x989483]])refinery(x,z,h,r,c,true)
 box(135,3.84,0,6,.32,25,'grate','deck')
 for(let s of [-1,1]){
  stair(135,s*19.7,0,4,-s,3)
  rail(135+s*2.88,4,0,24.86,true)
  for(let z of [-11.5,0,11.5])box(135+s*2.67,1.84,z,.36,3.68,.36,'beam','pillar')
  machine(135,6*s,3,2.66,2.39,'bay')
  lamp(135+2.62*s,9.28*s,3.1,true,4)
 }
 for(let [x,z,h] of [[127,-19,10.8],[143,-13,12.5],[127,-3,11.75],[143,4,9.2],[126,13,11.75],[143,20,8.84]]){
  for(let side of [-1,1]){
   const Z=z+side*.36
   brace(side<0?'beam':'iron',[x,h,Z],[135,h,Z],.26)
   brace(side<0?'beam':'iron',[135,h,Z],[135,8.6,Z],.26)
  }
 }
 for(let s of [-1,1])brace(s>0?'beam':'iron',[135,8.6,-19.7+s*.36],[135,8.6,20.7+s*.36],.28)
 for(let z of [-14,0,14]){
  const x=-137
  industry.hoppers.push({x,z})
  shell(x,z,3.2,4.36,1.27,1.27,'iron')
  shell(x,z,4.36,8.75,1.24,4.23,0x864835)
  shell(x,z,8.75,13.8,4.23,4.23,z===0?0x82503c:0x68695e)
  shell(x,z,13.8,14.78,4.23,1.4,'iron')
  shell(x,z,14.78,15.1,1.4,1.4,'beam')
  shell(x,z,15.36,16.04,1.4,1.4,'beam')
  for(let i of [-1,1])for(let j of [-1,1]){
   const X=x+i*3.53,Z=z+j*3.53
   box(X,4.52,Z,.52,9.04,.52,'beam','pillar')
   brace('beam',[X,4.65,Z],[X-i*2.42,8.94,Z],.154)
   brace('beam',[X,4.65,Z],[X,8.94,Z-j*2.42],.154)
  }
  brace('iron',[x+3.53,4.31,z-3.53],[x+3.53,4.31,z+3.53],.104)
  lamp(x+3.28,z,4.16,false,0,false)
 }
 box(-137,16.63,0,3.12,1.18,36,'grate','conveyor')
 for(let x of [-139,-135])rail(x,15.36,0,36,true)
 box(-137,15.23,0,4.36,.26,36,'grate','deck')
 // Luffing crane facing the water, its grab and sling beyond the quay wall.
 {
  const x=-139,z=-44
  industry.cranes.push({x,z})
  shell(x,z,0,1.24,4.74,4.74,'crete')
  shell(x,z,1.24,9.45,4.52,2.15,0x7b4b3d)
  shell(x,z,9.45,10.84,3.74,3.74,'iron')
  box(x+2,12.38,z,9.8,3.08,5.92,0xb47830,'winch')
  box(x+7.86,11.68,z,1.92,3.74,6.15,'crete','ballast')
  box(x-1.92,15.725,z+1.25,2.41,3.61,2.54,'panel','cab')
  for(let s of [-1,1]){
   const Z=z+2.34*s
   brace('gold',[x+.15,13.8,Z],[x+2.8,26.38,Z],.32)
   brace('gold',[x+6.3,13.8,Z],[x+2.8,26.38,Z],.32)
   brace('gold',[x-2.2,12,Z],[x-26.8,23.08,z+s*.83],.38)
   brace('gold',[x-2.2,14.8,Z],[x-26.8,24.02,z+s*.83],.32)
  }
 }
 // Spurs meet the extended tracks. Cars, tie-downs and the wheel sets use
 // the same profile identifiers as the original rail yard.
 for(let s of [-1,1]){
  freight(132*s,54,s<0?0:1)
  freight(137*s,65,s<0?1:2)
  for(const z of [-35,0,59])machine(147.56*s,z,4.2,3.1,2.62,'bay')
  for(let [x,z,along,c,stack] of [[142,36,true,1,1],[127,43,false,0,0],[130,75,false,2,1],[145,84,true,0,1],[124,90,true,1,0]]){
   cargo(x*s,z,along,0,(c+(s>0?1:0))%3)
   if(stack)cargo(x*s,z,along,1,(c+2)%3)
  }
  lamp(133*s,47);lamp(138*s,79);lamp(121*s,-75);lamp(145*s,-90)
 }
 for(let [x,z,w,d,h] of [[-130,-83,5,3.6,2.73],[-145,-66,4,3,2.82],[-124,-47,3,7,2.49],[-128,-15,3.6,3.6,2.86],[-141,-6,6,2.4,2.64],[-130,9,3.4,3.4,3.31],[-144,22,6,2.55,2.69],[124,-38,4,5.3,2.81]]){
  machine(x,z,w,d,h,'bay')
 }
 for(let [x,z] of [[-141,-86],[-127,-64],[-145,-53]])machine(x,z,6,4,4,'transformer')
 // Break up the long lanes created by moving both perimeter walls.
 // Preserve the gaps at stair approaches, across both rails and between
 // adjoining machine shops. No new screen stands on a legacy pickup.
 for(let [x,z,along,c] of [[-122,-22,false,1],[-128,-32,false,0],[-124,16,false,0],[116,46,true,1],[114,-10,false,2],[-118,46,true,2],[-90,0,true,0]])cargo(x,z,along,0,c)
 for(let [x,z] of [[82,-76],[134,-34],[114,-46],[-136,22],[110,8]])machine(x,z,7,2.4,2.83,'bay')
 for(let [x,z] of [[-86,-76],[-72,-66],[68,-92],[-66,-50],[-84,48],[-68,-88],[66,-70],[82,46],[86,-30],[-86,60]])machine(x,z,2.6,6,2.61,'bay')
 for(let [x,z] of [[-134,28],[72,-6],[-118,-16],[-94,62],[-124,-10],[102,68],[-126,70],[-130,59],[126,57],[-114,97]])machine(x,z,2.3,2.3,2.21,'pallet')
 for(let [x,z] of [[-80,-64],[78,-42],[-80,-30],[102,-76],[82,-54],[-116,-11],[-74,-36]])machine(x,z,2.57,2.3,2.23)
 machine(-137,0,4.62,3.68,2.46)
 for(const [x,z] of [[-115,56.15],[83,50.66],[-106,26]])machine(x,z,4.15,1.44,2.34,'divider')
 for(const [x,z] of [[4,-70],[38,70],[80,-94],[-10,-54],[-70,-72],[84,96],[30,22]])machine(x,z,2.3,2.3,2.21,'pallet')
 for(const [x,z] of [[-30,-14],[132,24],[-138,-62]])machine(x,z,2.6,6,2.7,'bay')
 machine(-16,0,7,2.4,2.6,'bay')
}
// Replace the complete collision and pickup snapshot between rooms. Never
// mutate the old map's arrays, which a suspended scene may still reference.
export async function switchWorld(map,fresh=false){
 if(map===arenaName&&!fresh)return
 await activateArena(map)
 populateWorld()
}
function populateWorld(){
 halfWidth=train?trainBounds.halfWidth:school?campus.campusBounds.halfWidth:150
 halfDepth=train?trainBounds.halfDepth:school?campus.campusBounds.halfDepth:100
 initialRadius=train?54:school?Math.ceil(Math.hypot(halfWidth,halfDepth)):185
 spawns=train?trainSpawns:school?campus.campusSpawns:Array.from({length:capacity},(_,i)=>({x:(i+.5-capacity/2)*288/capacity,y:0,z:93}))
 blocks=[];bins=new Map();containers=[];rails=[];lamps=[];stairs=[];machines=[];loot=[]
 towers=train?[]:[-48,51];stacks=train?[]:[-15,-4,7];cars=[];girders=[];markers=[]
 industry={shops:[],columns:[],hoppers:[],cranes:[],braces:[]}
 rand=rng(7734)
 detailed=new Map()
 slabs=school||train?[]:[[(35-halfWidth)/2,0,halfWidth+35,200],[(halfWidth+41)/2,0,halfWidth-41,200],[38,0,6,96],[38,77.6,6,44.8],[38,-77.6,6,44.8]]
if(expedition){
 const map=district(coop)
 halfWidth=map.width;halfDepth=map.depth;initialRadius=Math.ceil(Math.hypot(halfWidth,halfDepth))
 towers=[];stacks=[];slabs=[];spawns=map.spawns
 buildDistrict(coop,{box,stair})
}else if(train){
 populateTrain({box,drop,lamp,stairs})
}else if(school){
 campus.populateCampus({box,drop,lamp,blocks,stairs,rails,markers,loot})
}else{
for(let sign of [-1,1]){
 box(sign*halfWidth,1.6,0,.4,3.2,halfDepth*2-.4,'crete','perimeter')
 box(0,1.6,sign*halfDepth,halfWidth*2+.4,3.2,.4,'crete','perimeter')
 for(let x=-144;x<=144;x+=18)lamp(sign<0&&(x===18||x===72)?x-2:x,sign*98)
}
for(let [i,{x}] of freightLanes.entries()){
 drop(x-1,89,1);drop(x+1,89,0);drop(x+1.25,86,3);drop(x-3,83,2)
 for(let side of [-1,1]){
  cargo(x+side*9,86,true,0,(i+1+(side+1)/2)%3)
  if((side===-1)!==(i%2===0))cargo(x+side*9,86,true,1,(i+2)%3)
  cargo(x+side*13.8,74,false,0,(i+2)%3)
  if(side===1)cargo(x+side*13.8,74,false,1,i%3)
 }
 machine(x+(i%2?1:-1)*4,78,2.8,2,1.35,'crate')
 lamp(x-7,80)
 for(let j=0;j<3;j++){
  let X=x+[-13,0,11][j],z=35+(j%2)*8
  if(Math.abs(X-38)<6)continue
  cargo(X,z,j!==1,0,(i+j)%3)
  if(j===0)cargo(X,z,true,1,(i+1)%3)
  drop(X+3,z+3,(j+i)%5)
 }
}
for(let z of [54,65])for(let i=0;i<6;i++){
 let x=-102+i*39+(z===54?12:-3)
 if(Math.abs(x-38)<13)continue
 freight(x,z,(i+(z===54?1:0))%3)
}
for(let x of [-76,-5,77]){
 for(let u of [-15,15])for(let z of [50,70])box(x+u,8,z,1.1,16,1.4,'gold','crane')
 girders.push(x)
}
for(let i=0;i<11;i++){let x=-112+22*i;lamp(x,48);drop(x+2,47,i%5);drop(x+1,69,(i+1)%5)}
// Main hall, structural frame and cladding, sliding bay doors.
for(let s of [-1,1]){
 for(let x=-60;x<=60;x+=12){
  box(x,8,s*25,.58,16,.66,'beam','pillar')
  if(x===60)continue
  let door=[-48,-24,0,24,48].includes(x)
  if(!door)box(x+6,3.4,s*25,11.6,6.8,.32,'panel','wall')
  box(x+6,8,s*25,11.65,2.4,.32,'panel','wall')
  box(x+6,13.9,s*25,11.65,4.2,.32,'panel','wall')
  if(door)lamp(x+6,s*25.7,6.4,x===0,0,false)
 }
 for(let z of [-16,16])box(s*60,5.8,z,.45,11.6,18,'brick','wall')
 box(s*60,13.8,0,.6,4.4,49.34,'panel','wall')
 box(s*60,8.8,0,.6,5.6,14,'panel','wall')
 for(let x=-54;x<=54;x+=12){
  box(x===18?15.5:x,8,s*6,.54,16,.54,'beam','pillar')
  if(x%24!==-6&&x!==18&&x!==-54) machine(x,s*15,5,3,2+rand()*2)
  drop(x+2,s*9,Math.floor(rand()*5))
  lamp(x,s*5,8.5,false,0,false)
 }
 for(let x of [-90,89]){
  workshop(x,s*17)
  for(let u of [-18,18])machine(x+u,s*17,3,6,3)
  lamp(x-10,s*9)
  drop(x+9,s*8,3)
 }
}
for(let x of [-42,-6,30,54])machine(x,0,5.5,5.5,7.6,'kiln')
for(let z of [-4,4]){
 // Keep the catwalk clear of the kiln bands and the suspended ladles.
 box(0,5.82,z*1.1,114,.36,2.8,'grate','deck')
 for(let x of [-39,-2,35])rail(x,6,z+(z>0?1.7:-1.7),18)
 for(let x of [-35,0,35])drop(x,z,(z>0?1:0),6)
}
for(let x of [-51,-22,18,49])box(x,5.82,0,4,.36,6,'grate','deck')
for(let x of [-51,-22,18,49]){
 let dir=x<0?-1:1
 stair(x,-dir*16.6,0,6,dir)
}
stair(-22,-5.6,6,6,-1)
box(-22,11.8,-20,20,.4,7.2,'grate','deck')
box(-31.8,13.7,-20,.35,3.4,7,'panel','control')
box(-12.2,13.7,-20,.35,3.4,7,'panel','control')
for(let x of [-28,-18])box(x,12.56,-16.5,x===-28?7.6:3,1.12,.26,'panel','control')
box(-22,15.5,-20,20,.25,7.3,'','controlRoof')
box(-22,12.6,-22.61,18,1.21,1.06,'','console')
box(-22,13.58,-23.45,19.47,3.2,.19,'','glass')
drop(-26,-19,0,12);drop(-25,-20,3,12)
stair(-14,-16.4,12,6,1)
box(-18.1,17.84,-2.8,11.8,.32,5.6,'grate','deck')
box(-22,17.84,-41.3,4,.32,71.4,'grate','bridge')
for(let x of [-23.9,-20.1])rail(x,18,-41.3,71.4,true)
for(let z of [-12,-34,-56]){lamp(-23.6,z,3,true,18);drop(-22,z,2,18)}
// Northern switch yard and natural draft towers.
for(let X of towers){
 for(let i=0;i<48;i++){
  let a=i*Math.PI/24
  if(i%12>1&&i%12<11&&!(X===51&&i>=16&&i<=19)){
   // Faceted reinforced-concrete catch basin. Share the same local frame for
   // the broad phase, circle contacts, shooting and the rendered parapet.
   const u=Math.cos(a),v=Math.sin(a),x=X+19.28*u,z=-70+19.28*v
   const w=Math.abs(u)*.596+Math.abs(v)*1.312,d=Math.abs(u)*1.312+Math.abs(v)*.596
   const k=box(x,1.12,z,2*w,2.24,2*d,'','basin')
   const local={l:-.596,r:.596,lo:0,hi:2.24,n:-1.312,s:1.312}
   k.angle=a
   k.contact=(px,pz,r)=>Math.hypot(Math.max(0,Math.abs(px*u+pz*v)-.596),Math.max(0,Math.abs(pz*u-px*v)-1.312))<r
   k.hit=(px,y,pz,dx,dy,dz)=>rayBox((px-x)*u+(pz-z)*v,y,(pz-z)*u-(px-x)*v,dx*u+dz*v,dy,dz*u-dx*v,local)
   k.normal=(px,y,pz)=>{
    const r=(px-x)*u+(pz-z)*v,t=(pz-z)*u-(px-x)*v
    if(y>2.2399)return [0,1,0]
    return Math.abs(r)>.5959?[u*Math.sign(r),0,v*Math.sign(r)]:[-v*Math.sign(t),0,u*Math.sign(t)]
   }
  }
 }
 // Annular contact prevents hovering beyond a square proxy's corners.
 const ring=box(X,5.84,-70,34.96,.32,34.96,'','ring')
 ring.contact=(x,z,r)=>Math.abs(Math.hypot(x,z)-15.5)<1.98+r
 stair(X,-41.72,0,6,-1,3)
 drop(X,-54,0,6);drop(X,-71,4);lamp(X,-69,7,true)
}
for(let x of stacks)box(x,24,-91,6.84,48,6.84,'','stack')
for(let x of [-102,-80,-55,-32,-9,13,32,56,79,100]){
 for(let z of [-37,-48,-70,-86]){
  if(towers.some(u=>Math.hypot(u-x,z+70)<23)||Math.abs(x-38)<7||z===-86&&Math.abs(x)<21)continue
  machine(x,z,6,4,4,'transformer');lamp(x+4,z+3);drop(x-5,z+4,Math.floor(rand()*5))
 }
}
for(let x of [-91,-25,21,93])for(let z of [-59,-92]){
 if(x===-25&&z===-59)continue
 machine(x,z,5,5,2,'pylon')
}
for(let x of [-24,-20])for(let z of [-32,-51,-71])box(x,8.84,z,.55,17.68,.55,'beam','pillar')
for(let i=0;i<3;i++){
 let x=-18+i*4,dir=i%2?1:-1
 stair(x,dir===1?-77:-66.2,i*6,6,dir)
 box(x+(i===2?-5.5:2),5.82+6*i,dir===1?-64.6:-78.6,i===2?17:7.4,.36,3.2,'grate','deck')
}

// Pipe gallery under the tracks. The outer world floor is split at the entrances.

for(let s of [-1,1]){
 stair(38,48*s,-4,4,s,6)
 for(let x of [34.95,41.05]){
  if(s===1)box(x,-2,0,.12,4,111,'crete','tunnel')
  rail(x,0,s*51.6,7.2,true)
 }
 lamp(38,s*48,3,true,-4,false)
}
box(38,-.25,0,6,.5,96,'','ceiling')
for(let side of [-1,1]){
 box(38+1.35*side,-2.27,side*11,3.3,3.46,.51,'panel','bulkhead')
 box(38+2.6*side,-2,0,.84,4,96,'','pipes')
}
for(let z=-40;z<=40;z+=10){lamp(38,z,3.25,z%20===0,-4,false);if(z%20===0)drop(39,z,2,-4)}
// Pipe shoes carry the runs clear of the vertical columns.
for(const z of [-28.4,28.4]){
 for(let x=-145;x<halfWidth;x+=15)box(x,4.6,x===-100&&z<0?-29.6:z,.31,9.2,.37,'iron','pipeRack')
 for(let s of [-1,1])box(s*(halfWidth-3),4.6,z,.31,9.2,.37,'iron','pipeRack')
}
for(let x=-60;x<60;x+=12)for(let z of [-25,0]){
 if(x===-24&&z===-25)continue
 for(let j=0;j<6;j++)box(x+j*2+1,16.03+j*.44,z+12.5,2,.32,25,'','roof')
}
for(let z of [-25,25])box(0,10.52,z,120,2.55,.13,'','glass')
for(let x of [-36,7,38])box(x,6,0,3.7,2.8,3.7,'','ladle')
// Staggered brake sheds interrupt the otherwise open rail and perimeter lanes.
for(let x of [-57,20,74]){
 machine(x,62.55,3.6,1.74,2.56,'bay')
 machine(x,-97,5.6,3.7,3.08,'bay')
}
for(let z of [-65,3,64])for(let x of [-118.65,118.65])machine(x,z,6.7,5.3,2.82,'bay')
machine(33.55,28.5,2.25,2.25,2.94,'bay')
if(!globalThis.generateBays)for(let [x,z,w,d,h] of bays)machine(x,z,w,d,h,'bay')
// Rail-side shipping racks and freestanding maintenance screens along long open lanes.
if(!globalThis.generateBays)for(let [x,z,w,d] of [[32,-54,1.44,4.15],[14,57,2.3,2.3],[31,-31,4.15,1.44],[-69,-4,1.44,4.15],[-39,25,2.3,2.3],[104,-8,4.15,1.44],[27,51,2.3,2.3],[52,26,4.15,1.44],[-44,-47,1.44,4.15],[-38,44,1.44,4.15],[30,-96,1.44,4.15],[-30,57,2.3,2.3],[76,57,2.3,2.3],[-3,-20,1.44,4.15],[30,44,1.44,4.15],[-75,5,1.44,4.15],[-41,51,2.3,2.3],[101,61.35,4.15,1.44],[-55,-73,2.3,2.3],[13,-62,2.3,2.3],[-5,-57,2.3,2.3],[42,-65,4.15,1.44]])machine(x,z,w,d,w===d?2.21:2.34,w===d?'pallet':'divider')
harbor()
switchgear()
detailed=details({blocks,box,machines,rails,towers,cars,stairs,girders,rayBox,halfWidth,industry})
// Legacy search order excluded the former sealed sheds. Interior offers
// and the new wings are appended below, preserving stable cache IDs.
const inShop=(x,z,r)=>industry.shops.some(s=>Math.abs(x-s.x)<15.5+r&&Math.abs(z-s.z)<7+r)
// Matching supply routes for all six players. Keep the original spawn cache indices stable.
for(let {x} of freightLanes){
 for(const [dx,z,t] of [[-.75,83.12,8],[-2,81,6],[2,81,7],[.3,81.6,11],[-5,87,9],[5,87,10],[-4,72,12],[4,72,13],[0,73.8,14]]){
  if(!blocked(x+dx,z,0,.48,.65))drop(x+dx,z,t)
 }
}
for(let [i,x] of [-54,-43,-34,-12,6,26,44,56,-69,67,-90,90].entries()){
 for(let [a,z] of [20,-18,34,-34,-60].entries()){
  const X=x+(a%2===0?.65:-.65)
  if(!inShop(X,z,.51)&&!blocked(X,z,0,.51,.5)&&!loot.some(l=>Math.hypot(l.x-X,l.z-z)<1))drop(X,z,6+(i+2*a)%9)
 }
}
// Recoverable sidearms are separate world items. Keep identical loot IDs on all peers.
for(let [k,{x}] of freightLanes.entries()){
 for(let [j,z] of [87,58,38,8,-33,-60,-81].entries()){
  const types=j===1||j===5?[15,16,14]:j===6||j===3?[15,17,4]:[15,16,14,6+(j+k)%2]
  for(let [n,t] of types.entries()){
   for(let a=0;a<50;a++){
    const angle=a*2.399963+(j+k+n)*1.927
    let X=x+Math.cos(angle)*(3.7+.24*a),Z=z+Math.sin(angle)*(3.7+.24*a)
    if(Math.abs(X)>115||Math.abs(Z)>97||Math.abs(X-38)<3.45&&Math.abs(Z)<56||inShop(X,Z,.59))continue
    if(!blocked(X,Z,0,.59,1.52)&&!loot.some(o=>o.y===0&&Math.hypot(o.x-X,o.z-Z)<1.74)){
     drop(X,Z,t);break
    }
   }
  }
 }
}
// Paired supply sites beside the new cover. The fallback type is used by
// fixed-seed fixtures only. Rooms roll availability and contents by sector.
{
 const types=[18,21,2,6,16,12,3,19,23,20,14,22,17,1,8,2,13]
 const station=(x,z,y=0)=>drop(x,z,types[loot.length%types.length],y)
 for(const s of industry.shops){
  for(const [u,v] of [[-10,-3.5],[-7.5,-4.75],[-1.25,1.75],[1.25,-2],[8.5,4],[11.5,3.5]])station(s.x+u*s.side,s.z+v)
 }
 for(let z of [-8,0,8])station(135,z,4)
 for(const [x,z] of [
  [-126.5,-91.25],[-129.5,-90.75],[-141.5,-78.25],[-144.5,-77.75],[-132.5,-69.25],[-135.5,-68.75],[-121,-57.25],[-123.5,-56.75],
  [-141.5,-58.25],[-144.5,-57.75],[-130.5,-45.25],[-133.5,-44.75],[-123.5,-40.25],[-126.5,-39.75],[-139.5,-27.25],[-142.5,-26.75],
  [-123.5,-16.25],[-127.5,-17.75],[-137.5,-9.25],[-140.5,-8.75],[-126.5,-.25],[-129.5,.25],[-135,10.75],[-137.5,11.25],
  [-120.5,20.75],[-123.5,21.25],[-139.5,28.75],[-142.5,28.5],[-122.5,35.75],[-125.5,36.25],[-134,46.75],[-136.5,47.25],
  [-136.5,58.75],[-139.5,59.25],[-122.5,75.75],[-124.75,77.75],[-137.5,83.75],[-140.5,84.25],[-130.5,92.75],[-133.5,93.25],
  [136.5,-91.25],[139.5,-90.75],[124.5,-75.25],[127.5,-74.75],[136.5,-62.25],[139.5,-61.75],[143.5,-53.25],[146.5,-52.75],
  [127.5,-45.25],[130.5,-44.75],[123.5,-32.25],[126.5,-31.75],[137.5,-27.25],[140.5,-26.75],[125.5,-12.25],[128.5,-11.75],
  [140.5,-6.25],[143.5,-5.75],[123,4],[125.5,4.25],[139,12],[141.5,12.25],[129.5,17.75],[132.5,18.25],
  [122.5,24.75],[125.5,25.25],[138.5,28.75],[141.25,28.5],[124.5,36.75],[127.5,37.25],[142.5,46.75],[145.5,47.25],
  [134.5,59.75],[137.5,60.25],[121,81],[123.5,81.25],[135.5,85.75],[138.5,86.25],[130.5,93.75],[133.5,94.25]
 ])station(x,z)
}
}
}
populateWorld()
export function contacts(x,z,r,fn){
 for(let i=Math.floor((x-r)/8);i<=Math.floor((x+r)/8);i++)for(let j=Math.floor((z-r)/8);j<=Math.floor((z+r)/8);j++)
 for(let b of bins.get(i+j*64)||[]){
  if(x+r>b.l&&x-r<b.r&&z+r>b.n&&z-r<b.s){
   if(b.contact&&!b.contact(x-b.x,z-b.z,r))continue
   // Round the ends of narrow handrails to match the player capsule.
   if(b.tag==='rail'&&!b.contact){
    const a=x-clamp(x,b.l,b.r),c=z-clamp(z,b.n,b.s)
    if(a*a+c*c>=r*r)continue
   }
   if(b.radius&&(x-b.x)**2+(z-b.z)**2>(b.radius+r)**2)continue
   fn(b)
  }
 }
}
export function floor(x,z,y,radius=.3601){
 let h=roadY(x,z)
 // Use the movement radius plus the maximum four-decimal snapshot error.
 contacts(x,z,radius,b=>{if(b.hi<=y+.34&&b.hi>h)h=b.hi})
 return h
}
export function blocked(x,z,y,r=.36,head=1.74){
 let hit=false
 contacts(x,z,r,b=>{if(b.lo<y+head-.01&&b.hi>y+.34)hit=true})
 return hit
}
export const eyeHeight=p=>1.57-.426*(p.crouch||0)-.064*(p.peek||0)**2
export function eyePoint(p,yaw=p.yaw||0){
 const d=.398*(p.peek||0)
 return {x:p.x+d*Math.cos(yaw),y:p.y+eyeHeight(p),z:p.z+d*Math.sin(yaw)}
}
// Lean from the pelvis. Check a swept head and a second, shorter shoulder
// displacement, even on the return path when turning into a wall.
export function leanLimit(p,yaw,amount){
 if(!amount)return 0
 const dx=.398*Math.cos(yaw),dz=.398*Math.sin(yaw),height=1.57-.426*(p.crouch||0)
 function free(k){
  let hit=false
  for(const [t,r,low,high] of [[1,.158,height-.166,height+.195],[.61,.241,height-.513,height-.113]]){
   const x=p.x+t*dx*k,z=p.z+t*dz*k,base=p.y-.064*k*k*t
   contacts(x,z,r,b=>{
    if(b.lo>=base+high||b.hi<=base+low)return
    if(b.contact){hit=true;return}
    const a=x-clamp(x,b.l,b.r),c=z-clamp(z,b.n,b.s)
    if(a*a+c*c<r*r)hit=true
   })
  }
  return !hit
 }
 // A thin post may lie between the body and the final eye position.
 if(!free(amount*.5))amount*=.5
 else if(free(amount))return amount
 let a=0,b=amount
 for(let j=0;j<6;j++){let k=(a+b)*.5;if(free(k))a=k;else b=k}
 return a
}
// Snapshots can put a foot a fraction inside a rail at an edge or turn.
// Resolve to the nearest accessible side without sending a player through a wall.
function freeRail(p,head){
 let hit=null
 contacts(p.x,p.z,.36,b=>{
  if(b.tag==='rail'&&b.lo<p.y+head-.01&&b.hi>p.y+.34)hit=b
 })
 if(!hit)return
 const b=hit,options=[]
 if(b.contact){
  const a=Math.atan2(p.z-b.z,p.x-b.x)
  for(const sign of [-1,1]){
   const r=b.w/2-.04+sign*.401
   options.push([b.x+r*Math.cos(a),b.z+r*Math.sin(a)])
  }
 }else{
  const l=b.l-.3602,r=b.r+.3602,n=b.n-.3602,s=b.s+.3602
  options.push([l,p.z],[r,p.z],[p.x,n],[p.x,s],[l,n],[r,n],[l,s],[r,s])
 }
 let best=.86,x=p.x,z=p.z
 for(const [a,c] of options){
  const d=Math.hypot(a-p.x,c-p.z)
  if(d>=best||Math.abs(a)>halfWidth-.4||Math.abs(c)>halfDepth-.4||blocked(a,c,p.y,.36,head))continue
  best=d;x=a;z=c
 }
 p.x=x;p.z=z
}
// One authoritative, replayable climb. Lift the capsule first, then slide
// across the ledge. The whole sweep is checked before taking control.
export function climbPlan(p,u){
 if(!u.jump||u.crouch||p.crouch>.18||p.drop||Math.abs(p.vy||0)>.1||Math.abs(floor(p.x,p.z,p.y)-p.y)>.03)return
 const len=Math.hypot(u.x,u.z)
 if(len<.45)return
 const dx=u.x/len,dz=u.z/len
 if(dx*Math.sin(u.yaw||0)-dz*Math.cos(u.yaw||0)<.65)return
 for(let i=0;i<5;i++){
  const d=.59+i*.135,x=p.x+dx*d,z=p.z+dz*d
  let top
  contacts(x,z,.075,b=>{
   if(b.tag==='rail'||b.tag==='pole'||b.tag==='wall'||b.tag==='step'||b.radius||b.w<.36||b.d<.36)return
   if(b.hi>p.y+.46&&b.hi<=p.y+1.38&&(!top||b.hi>top.hi))top=b
  })
  if(!top||Math.abs(x)>halfWidth-.4||Math.abs(z)>halfDepth-.4)continue
  const y=top.hi
  if(x<top.l+.12||x>top.r-.12||z<top.n+.12||z>top.s-.12)continue
  if(blocked(p.x,p.z,p.y,.36,1.88+y-p.y))continue
  let safe=true
  for(let k=0;k<=9&&safe;k++){
   const a=mix(p.x,x,k/9),b=mix(p.z,z,k/9)
   contacts(a,b,.36,c=>{if(c.hi>y+.002&&c.lo<y+1.88||c.tag==='rail'&&c.hi>p.y+.34&&c.lo<y)safe=false})
  }
  if(safe&&Math.abs(floor(x,z,y)-y)<.01)return {x:p.x,y:p.y,z:p.z,X:x,Y:y,Z:z,u:0,d:.32+.133*(y-p.y)}
 }
}
function climb(p,dt){
 const m=p.climb,t=m.u=Math.min(1,m.u+dt/m.d)
 const ease=v=>v*v*(3-2*v)
 const forward=ease(clamp((t-.52)/.48,0,1))
 const h=ease(Math.min(1,t/.52))
 const prev=p.y
 p.x=mix(m.x,m.X,forward);p.z=mix(m.z,m.Z,forward)
 p.y=mix(m.y,m.Y,h)+.045*Math.sin(t*Math.PI)
 p.vx=p.vz=p.peek=p.crouch=p.lift=0;p.vy=(p.y-prev)/dt
 if(t>=1){p.vy=0;delete p.climb}
}
export const walkSpeed=3.52,sprintSpeed=6.71
const jumpCost=12,runCost=9
function exert(p,cost){
 p.stamina=Math.max(0,p.stamina-cost)
 p.staminaWait=.68
 if(p.stamina<.0001){p.stamina=0;p.winded=true}
}
export function move(p,u,dt){
 p.stamina=clamp(p.stamina??100,0,100)
 p.winded=p.stamina<=0||!!p.winded&&p.stamina<30
 const jump=u.jump&&!p.winded&&p.stamina>=jumpCost
 if(!p.climb&&jump&&!u.treat&&!u.ads){
  const plan=climbPlan(p,u)
  if(plan){p.climb=plan;exert(p,jumpCost)}
 }
 if(p.climb){climb(p,dt);return}
 const current=p.crouch||0
 const stance=clamp(current+((u.crouch&&!jump)?5.3:-5.74)*dt,0,1)
 if(stance>=current||!blocked(p.x,p.z,p.y,.36,1.78-.426*stance))p.crouch=stance
 const head=1.78-.426*(p.crouch||0)
 freeRail(p,head)
 const airborne=Math.abs(p.vy)>.9||p.y>floor(p.x,p.z,p.y)+.012
 const run=u.run&&!p.winded&&!u.treat&&!u.ads&&!u.peek&&!u.crouch
 const side=!run&&!jump&&!airborne?clamp(u.peek||0,-1,1):0
 const rate=(side?.73:1)*mix(u.treat?2.31:u.ads?2.695:run?sprintSpeed:walkSpeed,u.treat?1.364:u.ads?1.65:2.244,p.crouch||0)
 // Approach a normalized target velocity in metres/second. The same integrator
 // handles ground traction, release, reversals and prediction after a correction.
 const m=Math.hypot(u.x,u.z),k=rate/Math.max(1,m),vx=p.vx||0,vz=p.vz||0
 const dx=u.x*k-vx,dz=u.z*k-vz,d=Math.hypot(dx,dz)
 // A sprint has a strong first push regardless of key order. Requesting
 // sprint mid-walk keeps momentum instead of restarting an ease-in.
 const speed2=vx*vx+vz*vz,alignment=vx*u.x+vz*u.z
 const push=clamp(speed2/(walkSpeed*walkSpeed),0,1)
 const launch=run?mix(29.4,24,push):mix(u.ads?15.6:14.4,19.2,push)
 const brake=alignment<0?mix(29,40,push):vx*dx+vz*dz<0?36:launch
 // Air steering is intentionally weaker than ground traction. Releasing
 // movement preserves the take-off vector; opposite input cannot pivot it.
 const airControl=m<.01?.62:alignment<0?1.8:2.45
 const accel=airborne?airControl:m<.01?39:brake*(1-.31*(p.lift||0))
 const blend=d<.0001?1:Math.min(1,dt*accel/d)
 p.vx=vx+dx*blend;p.vz=vz+dz*blend
 // No sprint carry into a healing / ADS jump, including the first airborne tick.
 if((u.ads||u.treat)&&(jump||airborne)){
  const speed=Math.hypot(p.vx,p.vz)
  if(speed>rate){p.vx*=rate/speed;p.vz*=rate/speed}
 }
 const fromX=p.x,fromZ=p.z
 let x=clamp(p.x+p.vx*dt,.6-halfWidth,halfWidth-.6),z=clamp(p.z+p.vz*dt,.6-halfDepth,halfDepth-.6)
 if(!blocked(x,p.z,Math.max(p.y,floor(x,p.z,p.y)),.36,head))p.x=x;else p.vx=0
 if(!blocked(p.x,z,Math.max(p.y,floor(p.x,z,p.y)),.36,head))p.z=z;else p.vz=0
 let f=floor(p.x,p.z,p.y)
 // A running capsule can travel farther than one stair tread before
 // gravity pulls it down 20 cm. Stay planted only on a single descending
 // tread. Jumping, stepping off a balcony or leaving a side edge still fall.
 if(expedition&&!jump&&p.vy===0&&Math.abs(p.y-f-.2)<.001){
  contacts(p.x,p.z,.36,b=>{
   if(b.tag==='step'&&Math.abs(b.hi-f)<.001)p.y=f
  })
 }
 const takeoff=jump&&!p.crouch&&p.y<=f+.01&&p.vy<=0
 // Use actual speed after collision, not the sprint button, for the
 // extra push. Keep a running jump below the mantle-only ledges.
 if(takeoff)p.vy=5.52+.22*clamp(Math.hypot(p.vx,p.vz)/sprintSpeed,0,1)-.67*(p.lift||0)
 let dy=(p.vy-=15.45*dt)*dt
 if(dy>0&&blocked(p.x,p.z,p.y,.34,head+dy)){dy=0;p.vy=0}
 // Bill only actual movement. A wall, a held key at rest or a rejected
 // jump must not drain energy. Walk recovery continues with sprint held.
 const moved=Math.hypot(p.x-fromX,p.z-fromZ)
 if(takeoff&&dy>0)exert(p,jumpCost)
 else if(run&&!airborne&&m>.01&&moved>dt*.1)exert(p,runCost*dt)
 else{
  p.staminaWait=Math.max(0,(p.staminaWait||0)-dt)
  if(!airborne&&!p.staminaWait)p.stamina=Math.min(100,p.stamina+dt*(moved>dt*.1?16:20))
  if(p.stamina>=30)p.winded=false
 }
 p.y+=dy
 // Preserve the jump through its apex and let the landing settle. Walking
 // down a 20 cm step must not be classified as a jump.
 if(p.y<=f){
  if(p.vy< -3.9&&p.lift===1){
   const settle=clamp(1-(-p.vy-3.9)*.077,.76,1)
   p.vx*=settle;p.vz*=settle
  }
  p.y=f;p.vy=0;p.lift=Math.max(0,(p.lift||0)-dt*5)
 }else if(p.vy>0||p.y-f>.22||p.vy< -3||p.lift===1)p.lift=1
 else p.lift=Math.max(0,(p.lift||0)-dt*5)
 const old=p.peek||0
 p.peek=leanLimit(p,u.yaw||0,old+clamp(side-old,-dt*6.65,dt*6.65))
}
export function rayBox(x,y,z,dx,dy,dz,b){
 let u=(b.l-x)/(dx||1e-9),v=(b.r-x)/(dx||1e-9),a=(b.lo-y)/(dy||1e-9),c=(b.hi-y)/(dy||1e-9),m=(b.n-z)/(dz||1e-9),n=(b.s-z)/(dz||1e-9)
 let t=Math.max(0,Math.min(u,v),Math.min(a,c),Math.min(m,n))
 return Math.min(Math.max(u,v),Math.max(a,c),Math.max(m,n))>=t?t:Infinity
}
export function trace(x,y,z,dx,dy,dz,max=90,surface){
 let id=++rayNum,object=null,limit=max
 // Voxel traversal visits each ray cell exactly once, including vertical shots.
 let i=Math.floor(x/8),j=Math.floor(z/8)
 const sx=dx>=0?1:-1,sz=dz>=0?1:-1
 let tx=dx?((i+(dx>0?1:0))*8-x)/dx:Infinity,tz=dz?((j+(dz>0?1:0))*8-z)/dz:Infinity
 const ux=dx?8/Math.abs(dx):Infinity,uz=dz?8/Math.abs(dz):Infinity
 for(let t=0;t<=max;){
  const cell=i+j*64
  for(let list of [bins.get(cell),detailed.get(cell)]){
   if(!list)continue
   for(const b of list){
    if(b.ray===id||b.noBullet||b.tag==='glass')continue
    b.ray=id
    if(dy<=0&&b.lo>y||dy>=0&&b.hi<y)continue
    let d=rayBox(x,y,z,dx,dy,dz,b)
    if(d>=max)continue
    if(b.hit)d=b.hit(x,y,z,dx,dy,dz)
    if(d<max){max=d;object=b}
   }
  }
  if(tx===Infinity&&tz===Infinity)break
  if(tx<tz){i+=sx;t=tx;tx+=ux}else{j+=sz;t=tz;tz+=uz}
 }
 if(dy<0&&y>=-4&&(-4-y)/dy<max){max=(-4-y)/dy;object=null}
 if(dy<0&&y>=0){
  let t=-y/dy
  if(t<max&&roadY(x+t*dx,z+t*dz)===0){max=t;object=null}
 }
 if(surface&&max<limit){
  const b=object
  let n=[0,1,0]
  if(b){
   const X=x+max*dx,Y=y+max*dy,Z=z+max*dz
   const a=[Math.abs(X-b.l),Math.abs(X-b.r),Math.abs(Y-b.lo),Math.abs(Y-b.hi),Math.abs(Z-b.n),Math.abs(Z-b.s)]
   const i=a.indexOf(Math.min(...a))
   n=[0,0,0];n[i>>1]=i%2?1:-1
   if(b.normal)n=b.normal(X,Y,Z)
  }
  if(b?.tag==='coil'&&Math.abs(n[2])<.5){
   const a=x+max*dx-(b.l+b.r)/2,c=y+max*dy-2.79,h=Math.hypot(a,c)||1
   const sign=h<1?-1:1;n=[sign*a/h,sign*c/h,0]
  }
  surface.tag=b?.tag||'ground'
  surface.normal=n
  surface.hard=!!b&&b.mat!=='crete'&&!['tower','basin','concrete','stack','tunnel','ceiling'].includes(b.tag)
 }
 return max
}
let rayNum=0
export const dir=(yaw,pitch)=>[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
export function visible(a,b){
 const A=eyePoint(a),B=eyePoint(b),d=distance(A,B)||.01
 return d<90&&trace(A.x,A.y-.08,A.z,(B.x-A.x)/d,(B.y-A.y)/d,(B.z-A.z)/d,d)>=d-.1
}
