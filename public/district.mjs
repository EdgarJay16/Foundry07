import {galleryWidth,galleryHeight} from './park-zones.mjs'

// Horizontal coordinates in metres. The final element is the altitude of
// the walkable pad, not that of the signal lamp or the player's eye.
export function district(coop){
 const points=coop?[
  [-33,-27,'旋木广场','Carousel',0],[33,27,'糖果街','Candy Lane',0],
  [0,0,'摩天轮','Sky Wheel',0],[33,-27,'星光剧场','Starlight',0],[-33,27,'飞车站','Speedway',0],
  [0,-27,'北望台','North Deck',3],[0,27,'南观景廊','South Deck',3]
 ]:[
  [0,0,'中央钟庭','Clock Court',0],[-54,0,'客运西厅','West Hall',0],[54,0,'邮运东厅','East Hall',0],
  [0,-25,'北跨线桥','North Bridge',5],[0,25,'南跨线桥','South Bridge',5],
  [-68,0,'观景茶座','Sky Lounge',10],[68,0,'列车调度台','Dispatch',10]
 ]
 const sites=coop?[[2,48],[4,51],[-2,48],[-4,51],[-61,-45],[61,-45],[61,45],[-61,45],[-24,-49],[63,0],[-63,0],[24,-49]]:
  [[-75,51],[21,-55],[75,51],[-21,-55],[-75,-51],[21,55],[75,-51],[-21,55]]
 const spawns=sites.map(([x,z])=>({x,y:0,z,yaw:Math.atan2(-x,z),pitch:0}))
 // Index zero is the wide establishing shot. Subsequent frames follow
 // districtBriefings, independently of randomised mission order.
 const views=coop?[
  [-15,6,51,.26,.193],[3,2,21,-.13,.29],[-32,3,-14,-.73,.11],
  [34,4,45,.35,.035],[14,5.1,32,-1.73,-.13],[-51,2.1,41,.63,.095],[25,2,-15,.66,.19]
 ]:[
  [0,7.3,23,0,.031],[-26,8.1,4,1.421,.016],[-26,2.1,-6,-.83,.12],
  [-11,6.75,29,1.36,.013],[62,11.68,6,1.04,.065],[-62,11.7,6,-1.05,.037],[51,2,11,.42,.11]
 ]
 return {width:coop?70:88,depth:coop?56:68,points,spawns,views}
}

export function districtBriefings(coop){
 return coop?[
  ['摩天轮','Sky Wheel','轮下是最快的十字路。穿行前留意南北高台，从四根红柱后观察。','Under the wheel is the fastest crossing. Check both decks from the red piers.'],
  ['旋木广场','Carousel','沿红白顶棚找到旋木。售票廊底部可以穿行，绕到西侧再接应队友。','Follow the striped canopy. Slip through the ticket arcade to regroup on the west side.'],
  ['糖果街','Candy Lane','糖果招牌下有条捷径。队友顶住正面时，从东边的拱廊包抄。','The candy sign marks a shortcut. Flank through the east arcade while a teammate covers the front.'],
  ['南北观景台','Observation decks','朝摩天轮的内侧楼梯最近。若有人封锁，走外侧的双梯，从护栏缺口撤离。','Take the inner steps for speed. If watched, try the two outer stairs and drop through a break in the rail.'],
  ['飞车站','Speedway','沿赛道边的车库换弹，再穿过看台下方。不要和队友挤在同一扇门里。','Reload behind a garage, then cross under the stands. Split up at the entrances.'],
  ['星光剧场','Starlight','亮星标记东北剧场。走侧廊接近舞台，返回中央时留意北望台。','The star marks the northeast theatre. Approach through the side arcade and watch the North Deck on the way back.']
 ]:[
  ['中央钟庭 · 1F','Clock Court · 1F','大钟下方连接两翼。直穿最快，也会暴露在两座跨线桥的视野里。','The clock marks the shortest route between halls. Both bridges overlook the crossing.'],
  ['列车站台 · 1F','Platforms · 1F','从车门间穿过站台，避开桥上的视线。过道短，换弹前先退到车体后方。','Cross through the carriage doors to break sightlines from the bridges. Reload behind the train.'],
  ['南北跨线桥 · 2F','Crossings · 2F','北桥与南桥都能横穿车站。跟着楼梯的灯带上桥，借导视屏掩护换线。','Both bridges cross the tracks. Follow the lit stairs and use the information boards for cover.'],
  ['列车调度台 · 3F','Dispatch · 3F','从东厅上到桥层，两侧楼梯都通向调度台。守住一侧时，别忘了回头。','Head upstairs from East Hall. Stairs at both ends lead to Dispatch. Watch your back.'],
  ['观景茶座 · 3F','Sky Lounge · 3F','西侧茶座能观察桥层，近处却有盲区。沿楼下回廊接近，再从侧面上楼。','The west lounge overlooks the bridges but has a blind spot below. Approach along the gallery and climb from the side.'],
  ['邮运东厅 · 1F','East Hall · 1F','想避开钟庭就走邮运通道，在行李车后恢复。南北两端都能折返站台。','Use the mail hall to avoid the clock. Recover behind the baggage carts and return to the tracks at either end.']
 ]
}

// Shared centreline keeps the train and rolling sound in sync.
export function coasterPoint(a,offset=0){
 const radius=1+.031*Math.sin(7*a)
 return {x:(99*radius+offset)*Math.sin(a),y:14+6*Math.cos(7*a)+4*Math.sin(11*a),z:(84*radius+offset)*Math.cos(a)}
}

// Both operations use round loadouts. No randomized weapon, gear or ammunition
// anchors are emitted here, even for the local or offline room.
export function buildDistrict(coop,{box,stair}){
 const {width:w,depth:d}=district(coop)
 function solid(x,z,a,b,h,tag,mat='metal',y=0){box(x,h/2+y,z,a,h,b,mat,tag)}
 for(const s of [-1,1]){
  const tag=coop?'seawall':'stationWall',height=coop?3.4:31
  solid(s*w,0,.65,d*2,height,tag,'concrete')
  solid(0,s*d,w*2-.65,.65,height,tag,'concrete')
 }
 if(coop)buildPark(solid,stair)
 else buildStation(solid,stair)
}

function buildPark(solid,stair){
 // Raised arcades are open underneath. A pair of short wheel-side steps and
 // a second, wider set facing the perimeter leave two independent approaches.
 for(const s of [-1,1]){
  solid(0,s*27,41,10,.37,'deck','concrete',2.63)
  solid(s*34,0,10,18,.37,'deck','concrete',2.63)
  for(const side of [-1,1]){
   stair(side*6,s*16.6,0,3,s,3.8)
   stair(side*16,s*37.4,0,3,-s,3.8)
   stair(s*34,side*14.4,0,3,-side,4)
   for(const j of [-1,1]){
    solid(side*12,s*27+j*4.38,1,1,2.63,'strut')
    solid(s*34+j*4.39,side*7.9,1,1,2.63,'strut')
    solid(side*11,s*27+j*4.79,4.65,.36,1.07,'parapet','concrete',3)
   }
   solid(side*19.98,s*27,.76,7,1.03,'parapet','concrete',3)
   solid(side*7,s*27,2.4,2.4,2.65,'lookout','metal',3)
   solid(side*7,s*27,3.61,4.3,2.63,'routeBoard')
   solid(s*34+side*4.7,0,.52,11,1.03,'parapet','concrete',3)
   solid(s*34,side*5.1,4.4,1.48,2.21,'routeBoard')
   solid(s*22,side*5,4.2,3.2,1.18,'crate')
   const wing=(10-galleryWidth)/2
   solid(s*46,side*28,10,10,6-galleryHeight,'pavilion','concrete',galleryHeight)
   for(const j of [-1,1])solid(s*46,side*28+j*(galleryWidth+wing)*.5,10,wing,galleryHeight,'stall','concrete')
   solid(s*18,side*17,5,9,4.6,'relay')
   solid(s*25,side*40,12,5,3,'cargo')
   solid(s*54,side*11,6,4,1.4,'crate')
   solid(s*10,side*7,4,4,2.5,'crate')
   solid(s*13.8,side*10.5,2.94,3.75,2.6,'routeBoard')
   solid(s*42,side*13,6,3,2.35,'routeBoard')
   solid(s*30.35,side*5.3,2.2,3.08,2.35,'routeBoard')
   solid(s*22,side*35,3.3,4.54,2.45,'routeBoard')
   solid(s*33,side*22,4.5,1.4,2.32,'routeBoard')
   solid(s*13.25,side*53,3.36,5.27,2.86,'routeBoard')
   solid(s*55,side*21,4,4,3.68,'relay')
   solid(s*31,side*18.5,7,2,1.15,'parapet','concrete')
   solid(s*11,side*43,4,7,3.1,'relay')
   solid(s*4.8,side*4.8,.99,.99,4.45,'mast')
   // A covered outer circuit with turns at every quadrant. The facades
   // double as visual spawn shields and mark reload pockets behind them.
   solid(s*56,side*41,4,11,3.65,'relay')
   solid(s*46,side*48,7,5,3.1,'relay')
   solid(s*63,side*30,11.68,4,3,'cargo')
   solid(s*60.75,side*16,4,6,3.5,'relay')
   solid(s*39,side*37,4,2,1.18,'crate')
   solid(s*27,side*30,2,3.2,1.14,'crate')
   solid(s*38,side*24,2,3.2,1.14,'crate')
  }
  solid(s*48,4*s,6,7,4,'relay')
  solid(s*17,0,2.83,8.8,3.16,'relay')
  solid(s*56,0,2.6,11,3.9,'relay')
  solid(s*6.6,-4*s,2.4,1.2,.94,'crate')
  solid(0,s*40,8.8,3,3.6,'relay')
  solid(s*17,-49,3,9,2.42,'routeBoard')
 }
}

function buildStation(solid,stair){
 // Opposite halls connect via two through-running bridges. Under each is
 // an independent sheltered transfer through the open doorways of the train.
 solid(0,0,175.35,135.35,.45,'stationRoof','metal',30.8)
 for(const s of [-1,1]){
  solid(0,s*25,116,11,.46,'deck','concrete',4.54)
  solid(s*67,0,18,78,.46,'deck','concrete',4.54)
  solid(s*68,0,16,20,.43,'deck','concrete',9.57)
  solid(s*68,0,16,20,.36,'suiteRoof','metal',14.2)
  // End screens turn each 3F pad into a defensible room, not a sniper ledge.
  solid(s*75.78,0,.44,19,3.45,'panelling','concrete',10)
  solid(s*60.19,0,.36,6,2.51,'panelling','concrete',10)
  solid(s*76,0,.38,58,1.19,'parapet','concrete',5)
  solid(s*58.22,0,.4,11,2.74,'panelling','concrete',5)
  solid(s*65,0,6,3.8,3.26,'lift','metal',0)
  solid(s*44,0,4.2,13,3.89,'ticker')
  solid(s*25.5,0,5.6,8.5,3.34,'office')
  solid(s*78,0,7,6,3.3,'lift')
  solid(s*16,0,4,5.4,1.18,'counter')
  solid(s*6,s*3,2.45,2.68,1.08,'counter')
  solid(s*5,-s*6,4.2,2.52,2.42,'ticker')
  solid(0,s*46,8.4,4.3,4.15,'office')
  solid(0,s*55,4,3,2.8,'ticker')
  solid(0,s*65.6,6,4.06,2.81,'ticker')
  solid(s*86,s*9,3.28,5,3.6,'office')
  solid(0,s*61,14,5,3.27,'ticker')
  // Staggered cabins and posts interrupt the bridge's longitudinal view.
  solid(s*6,-s*24.5,2.55,3.2,2.6,'ticker','metal',5)
  solid(s*7,s*26.1,2.18,3.45,1.08,'counter','metal',5)
  solid(s*36,0,5,14,4.08,'coach')
  for(const t of [-1,1]){
   // The aisle continues into the side galleries. Stairs align on a whole
   // number of treads, with 4+ metres of clearance at both landings.
   for(const x of [14,53])stair(s*x,t*10.5,0,5,t,4.8)
   for(const x of [25,46])stair(s*x,t*39.5,0,5,-t,4.8)
   stair(s*67,t*48,0,5,-t,5.4)
   stair(s*68,t*19,5,5,-t,4.6)
   for(const j of [1,2]){
    solid(s*36,t*22*j,5,14,4.08,'coach')
    solid(s*36,t*(22*j-11),5,8,.48,'vestibule','metal',3.6)
   }
   solid(s*36,t*57.5,5,13,4.08,'cab')
   for(const p of [9.5,20,29,43,56]){
    solid(s*p,t*25,1.06,1.2,4.54,'pillar','concrete')
   }
   // Passenger pockets between the arches. The same kit serves the
   // parcel hall, but its shorter bay screens leave a flanking passage.
   for(const p of [13,31,37]){
    solid(s*74,t*p,.97,1.2,4.54,'pillar','concrete')
    solid(s*59,t*p,.97,1.2,4.54,'pillar','concrete')
   }
   for(const x of [63,73]){
    solid(s*x,t*7.4,1.68,1.25,4.54,'pillar','concrete')
    solid(s*x,t*7.4,1.68,1.25,4.57,'pillar','concrete',5)
   }
   solid(s*69,t*5.38,4.4,1.4,1.14,'counter','metal',10)
   solid(s*60.3,t*7,.42,4.86,1.09,'parapet','concrete',10)
   solid(s*63,t*9.84,4,.3,1.15,'parapet','concrete',10)
   solid(s*58.18,t*12.8,.36,8.2,1.13,'parapet','concrete',5)
   solid(s*63,t*26.2,4.68,3.5,2.93,'office','metal',5)
   solid(s*73,t*22,2.2,9,1.15,'counter','metal',5)
   solid(s*70,t*33,5.64,3,2.64,'ticker','metal',5)
   solid(s*47.8,t*24,2.84,4,2.63,'ticker','metal',5)
   solid(s*35,t*27,7.56,3,2.93,'office','metal',5)
   solid(s*24,t*22,2.37,2.35,1.08,'counter','metal',5)
   solid(s*17,t*26,4.6,1.65,2.55,'ticker','metal',5)
   for(const x of [8,21,34,47])solid(s*x,t*19.7,x===34?17:5.7,.36,1.04,'parapet','concrete',5)
   for(const x of [8,18,34,53])solid(s*x,t*30.3,x===34?12:6,.36,1.04,'parapet','concrete',5)
   // Low planters and freestanding displays create both breakable sight
   // lines and 90-degree corners where a player can leave the firefight.
   solid(s*10,t*13,2,2,16.6,'column','concrete')
   solid(s*30,t*16,2,2,16.6,'column','concrete')
   solid(s*43,t*18,2,2,16.6,'column','concrete')
   solid(s*30,t*36,2,2,16.6,'column','concrete')
   solid(s*12,t*44,2,2,16.6,'column','concrete')
   solid(s*49,t*41.5,2,2,16.6,'column','concrete')
   solid(s*12,t*30,5,2.12,1.17,'counter')
   solid(s*18,t*32,3.3,6.44,3.1,'lift')
   solid(s*8,t*39,3.45,5.25,2.4,'ticker')
   solid(s*20,t*19,3.35,8,3.23,'office')
   solid(s*23,t*11,3,6.71,3.06,'office')
   solid(s*32,t*24,2.62,2.65,2.69,'ticker')
   solid(s*40.5,t*22,3.28,3.76,2.26,'ticker')
   solid(s*59,t*21,6,3,3.37,'office')
   solid(s*71,t*13,3,3,2.4,'ticker')
   solid(s*28.5,t*9,3,3.5,1.11,'cart')
   solid(s*44,t*11,3.55,2.15,1.16,'cart')
   solid(s*52,t*26,3.73,3.55,3,'lift')
   solid(s*55,t*6,5.5,2.5,1.08,'counter')
   solid(s*65,t*17,7,3,2.72,'office')
   solid(s*67,t*32,5,3.55,1.16,'cart')
   solid(s*78,t*22,5.6,6,3.93,'office')
   solid(s*17,t*42,5,4.23,3.84,'office')
   solid(s*29,t*51,2.65,11,3.2,'ticker')
   solid(s*9,t*55,4.4,6,1.12,'cart')
   solid(s*64,t*56,3.62,10,3.94,'ticker')
   solid(s*54,t*48,10,4.72,3.78,'office')
   solid(s*42,t*54,3.62,9,1.13,'counter')
   solid(s*81,t*38,7,6,3.3,'lift')
  }
 }
}
