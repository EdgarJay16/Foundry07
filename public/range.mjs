// Local practice only. This module never receives a socket or a room.
import {guns,move,clamp,eyePoint,box,blocks} from './world.mjs'
import {spawnArmor} from './support.mjs'
import {bowId,bowStep} from './archery.mjs'
import {launchArrow,advanceArrow} from './arrow-flight.mjs'
import {freshLoadout,capacity,part,slots,reloadTime,armorCap} from './loadout.mjs'
import {advanceHandling,applyDamage,resolveShot,cycleDelay,decayDelay,beginSwitch,advanceSwitch} from './arsenal.mjs'

export const rack=[4,9,0,1,8,7,5,10,6,2,3,11,12]
export const hotkeys=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','BracketRight']
export const line={x:115,y:12,z:80}
export const sideWall=14.6,endWall=27.6
const wallHeight=5
export const paper={x:5.7,y:1.62,distance:10,size:3.2}
const lanes=[[-3.3,5],[0,10],[-4.9,15,1.62],[4.6,20],[-4.6,40]]
const dt=1/30

// Raised above the foundry. Register the exact same boxes for walking, lean,
// bullet intersection and rendering, once on the dedicated practice page.
let deck,deckWorld
export function installDeck(){
 if(deckWorld===blocks)return deck
 deckWorld=blocks
 deck=[]
 function solid(x,y,z,w,h,d,material,tag){
  deck.push(box(line.x+x,line.y+y,line.z+z,w,h,d,material,tag))
 }
 solid(0,-.3,-20,30,.6,56,'crete','deck')
 for(const s of [-1,1]){
  solid(s*(sideWall+.2),wallHeight/2,-20,.4,wallHeight,56,'iron','baffle')
  solid(0,wallHeight/2,-20+s*(endWall+.2),sideWall*2,wallHeight,.4,'iron','baffle')
 }
 solid(paper.x,paper.y,-paper.distance-.11,paper.size,paper.size,.22,'iron','paper')
 return deck
}

function origin(){
 return {...line,vx:0,vy:0,vz:0,lift:0,peek:0,crouch:0,yaw:0,pitch:0,travel:0,pace:0,speed:0,climb:null,stamina:100,staminaWait:0,winded:false,swapTicks:0}
}
const emptyScore=()=>({shots:0,hits:0,heads:0,kills:0,damage:0,paper:0})
export function createRange(emit=()=>{},random=Math.random){
 const p={...origin(),id:0,name:'01',hp:100,armor:spawnArmor,heal:0,shot:0,seq:0,...freshLoadout()}
 p.owned.fill(true);p.mags[12]=guns[12].mag
 const targets=lanes.map(([offset,distance,span],n)=>({
  ...origin(),id:n+1,name:distance+' m',weapon:3,bits:0,load:0,ads:false,
  offset,distance,span,x:line.x+offset,z:line.z-distance,yaw:Math.PI,forward:0,lateral:0
 }))
 const scores=guns.map(emptyScore),arrows=[]
 const state={
  player:p,targets,scores,players:[p,...targets],id:p.id,time:1,items:'',zone:{x:0,z:0,r:0},
  owned:p.owned,mags:p.mags,mods:p.mods,bag:p.bag,get heat(){return p.heat},
  // Even a jump at a corner stays below all four opaque baffles.
  // Leave 25 cm of overlap to keep the skyline conservative.
  horizon:line.y+wallHeight-.25,near:.046,
  armored:false,moving:true,endless:false,select,mount,reset,reload,step,setOption
 }
 function restore(q){
  q.hp=100;q.armor=state.armored?armorCap:0;q.respawn=0
 }
 function ready(reset=false){
  arrows.length=0
  if(reset||p.weapon!==12)p.mags[p.weapon]=capacity(p)
  p.cd=Math.max(.21,(p.swapTicks||0)/30);p.ads=false;p.load=p.sight=p.moveCone=p.heat=0
  p.drawTicks=p.drawSeq=0
  for(const target of targets)restore(target)
 }
 function select(i){
  if(!rack.includes(i)||i===p.weapon)return false
  p.weapon=i;p.bits=p.mods[i];ready();beginSwitch(p)
  return true
 }
 function mount(id){
  const a=part(id)
  if(!a?.allow.includes(p.weapon))return false
  p.bits=p.mods[p.weapon]=(p.bits&~slots[a.slot])|(p.bits&a.bit?0:a.bit)
  ready()
  return true
 }
 function reset(){
  Object.assign(p,origin())
  scores[p.weapon]=emptyScore()
  state.time=1
  for(const q of targets){
   q.x=line.x+q.offset
   q.travel=q.pace=q.speed=q.sink=q.lean=q.stride=q.lateral=0
  }
  ready(true)
 }
 function setOption(key){
  if(!['armored','moving','endless'].includes(key))return
  state[key]=!state[key]
  if(key==='endless'){p.load=0;if(p.weapon!==12)p.mags[p.weapon]=capacity(p)}
  else for(const q of targets)restore(q)
 }
 function reload(){
  if(p.weapon===12||p.weapon===3||p.swapTicks||p.load||p.mags[p.weapon]>=capacity(p))return
  p.load=reloadTime(p.weapon,p.bits)
  emit({event:'reload',i:p.weapon,duration:p.load})
 }
 function updateTargets(){
  for(const q of targets){
   if(q.respawn&&state.time>=q.respawn)restore(q)
   if(!q.span||!q.hp)continue
   const x=state.moving?line.x+q.offset+Math.sin((state.time-1)*1.5)*q.span:q.x
   const delta=x-q.x
   const old=q.previous??={}
   old.x=q.x;old.y=q.y;old.z=q.z
   q.x=x;q.travel+=Math.abs(delta)
   q.speed=Math.abs(delta)/(dt*7.6);q.pace=q.speed*1.5;q.lateral=-Math.sign(delta)
   q.sink=q.pace*(.061-.025*Math.cos(q.travel*4.34))
   q.stride=Math.sin(q.travel*2.17)*q.pace;q.lean=.045*q.pace
  }
 }
 function damage(score,q,n){
  const result=applyDamage(q,n)
  if(result.kill){q.respawn=state.time+1.06;score.kills++}
  return result
 }
 function confirm(score,shot,hit){
  const board=shot.tag==='paper'||shot.extra?.some(h=>h.tag==='paper')
  if(hit||board)score.hits++
  if(board)score.paper++
  if(hit){
   score.damage+=hit.amount
   if(hit.head)score.heads++
   emit(hit)
  }
 }
 function fire(draw){
  const i=p.weapon,score=scores[i]
  if((!state.endless||i===bowId)&&i!==3)p.mags[i]--
  p.cd=cycleDelay(p.cd,i);p.shot++;score.shots++
  const {x,y,z}=eyePoint(p)
  if(i===bowId){
   const arrow=launchArrow(p,[x,y,z],draw,random)
   arrows.push(arrow)
   emit({event:'shot',...arrow.shot})
   return
  }
  const poses=targets.filter(q=>q.hp>0).map(q=>[q,q])
  const {hit,shot}=resolveShot(p,poses,[x,y,z],(q,n)=>damage(score,q,n),true,random)
  confirm(score,shot,hit)
  emit({event:'shot',...shot})
 }
 function step(u){
  if(p.swapTicks){u={...u};advanceSwitch(p,u)}
  state.time+=dt
  updateTargets()
  if(arrows.length){
   const score=scores[bowId]
   for(let j=arrows.length-1;j>=0;j--){
    const result=advanceArrow(arrows[j],dt,targets,(q,n)=>damage(score,q,n))
    if(!result)continue
    arrows.splice(j,1)
    if(!result.impact)continue
    confirm(score,result.impact,result.hit)
    emit({event:'arrowImpact',...result.impact})
   }
  }
  p.yaw=u.yaw;p.pitch=u.pitch;p.seq=u.seq
  p.ads=!!u.ads&&!p.load
  const x=p.x,z=p.z
  move(p,{...u,run:u.run&&!u.crouch&&!u.peek&&!u.fire&&!u.ads&&!p.load},dt)
  const travel=Math.hypot(p.x-x,p.z-z)
  p.travel+=travel;p.speed=clamp(travel/(dt*7.6),0,1);p.pace=clamp(p.speed*1.5,0,1)
  advanceHandling(p,dt)
  p.cd=decayDelay(p.cd,u.fire)
  if(p.load>0&&(p.load-=dt)<=0){p.load=0;p.mags[p.weapon]=capacity(p)}
  if(p.weapon===bowId){
   const draw=bowStep(p,u,p.cd<=0&&!p.load&&!p.climb&&p.mags[bowId])
   if(draw)fire(draw)
   return
  }
  if(p.cd>0||p.load||p.climb)return
  if(!p.mags[p.weapon])reload()
  else if(u.fire)fire()
 }
 select(rack[0]);p.cd=p.swapTicks=0
 return state
}
