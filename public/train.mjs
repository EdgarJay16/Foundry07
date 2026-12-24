// Strait Express. Metres in the train's frame. The sea bridge moves past
// the convoy, never the floor under a player's feet or the hit volumes.
export const trainBounds={halfWidth:7,halfDepth:50,deck:3.2,rake:46,gauge:2.6,speed:19.2}
export const carLength=18.4,span=48
export const trainGround=(x,z)=>Math.abs(x)<=trainBounds.gauge&&Math.abs(z)<=trainBounds.rake?0:-6
export function trainSpawn(side,roof,lane=0){
 const sign=side?-1:1
 return {x:lane*.7,y:roof?3.2:0,z:43*sign,yaw:side?Math.PI:0,pitch:-.5,drop:null,vx:0,vy:0,vz:0}
}
export const trainSpawns=[trainSpawn(0,false),trainSpawn(1,false)]
const view=(x,y,z,u,h,v)=>[x,y,z,Math.atan2(u-x,z-v),Math.atan2(h-y,Math.hypot(x-u,z-v))]
export const trainViews=[
 view(-7.72,6.28,27,-1.48,2.12,14),
 view(-.38,1.54,42.1,.52,1.46,34.87),
 view(1.02,4.78,39.1,-.73,4.19,28.73),
 view(1.26,1.48,35.41,1.53,2.58,29.9),
 view(-.02,1.53,6.41,-.42,1.29,-3.32)
]
export const trainBriefings=[
 ['邮运车厢','Mail coach','各自从列车一端出发，车顶或车厢内备有四把满配枪和弹药。','Each end has four fitted guns and ammunition on your starting deck.'],
 ['车顶通道','Roof walk','通风机组可以挡住来火，沿外沿绕行时留意脚下，坠车立即出局。','Use the air handlers for cover. A fall over the edge is fatal.'],
 ['检修阶梯','Access stairs','四组黄边阶梯连接两条进攻路线。上楼前先检查开口两侧。','Four yellow-edged stairwells link the decks. Check both sides of each hatch.'],
 ['中枢货舱','Transfer coach','两层都有补给。车厢内可以绕行货箱，敞开的装卸门外没有站台。','Resupply on either deck. Flank around crates and avoid the open loading doors.']
]
let cached
export function trainPlan(){
 if(cached)return cached
 const parts=[],stairs=[],sites=[],lamps=[],panels=[]
 const add=(kind,x,y,z,w,h,d,tag='wall',more={})=>{
  const p={kind,x,y,z,w,h,d,tag,...more}
  parts.push(p)
  return p
 }
 const deck=(x0,x1,z0,z1)=>add('roof',(x0+x1)/2,3.1,(z0+z1)/2,x1-x0,.2,z1-z0,'deck')
 const site=(x,y,z,t)=>sites.push({x,y,z,t})
 // The first four blocks of six anchors are the two possible starts per
 // side. Unused starting decks remain empty for the entire point.
 for(const side of [0,1])for(const y of [0,3.2]){
  const s=side?-1:1
  // All four weapons are within the default 2.65 m pickup radius even
  // at either lateral spawn. Do not put an ammo case in front of a gun.
  for(const [x,z,t] of [[-.704,41.61,0],[.704,41.61,1],[-.69,40.82,6],[.69,40.82,7],[-1.6,39.47,2],[1.6,39.47,2]])site(s*x,y,s*z,t)
 }
 for(const s of [-1,1]){
  for(const [x,z,t] of [[.68,23.68,14],[-.32,16.28,4],[1.32,10.96,16],[-1.41,2.81,17]]){
   site(x*s,0,z*s,t)
  }
  for(const [x,z,t] of [[-.56,24.42,16],[1.47,17.04,14],[.19,11.58,4],[-1.39,2.29,17]]){
   site(x*s,3.2,z*s,t)
  }
  // A solid end wall in the cabin. Only the open roof has an end drop.
  add('end',0,1.49,45.91*s,5.02,2.98,.18)
  for(const [z,dir] of [[33.84,-1],[3.36,1]]){
   const stair={x:1.51*s,z:z*s,y:0,rise:3.2,dir:dir*s,w:1.9,n:16}
   stairs.push(stair)
   for(let i=0;i<16;i++){
    const h=(i+1)*.2
    add('step',stair.x,h*.5,stair.z+(i+.5)*.36*stair.dir,stair.w,h,.36,'step',{dir:stair.dir})
   }
  }
  // Utility rooms, fire cabinets, canvas-wrapped freight and seat banks
  // are half-turn symmetric so the approaches have the same exposure.
  const prop=(kind,x,z,w,h,d,y=0)=>add(kind,x*s,y+h/2,z*s,w,h,d,'furniture',{s})
  prop('equipment',-1.04,37.43,2.69,2.79,1.02)
  prop('bench',-1.89,31.6,1.02,1.22,2.94)
  prop('bench',-1.89,28.66,1.02,1.22,2.94)
  prop('freight',1.38,21.8,1.91,1.76,1.74)
  prop('freight',-1.32,18.91,1.99,1.1,1.71)
  prop('equipment',.99,14.5,2.71,2.79,1.03)
  prop('sack',-1.93,11.35,.91,1.08,1.66)
  prop('freight',-1.495,5.91,1.64,1.78,1.79)
  prop('vent',-1.06,36.92,2.42,1.86,1.67,3.2)
  prop('hood',-1.71,30.81,1.12,.91,2.15,3.2)
  prop('vent',1.05,21.47,2.42,1.61,2.06,3.2)
  prop('hood',-1.51,18.2,1.67,.98,1.52,3.2)
  prop('vent',-.97,13.62,2.54,1.86,1.47,3.2)
  prop('hood',-1.89,6.82,.92,.89,2.04,3.2)
  prop('hood',1.81,1.86,1.06,1.14,1.16,3.2)
 }
 // Roof plates stop at the true edges of each stair opening. The floor
 // extends 0.19 m outside the end treads so players need not time a jump.
 let previous=-46
 for(const s of stairs.slice().sort((a,b)=>a.z-b.z)){
  const a=s.z-s.dir*.49,b=s.z+s.dir*(s.n-1)*.36
  const low=Math.min(a,b),high=Math.max(a,b)
  deck(-2.6,2.6,previous,low)
  if(s.x<0)deck(-.52,2.6,low,high)
  else deck(-2.6,.52,low,high)
  previous=high
 }
 deck(-2.6,2.6,previous,46)
 for(const z of [-27.6,-9.2,9.2,27.6]){
  // Articulated gangways. Keep an open lane alongside the upper turn.
  const side=Math.sign(z)
  for(const s of [-1,1])add('bellows',s*2.51,1.49,z,.18,2.98,.13)
  add('gangway',-side*2.02,1.49,z,1.04,2.98,.66)
  add('lintel',side*.49,2.646,z,3.94,.668,.66)
 }
 add('freight',0,.548,0,2.07,1.096,1.06,'furniture',{s:1})
 for(let car=-2;car<=2;car++){
  const center=car*carLength
  for(const s of [-1,1])for(let j=-3;j<=3;j++){
   const x=s*2.51,z=center+j*2.61,w=.18,d=2.61
   const opening=car===0?j===0:Math.abs(car)===1&&j===0
   const cargo=car===0||Math.abs(car)===1
   const blank=Math.abs(j)===3||cargo&&Math.abs(j)===1
   panels.push({s,car,j,x,z,d,cargo,opening,blank})
   if(opening){
    add('beam',x,2.74,z,w,.48,d)
    for(const k of [-1,1])add('post',x,1.25,z+k*1.205,w,2.5,.2)
   }else if(blank)add('skin',x,1.49,z,w,2.98,d)
   else{
    add('sill',x,.465,z,w,.93,d)
    add('beam',x,2.644,z,w,.672,d)
    for(const k of [-1,1])add('post',x,1.619,z+k*1.107,w,1.378,.396)
    add('window',x,1.619,z,.048,1.378,1.818,'glass')
   }
  }
  for(const dz of [-6,-2,2,6])lamps.push({x:0,z:center+dz,h:2.88})
 }
 cached={parts,stairs,sites,lamps,panels}
 return cached
}
export function populateTrain({box,drop,lamp,stairs}){
 const layout=trainPlan()
 for(const b of layout.parts){
  const block=box(b.x,b.y,b.z,b.w,b.h,b.d,'iron',b.tag)
  block.trainRole=b.kind
 }
 stairs.push(...layout.stairs)
 for(const l of layout.sites)drop(l.x,l.z,l.t,l.y)
 for(const l of layout.lamps)lamp(l.x,l.z,l.h,false,0,false)
}
