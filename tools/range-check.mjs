// Exercise the real collision grid, practice session and Three geometry in Node.
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {guns,blocks,floor,trace,rng} from '../public/world.mjs'
import {attachments,capacity,armorCap,reloadTime,recoilScale} from '../public/loadout.mjs'
import {line,paper,rack,hotkeys,installDeck,createRange} from '../public/range.mjs'
import {buildRange} from '../public/range-scene.mjs'
import {fullDraw} from '../public/archery.mjs'
import {switchTicks} from '../public/arsenal.mjs'
import {advance,predicted} from '../public/deploy.mjs'
import {defaults,stance} from '../public/controls.mjs'
import {lobbyHome} from '../public/operations.mjs'

assert.deepEqual([...rack].sort((a,b)=>a-b),guns.map((_,i)=>i))
assert.equal(new Set(hotkeys).size,guns.length)
const lobby=lobbyHome(a=>a,false,false,()=>'')
for(const id of ['create','join','enterRange'])assert(lobby.includes('id="'+id+'"'))
const before=blocks.length,events=[]
let stage
const range=createRange(e=>{events.push(e);if(e.event==='shot'||e.event==='arrowImpact')stage.shot(e)},()=>0)
assert.equal(blocks.length,before)
const p=range.player
// Only record the numeric 2D drawing calls used to label meshes, no rendering.
const drawing=new Proxy({},{get:()=> (...args)=>assert(args.every(n=>typeof n==='string'||Number.isFinite(n)))})
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return {getContext:()=>drawing}}}
const scene=new T.Scene()
stage=buildRange(scene,range)
delete globalThis.document
const dots=scene.getObjectByName('Paper impacts')
assert.equal(blocks.length,before+installDeck().length)
assert.equal(floor(p.x,p.z,p.y),line.y)
assert.equal(trace(p.x,p.y+1,p.z,0,0,-1,100).toFixed(1),'47.6')
const cmd={x:0,z:0,yaw:0,pitch:0,fire:false,ads:false}
let seq=0
function ticks(n,u={}){
 for(let i=0;i<n;i++){
  range.step({...cmd,...u,seq:++seq})
  stage.update()
 }
}
const last=type=>events.findLast(e=>e.event===type)
const aim=(x,z,h)=>({yaw:Math.atan2(x-p.x,p.z-z),pitch:Math.atan2(line.y+h-p.y-1.57,Math.hypot(x-p.x,z-p.z))})
const shotAt=(q,h=1.17)=>{
 const target={...aim(q.x,q.z,h),ads:true}
 if(p.weapon===12)ticks(fullDraw,{...target,fire:true})
 ticks(1,{...target,fire:p.weapon!==12,loose:p.weapon===12})
}
const centre=range.targets.find(q=>q.distance===10)
range.setOption('moving')
for(const q of range.targets){
 range.reset();ticks(9)
 shotAt(q)
 assert.equal(last('shot').victim,q.id,q.name)
 assert.equal(last('hit').head,false)
 assert.equal(last('hit').amount,q.distance===40?24:25)
}
range.setOption('moving')
const runner=range.targets.find(q=>q.span),x=runner.x
ticks(18)
assert(Math.abs(x-runner.x)>1)
range.setOption('moving')
const stopped=runner.x
ticks(120)
assert.equal(runner.x,stopped)
range.reset();ticks(8)
range.setOption('armored')
shotAt(centre,1.61)
assert(last('hit').head&&centre.armor<armorCap&&centre.hp>80)
for(let n=0;n<4;n++){ticks(10);shotAt(centre,1.61)}
assert(last('hit').kill)
assert.equal(centre.hp,0)
assert.equal(range.scores[4].damage,100+armorCap)
assert.equal(range.scores[4].heads,5)
ticks(34)
assert.equal(centre.hp,100);assert.equal(centre.armor,armorCap)
range.setOption('armored')
console.log('PASS practice lobby, isolated roof, all five target lanes, armor, motion, damage and respawn')

for(const i of rack){
 range.select(i);range.reset();ticks(12,{ads:true})
 if(i===3)p.z=centre.z+1.65
 events.length=0;shotAt(centre)
 assert.equal(last('shot').i,i)
 if(i===12){assert.equal(range.scores[i].hits,0);ticks(5)}
 const contact=last(i===12?'arrowImpact':'shot')
 assert.equal(contact.victim,centre.id)
 assert.equal(contact.count,guns[i].pellets||1)
 assert.equal(range.scores[i].hits,1)
 assert.equal(range.scores[i].shots,1)
 assert.equal(p.mags[i],capacity(p)-Number(i!==3))
 if(i===3)continue
 if(i===12){range.reload();assert.equal(p.load,0);assert.equal(p.mags[i],39);continue}
 range.reload()
 assert.equal(last('reload').duration,reloadTime(i,0))
 ticks(2,{fire:true})
 assert.equal(range.scores[i].shots,1)
 ticks(Math.ceil(guns[i].load*30))
 assert.equal(p.mags[i],capacity(p))
 for(const a of attachments){
  assert.equal(range.mount(a.id),a.allow.includes(i))
  if(!a.allow.includes(i))continue
  assert.equal(p.bits,a.bit)
  assert.equal(capacity(p),p.mags[i])
  range.mount(a.id);assert.equal(p.bits,0)
 }
}
range.select(4)
for(const [part,bits,v,h] of [[12,16,88,100],[10,20,74,84],[22,132,84,69],[10,128,100,82],[22,0,100,100]]){
 assert(range.mount(part))
 assert.equal(p.bits,bits);assert.equal(range.mods[4],bits)
 const {vertical,horizontal}=recoilScale(p.bits)
 assert.equal(Math.round(vertical*100),v);assert.equal(Math.round(horizontal*100),h)
}
range.mount(9);range.mount(8)
assert.equal(p.bits,1)
range.mount(10);range.mount(11);assert.equal(p.bits,13)
ticks(p.swapTicks+1);shotAt(centre);range.reload()
assert(p.load>0)
range.select(5);assert(!p.load&&!p.bits)
range.select(4);assert.equal(p.bits,13)
assert.equal(range.scores[4].shots,2);range.reset()
assert.equal(range.scores[4].shots,0);assert.equal(range.scores[5].shots,1)
assert(!range.select(-1)&&!range.select(77)&&!range.mount(-1))
console.log('PASS all firearms and blade, per-gun scores, attachment slots, reload and switch during reload')

const target={x:line.x+paper.x,z:line.z-paper.distance}
range.select(10);range.reset();ticks(10)
shotAt(target,paper.y)
assert.equal(last('shot').tag,'paper')
assert.equal(dots.count,10)
assert.equal(range.scores[10].paper,1)
assert.equal(range.scores[10].hits,1)
ticks(8);shotAt(target,paper.y)
assert.equal(p.mags[10],0)
ticks(9)
assert(p.load>0)
ticks(65);assert.equal(p.mags[10],2)
range.setOption('endless')
ticks(780,{fire:true,...aim(target.x,target.z,paper.y)})
assert.equal(p.mags[10],2)
assert.equal(dots.count,160)
assert(dots.instanceMatrix.array.every(Number.isFinite))
stage.clear();assert.equal(dots.count,0)
range.reset();ticks(30,{x:1,run:true})
assert(p.x>line.x+5.9&&p.x<line.x+6.1&&Math.abs(p.speed-6.71/7.6)<.001&&p.moveCone>0)
ticks(100,{x:1,run:true})
assert(p.x<line.x+14.6&&p.x>line.x+14&&p.vx===0)
range.reset();ticks(2,{jump:true})
assert(p.vy>0&&p.y>line.y)
ticks(40,{crouch:true,peek:1})
assert.equal(p.y,line.y);assert.equal(p.crouch,1);assert.equal(p.peek,1)
console.log('PASS individual pellet marks, bounded paper impacts, automatic reload, endless magazine, stance and collision')

for(const i of rack){
 if(p.weapon===i)range.select(i===4?2:4)
 range.reset()
 range.select(i)
 const shots=p.shot
 assert.equal(p.swapTicks,switchTicks[i])
 ticks(p.swapTicks,{fire:true,ads:true})
 assert.equal(p.shot,shots,'fired while equipping '+i)
 assert.equal(p.swapTicks,0)
 assert.equal(p.drawTicks,0)
 assert.equal(p.ads,false)
}
const sprint={z:-1,run:true}
for(const key of ['ShiftLeft','ShiftRight'])for(const delay of [0,1,4,15]){
 range.reset()
 ticks(delay,{z:-1})
 const initial=-p.vz
 const u={z:-1,...stance({KeyW:true,[key]:true},defaults,false,false)}
 ticks(1,u)
 assert(-p.vz>initial+.77&&-p.vz<initial+1.05,'immediate, progressive sprint response')
 ticks(delay===15?3:7,u)
 assert.equal(p.vz,-6.71)
}
for(const mode of ['stand','coast','reverse','sprint']){
 range.reset()
 if(mode!=='stand')ticks(14,sprint)
 const z=p.z,energy=p.stamina
 ticks(1,mode==='stand'?{jump:true}:{...sprint,jump:true})
 let ticksUp=1,peak=0
 while(p.vy&&ticksUp<35){
  peak=Math.max(peak,p.y-line.y)
  ticks(1,mode==='reverse'?{z:1}:mode==='sprint'?sprint:{})
  ticksUp++
 }
 assert(ticksUp>=21&&ticksUp<=22&&peak>.88&&peak<1)
 assert.equal(p.stamina,energy-12)
 if(mode==='stand')assert.equal(p.z,z)
 else assert(z-p.z>4.4&&p.vz< -4.7&&p.vz> -6.1,'air control or landing erased momentum')
 assert(p.lift>.8)
 ticks(6)
 assert(p.lift<1e-6)
}
range.reset()
let previous=predicted(p)
// 9 points/s; turn inside the practice lane before the end wall.
for(let i=0;i<334;i++){
 const u={...cmd,...sprint,z:i<180?-1:1}
 ticks(1,u);advance(previous,u,1/30)
 assert.equal(previous.stamina,p.stamina)
 assert.equal(previous.winded,p.winded)
 assert.equal(previous.vz,p.vz)
 if(i===332)assert(p.stamina>0&&!p.winded)
}
assert.equal(p.stamina,0);assert(p.winded)
ticks(45,sprint)
assert(p.winded&&p.stamina>10&&p.stamina<15)
assert.equal(p.vz,-3.52)
ticks(1,{...sprint,jump:true});assert.equal(p.vy,0)
ticks(35,{z:1});assert(!p.winded&&p.stamina>=30)
ticks(168);assert.equal(p.stamina,100)
ticks(2,{jump:true});assert.equal(p.stamina,88)
range.reset();ticks(180,{x:1,run:true})
assert.equal(p.stamina,100,'blocked movement must recover energy')
ticks(30,{z:1,run:true});assert(p.stamina<100)
range.reset();assert.equal(p.stamina,100);assert(!p.winded)
console.log('PASS 13 switch locks; sprint depletion, held-key recovery, jump, prediction, collision and reset')

// Mix changes, bursts and reversals for long enough to catch leaked state.
const random=rng(2607)
range.reset();range.setOption('moving')
for(let n=0;n<7200;n++){
 if(n%47===0)range.select(rack[(n/47)%rack.length])
 if(n%119===0)range.mount(attachments[Math.floor(random()*attachments.length)].id)
 if(n%631===0)range.reset()
 ticks(1,{x:Math.sin(n/19),z:Math.cos(n/36),yaw:random()-.5,pitch:random()*.3-.14,ads:n%4===0,fire:n%11!==1})
 if(n%25===0){
  scene.updateMatrixWorld(true)
  scene.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)))
 }
 assert(p.hp===100&&p.y>=line.y&&p.mags[p.weapon]>=0&&p.mags[p.weapon]<=capacity(p))
}
assert(range.scores.every(s=>s.hits<=s.shots&&s.heads<=s.hits))
console.log('PASS 7,200 mixed practice ticks and 154 weapon changes without room, player damage or inventory drift')
