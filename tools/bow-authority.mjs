// Deterministic CB-40 regression against the room simulation, the frame
// codec and the prediction queue. Never connects to a live game.
import assert from 'node:assert/strict'
import {lobby,start,tick,snapshot,damage,fire} from './authority.mjs'
import {launchArrow,advanceArrow} from '../public/arrow-flight.mjs'
import {installDeck,line} from '../public/range.mjs'
import {guns,rng} from '../public/world.mjs'
import {arrowTrace,Trigger} from '../public/arsenal.mjs'
import {inputPacket} from '../public/network.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {bowId,fullDraw,minimumDraw,drawLimit,arrowProfile} from '../public/archery.mjs'
import {bowSamples} from '../public/bow-sfx.mjs'

Math.random=rng(1726)
const read=decoder(),reports=[],frames=[],pending=[],trigger=new Trigger()
let seq=0,frame
const ws={readyState:1,bufferedAmount:0,deltas:1,compact:true,send(raw){
 const m=read(JSON.parse(raw))
 if(m.event==='shot')reports.push(m)
 if(m.event==='state'){frame=m;frames.push(Buffer.byteLength(raw))}
}}
const room={players:[{id:0,ws}]}
lobby(room);start(room);room.time=2
for(const p of room.players){
 p.bot=false
 p.ws??={readyState:0}
 p.drop=null
 p.owned[bowId]=true;p.weapon=bowId;p.mags[bowId]=40
}
const archer=room.players[0]
function sync(){
 snapshot(room)
 assert.equal(frame.players[0].drawTicks||0,archer.drawTicks)
 while(pending[0]?.seq<=frame.seq)pending.shift()
 trigger.sync(frame,frame.players[0],pending)
 assert.equal(trigger.drawTicks,archer.drawTicks)
 assert.equal(trigger.remaining,archer.mags[bowId])
}
function input(fire=false,loose=false,ads=true){
 const command={seq:++seq,x:0,z:0,fire,loose,yaw:0,pitch:.29,ads,round:room.round,draw:999,drawTicks:999}
 const packet=inputPacket(command)
 assert.equal('draw' in packet||'drawTicks' in packet,false)
 assert.equal(!!packet.loose,loose)
 archer.last=Date.now();archer.receivedSeq=seq
 archer.queue.push({x:0,z:0,...packet})
 pending.push(command)
 const predicted=trigger.step(command)
 const before=reports.length
 tick(room)
 assert.equal(reports.length-before,+predicted)
 if(predicted)assert.equal(trigger.accept(reports.at(-1).serial),false)
 if(seq%2===0)sync()
}
const hold=(n,ads=true)=>{for(let i=0;i<n;i++)input(true,false,ads)}
sync()
assert.equal(minimumDraw,fullDraw)
for(let i=0;i<fullDraw+3;i++)input()
assert.equal(archer.drawTicks,0)
input(false,true)
hold(minimumDraw-1);input(false,true)
assert.equal(archer.drawTicks,0)
for(let i=0;i<5;i++){hold(3,false);input(false,true,false)}
hold(fullDraw);input();input(false,true)
hold(fullDraw);input(true,true)
assert.equal(reports.length,0)
hold(fullDraw-6);hold(6,false)
assert.equal(archer.drawTicks,fullDraw)
assert.equal(reports.length,0)
input(false,true,false);input(false,true,false)
assert.equal(reports.length,1)
assert.equal(reports[0].draw,fullDraw)
assert.equal(reports[0].i,bowId)
assert.equal(archer.mags[bowId],39)
hold(4);input(false,true)
assert.equal(reports.length,1)
hold(drawLimit+30,false);sync()
assert.equal(trigger.drawTicks,drawLimit)
assert.equal(archer.mags[bowId],39)
input(false,true,false)
assert.equal(reports.length,2)
assert.equal(reports.at(-1).draw,drawLimit)
hold(44);archer.last=Date.now()-1000
tick(room);sync()
assert.equal(trigger.drawTicks,0)
input(false,true);assert.equal(reports.length,2)
hold(fullDraw);damage(room,archer,300)
assert.equal(archer.drawTicks,0)
assert.equal(archer.mags[bowId],38)
console.log('PASS wire',wireVersion,'prediction, early/duplicate release, timeout, cooldown, hold, death,',frames.length,'frames, median bytes',frames.sort((a,b)=>a-b)[frames.length>>1])

// Replay in-flight inputs after a delayed authoritative state including
// a release. The confirmation must not emit a second arrow or sound.
const state={mags:guns.map(g=>g.mag),cd:0,seq:12,time:9,report:{shots:0}}
const q={weapon:bowId,hp:100,drawTicks:12}
const waiting=Array.from({length:fullDraw-q.drawTicks},(_,i)=>({fire:true,seq:state.seq+i+1}))
trigger.reset();trigger.sync(state,q,waiting)
assert.equal(trigger.drawTicks,fullDraw)
const edge={loose:true,seq:waiting.at(-1).seq+1}
assert.equal(trigger.step(edge),true)
trigger.sync(state,q,[...waiting,edge])
assert.equal(trigger.remaining,39)
assert.equal(trigger.accept(1),false);assert.equal(trigger.accept(1),false)
console.log('PASS one confirmation after resimulation of',waiting.length+1,'unacknowledged inputs')

const samples=[]
for(const ticks of [5,15,fullDraw]){
 for(const distance of [10,40,70]){
  const g={...arrowProfile(guns[bowId],ticks),range:distance}
  const shot=arrowTrace([0,150,0],[0,0,-1],[],g)
  const drop=150-shot.to[1],flight=shot.d/g.arrowSpeed
  assert.equal(shot.d,distance)
  assert(Math.abs(drop-g.gravity*flight**2/2)<1e-6)
  samples.push({ticks,distance,speed:+g.arrowSpeed.toFixed(1),flightMs:Math.round(1000*flight),dropCm:Math.round(100*drop)})
 }
}
console.table(samples)
// A target 40 m away crosses the view at 3 m/s. A shot aimed at the
// current position misses. Leading by flight time intersects on tick 14.
function cross(lead,eligible){
 const distance=40,g=guns[bowId],speed=3
 const archer={id:0,shot:1,seq:30,yaw:0,pitch:.5*Math.asin(distance*g.gravity/g.arrowSpeed**2),
  sight:1,speed:0,heat:0,vy:0,weapon:bowId}
 const q={id:1,hp:100,x:lead?-speed*distance/g.arrowSpeed:0,y:120,z:-distance,yaw:Math.PI}
 const arrow=launchArrow(archer,[0,121.61,0],fullDraw,()=>0)
 for(let j=1;j<35;j++){
  q.previous={...q,previous:null};q.x+=speed/30
  const event=advanceArrow(arrow,1/30,[q],(target,amount)=>({amount,kill:true}),eligible)
  if(event)return {j,event}
 }
}
assert(!cross(false).event.hit)
assert(!cross(true,()=>false).event.hit)
const strike=cross(true)
assert.equal(strike.j,14)
assert.equal(strike.event.hit.victim,1)
assert.equal(strike.event.impact.i,bowId)
assert.equal(strike.event.impact.serial,1)
console.log('PASS moving target at 40 m, intercept tick 14, 1.4 m lead, spawn protection')

installDeck()
function hitAfter(change){
 const r={players:[]}
 lobby(r);start(r);r.time=3
 const [p,q]=r.players
 for(const actor of r.players)Object.assign(actor,{bot:false,ws:{readyState:0},last:Date.now(),drop:null,armor:0})
 Object.assign(p,line,{yaw:0,pitch:0,weapon:bowId,sight:1,heat:0})
 Object.assign(q,line,{z:line.z-10,yaw:Math.PI,hp:20})
 p.mags[bowId]=40;p.owned[bowId]=true
 fire(r,p,fullDraw)
 assert.equal(r.arrows.length,1)
 assert.equal(q.hp,20)
 p.weapon=2
 change(r,p)
 for(let i=0;i<6;i++)tick(r)
 return {r,p,q}
}
const delayed=hitAfter((r,p)=>damage(r,p,200))
assert.equal(delayed.r.arrows.length,0)
assert.equal(delayed.p.hp,0)
assert.equal(delayed.q.hp,0)
assert.equal(delayed.p.kills,1)
assert.equal(delayed.r.feed.at(-1).weapon,bowId)
assert.equal(delayed.r.feed.at(-1).source,delayed.p.id)
for(const stale of [hitAfter((r,p)=>{p.landed=r.time+.001}),hitAfter(r=>{r.round++})]){
 assert.equal(stale.r.arrows.length,0)
 assert.equal(stale.q.hp,20)
}
console.log('PASS posthumous arrow credited to archer after swap, no carry across respawn or next round')
for(let seed=318;seed<323;seed++){
 Math.random=rng(seed)
 const r={players:[]}
 lobby(r);start(r);r.time=4
 const [bot,target]=r.players
 for(const q of r.players)Object.assign(q,{hp:0,drop:null})
 Object.assign(bot,line,{yaw:0,pitch:0,hp:100,armor:100,weapon:bowId,react:0,underFire:3})
 Object.assign(target,line,{z:line.z-10,yaw:Math.PI,hp:100,armor:0,bot:false,ws:{readyState:0}})
 bot.mags[bowId]=40;bot.owned[bowId]=true;bot.input.yaw=0
 let max=0
 for(let n=0;n<200&&r.phase==='play';n++){
  target.last=Date.now();tick(r)
  assert(Number.isFinite(bot.yaw+bot.pitch))
  max=Math.max(max,bot.drawTicks)
 }
 assert(max>=fullDraw&&bot.hits>0)
 assert.equal(bot.mags[bowId]+bot.shot,40)
 assert.equal(target.hp,0)
}
console.log('PASS bot acquires, tracks, draws, releases and hits on five seeds')
for(const sampleRate of [44100,48000]){
 const bank=new Map()
 bowSamples({sampleRate,createBuffer:(channels,n)=>{
  const samples=new Float32Array(n)
  return {getChannelData:()=>samples}
 }},bank)
 assert.equal(bank.size,5)
 for(const clip of bank.values()){
  const samples=clip.getChannelData(0)
  assert(samples.every(n=>Number.isFinite(n)&&Math.abs(n)<.8))
  assert(samples.some(n=>Math.abs(n)>.7))
  assert(Math.abs(samples.at(-1))<.0001)
 }
}
console.log('PASS five generated bow cues at 44.1/48 kHz')
