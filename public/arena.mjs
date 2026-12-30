import {capacityFor} from './seats.mjs'
import {rounds} from './round-rules.mjs'
// A reserved first hex digit routes six-character invitations before assets load.
export const isSchoolCode=code=>/^A[0-9A-F]{5}$/i.test(code||'')
const here=typeof location!=='undefined'?new URL(location.href):null
const join=here?.hash.match(/^#join=([a-f0-9]{6})$/i)
export const isTrainCode=code=>/^B[0-9A-F]{5}$/i.test(code||'')
export const mapForCode=code=>isSchoolCode(code)?'school':isTrainCode(code)?'train':/^C[0-9A-F]{5}$/i.test(code)?'tide':/^D[0-9A-F]{5}$/i.test(code)?'relay':'foundry'
const requested=here?join?mapForCode(join[1]):here.searchParams.get('map'):globalThis.process?.env?.F07_MAP
// Per-process on a room server, live bindings in the client. Prepare optional
// modules before committing the change so a failed fetch leaves the old arena intact.
export let expedition,coop,roomSize,arenaName,school,train,campus,capacity,arenaPath,stageSeconds,matchSeconds
export async function activateArena(map){
 const building=map==='school'?await import('./campus.mjs'):null
 coop=map==='tide'
 expedition=coop||map==='relay'
 arenaName=expedition||map==='school'||map==='train'?map:'foundry'
 school=arenaName==='school'
 train=arenaName==='train'
 campus=building
 roomSize=capacityFor(arenaName)
 capacity=coop?12:roomSize
 arenaPath=expedition?'/?arena='+arenaName:arenaName==='foundry'?'/':'/'+arenaName
 stageSeconds=expedition?rounds.seconds:school?80:140
 matchSeconds=stageSeconds*(expedition?rounds.count:3)
}
await activateArena(requested)
export const levelOf=y=>Math.min(3,Math.max(0,Math.floor((y+.6)/4)))
export const outsideZone=(p,z)=>z.sealed!==undefined?!!(z.sealed&(1<<levelOf(p.y))):z.duel||z.ex?false:Math.hypot(p.x-z.x,p.z-z.z)>z.r||z.height!==undefined&&Math.abs(p.y-z.y)>z.height
export const zoneDamage=(p,z)=>!expedition&&!train&&!p.drop&&p.hp>0&&outsideZone(p,z)?(school?6+z.stage*2:z.stage*4):0

// The final floor is announced a stage before the vertical boundary moves.
// A horizontal circle alone can look safe even while another floor is sealed.
export function floorGuide(p,z){
 if(z.sealed!==undefined){
  const here=levelOf(p.y),blocked=outsideZone(p,z)
  if(!blocked&&z.warning!==here)return null
  const safe=[0,1,2,3].filter(f=>!(z.sealed&(1<<f))&&f!==z.warning)
  const goal=safe.sort((a,b)=>Math.abs(a-here)-Math.abs(b-here))[0]
  if(goal===undefined||goal===here)return null
  const dir=Math.sign(goal-here)
  return {goal:goal+1,dir,blocked,entry:(dir>0?20.07:23.93)*(p.x<0?-1:1),z:-3.35,onStairs:Math.abs(p.x)>18&&p.z< -3.35}
 }
 if(z.next?.y===undefined)return null
 const goal=levelOf(z.next.y),level=levelOf(p.y)
 const blocked=z.height!==undefined&&Math.abs(p.y-z.y)>z.height
 const dir=blocked?Math.sign(z.y-p.y):Math.sign(goal-level)
 if(!dir)return null
 const entry=(dir>0?20.07:23.93)*(p.x<0?-1:1)
 const onStairs=Math.abs(p.x)>18&&p.z< -3.35
 return {goal:goal+1,dir,blocked,entry,z:-3.35,onStairs}
}

export function floorOrder(random=Math.random){
 // Close one of the two outermost remaining floors. This still permits
 // all four finals and never splits the survivors across a lethal middle.
 const order=[]
 let lo=0,hi=3
 const final=Math.floor(random()*4)
 while(lo<hi)order.push(lo===final||hi!==final&&random()<.5?hi--:lo++)
 return [...order,final]
}
export function evacuation(order,time){
 const t=Math.max(0,time),i=Math.min(2,Math.floor(t/stageSeconds)),u=t-stageSeconds*i
 const closing=u>=36
 const closed=order.slice(0,i+Number(closing))
 const sealed=closed.reduce((b,f)=>b|(1<<f),0)
 const rest=order.slice(i+1)
 const next={x:0,z:-1.5,y:order[3]*4,r:30}
 const final=rest.length===1?rest[0]:undefined
 return {x:0,z:-1.5,r:50,stage:i+1,closing,left:Math.ceil(Math.max(0,(closing?stageSeconds:36)-u)),
  sealed,warning:closing?-1:order[i],last:order[i],final,next:final===undefined?{x:0,z:-1.5,r:30}:next,y:order[3]*4}
}
