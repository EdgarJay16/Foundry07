import {galleryWidth,galleryHeight} from './park-zones.mjs'
// Horizontal coordinates in metres. Visual trim is generated from these same
// solids. Keep the objective pads and their approach stairs clear of spawns.
export function district(coop){
 const points=coop?[
  [0,0,'中央泵房','Pump hall'],[-39,0,'西闸','West locks'],[39,0,'东闸','East locks'],
  [0,-33,'进水口','Intake'],[0,33,'船坞','Docks']
 ]:[
  [-33,-27,'旋木广场','Carousel'],[33,27,'糖果街','Candy Lane'],
  [0,0,'摩天轮','Sky Wheel'],[33,-27,'星光剧场','Starlight'],[-33,27,'飞车站','Speedway']
 ]
 const sites=coop?[[0,48],[4,49],[-4,49],[0,51],[-54,-44],[54,-44],[54,44],[-54,44],[0,-49],[59,0],[-59,0],[29,-49]]:
  [[-60,42],[0,-51],[60,42],[-60,-42],[0,51],[60,-42],[-64,0],[64,0]]
 const spawns=sites.map(([x,z])=>({x,y:0,z,yaw:Math.atan2(-x,z),pitch:0}))
 const views=coop?[[8,9,47,-.16,-.13],[0,2.3,21,0,.09],[-50,4,24,.92,-.04],[34,8,39,-.78,-.12]]:
 [[-15,6,51,.26,.193],[3,2,24,-.13,.29],[-32,3,-14,-.73,.11],[34,4,45,.35,.035]]
 return {width:coop?64:70,depth:56,points,spawns,views}
}
// Shared centreline keeps the distant roll attached to the visible train.
// The renderer and the mixer both use seconds from the performance clock.
export function coasterPoint(a,offset=0){
 const radius=1+.031*Math.sin(7*a)
 return {x:(99*radius+offset)*Math.sin(a),y:14+6*Math.cos(7*a)+4*Math.sin(11*a),z:(84*radius+offset)*Math.cos(a)}
}
export function buildDistrict(coop,{box,stair,drop,blocked}){
 const {width:w,depth:d,points}=district(coop)
 function solid(x,z,a,b,h,tag,mat='metal',y=0){box(x,h/2+y,z,a,h,b,mat,tag)}
 for(const s of [-1,1]){
  solid(s*w,0,.65,d*2,3.4,'seawall','concrete')
  solid(0,s*d,w*2,.65,3.4,'seawall','concrete')
 }
 function deck(x,z,a,b,dir){
  solid(x,z,a,b,3,'deck','concrete')
  stair(x,z-dir*(b/2+5.4),0,3,dir,3.6)
  for(const s of [-1,1])solid(x+s*(a/2-.5),z,1,b*.7,1,'parapet','concrete',3)
  drop(x,z,2,3)
 }
 if(coop){
  // Four turbine beds surround the through-running nave. Two high
  // inspection platforms cover the east and west cargo loops.
  for(const x of [-1,1])for(const z of [-1,1]){
   solid(13*x,11*z,9,12,4.3,'turbine')
   solid(24*x,16*z,2.2,2.2,12,'column')
   solid(24*x,6*z,2.2,2.2,12,'column')
   solid(24*x,11*z,2,11,.9,'pipe','metal',9)
   solid(45*x,34*z,13,6,3.5,'cargo')
   solid(30*x,31*z,6,7,5,'pump')
   solid(11*x,39*z,4,4,1.3,'crate')
   solid(52*x,9*z,3,10,3.2,'cargo')
   solid(5*x,22*z,5,2.4,1.05,'crate')
   solid(33*x,9*z,5,3,1.22,'crate')
  }
  for(const s of [-1,1]){
   deck(44*s,-19,15,6,-1);deck(44*s,19,15,6,1)
   solid(0,16*s,50,1,1.45,'girder','metal',10.5)
   solid(0,6*s,50,1,1.45,'girder','metal',10.5)
   solid(19*s,37,3,12,3,'cargo')
   solid(19*s,-37,4,8,4.2,'pump')
   solid(5*s,0,1.3,5,1.02,'crate')
  }
 }else{
  // A seaside midway, with diagonal lanes and elevated firing steps.
  for(const s of [-1,1]){
   deck(0,s*27,19,10,s)
   deck(s*34,0,10,14,-s)
   for(const a of [-1,1]){
    const wing=(10-galleryWidth)/2
    solid(s*46,a*28,10,10,6-galleryHeight,'pavilion','concrete',galleryHeight)
    for(const j of [-1,1])solid(s*46,a*28+j*(galleryWidth+wing)*.5,10,wing,galleryHeight,'stall','concrete')
    solid(s*18,a*18,5,12,4.6,'relay')
    solid(s*25,a*40,12,5,3,'cargo')
    solid(s*54,a*11,6,4,1.4,'crate')
    solid(s*10,a*7,4,4,2.5,'crate')
    solid(s*32,a*17,7,2,1.15,'parapet','concrete')
    solid(s*10,a*42,3,6,2.6,'relay')
    solid(s*22,a*5,4.2,3.2,1.18,'crate')
    solid(s*4.8,a*4.8,.99,.99,4.45,'mast')
   }
   solid(s*46,4*s,6,7,4,'relay')
   solid(s*5,-4*s,2.4,1.2,.94,'crate')
  }
 }
 for(const [x,z] of points)for(const s of [-1,1]){
  if(!blocked(x+6*s,z+3,0,1.45))solid(x+6*s,z+3,2.2,1.5,1.05,'crate')
 }
 for(let x=-w+7;x<w-3;x+=8)for(let z=-d+7;z<d-3;z+=8){
  if(!blocked(x,z,0,1.1,6))drop(x,z,2)
 }
}
