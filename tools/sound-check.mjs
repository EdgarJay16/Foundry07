// Headless scheduling and asset checks. The silent graph below checks mixer
// timing, recycling and lifetime. It does not simulate the browser's HRTF.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {contacts,blocks,guns,halfWidth,halfDepth,industry,trace,leanLimit} from '../public/world.mjs'
import {reloadTime} from '../public/loadout.mjs'
import {school,train,capacity,arenaName,expedition} from '../public/arena.mjs'
import {tread,transmission,roomAt,stepMix} from '../public/acoustics.mjs'
import {combatKeys,combatTakes,combatPCM} from '../public/combat-sfx.mjs'
const byLength=new Map(combatKeys.map(key=>[combatPCM(key,0,48000).length,key]))
assert.equal(byLength.size,combatKeys.length)
// Check the real PCM separately from the silent graph. Never normalize
// individual takes on the fly or change tension with the device rate.
const level=(a,t0,t1)=>{
 const from=Math.round(t0*48000),to=Math.round(t1*48000)
 let sum=0
 for(let i=from;i<to;i++)sum+=a[i]*a[i]
 return 10*Math.log10(sum/(to-from))
}
for(let v=0;v<combatTakes;v++){
 const take={}
 for(const key of combatKeys){
  const pcm=take[key]=combatPCM(key,v,48000)
  assert.deepEqual(pcm,combatPCM(key,v,48000))
  assert(pcm[0]===0&&pcm.at(-1)===0)
  assert(Math.abs(pcm.reduce((a,x)=>a+x,0)/pcm.length)<.001)
  const peak=pcm.reduce((a,x)=>Math.max(a,Math.abs(x)),0)
  assert(peak>.68&&peak<.85,key+' headroom')
 }
 assert(level(take.fxStamp,.12,.23)>level(take.fxWetStrike,.12,.23)+5,'steel ring')
 assert(level(take.fxCord,.48,.7)>level(take.fxCord,0,.075)+3,'rising tension')
 assert(level(take.fxFlex,0,.075)>level(take.fxFlex,.12,.23)+12,'elastic snap')
}

const scheduled=new Set()
class Parameter {
 value=0
 setTargetAtTime(value){this.value=value}
}
class AudioNode {
 constructor(){
  this.outputs=[]
  for(const key of 'gain positionX positionY positionZ forwardX forwardY forwardZ upX upY upZ Q frequency delayTime pan threshold ratio knee attack release playbackRate'.split(' '))this[key]=new Parameter()
 }
 connect(target){assert(target instanceof AudioNode);this.outputs.push(target);return target}
 disconnect(){this.outputs.length=0}
 start(t=0){
  assert(this.buffer?.duration>0)
  scheduled.add(this)
  this.begins=t
  this.ends=this.loop?Infinity:t+this.buffer.duration/this.playbackRate.value
 }
 stop(t){this.ends=t}
}
class Context {
 currentTime=0
 state='running'
 sampleRate=Number(process.env.F07_TEST_OUTPUT_HZ)||48000
 destination=new AudioNode()
 listener=new AudioNode()
 async resume(){this.state='running';this.onstatechange?.()}
 createBuffer(n,samples,hz=this.sampleRate){
  const data=Array.from({length:n},()=>new Float32Array(samples))
  return {duration:samples/hz,sampleRate:hz,key:byLength.get(samples)||'generated',getChannelData:i=>data[i]}
 }
 decodeAudioData({bytes,key}){
  assert.equal(bytes.toString('ascii',0,4),'RIFF')
  assert.equal(bytes.readUInt32LE(24),48000)
  return {key,duration:(bytes.length-44)/bytes.readUInt32LE(28)}
 }
 advance(dt){
  this.currentTime+=dt
  for(const src of scheduled)if(src.ends<this.currentTime){
   scheduled.delete(src);src.onended?.()
  }
 }
}
for(const type of ['BufferSource','Gain','Panner','StereoPanner','BiquadFilter','Delay','DynamicsCompressor','Convolver']){
 Context.prototype['create'+type]=()=>new AudioNode()
}
globalThis.AudioContext=Context
globalThis.window=new EventTarget()
globalThis.document=new EventTarget()
globalThis.localStorage={getItem:()=>null}
globalThis.fetch=async url=>({
 ok:true,
 arrayBuffer:async()=>({bytes:await readFile('public/'+url),key:url.split('/').pop().slice(0,-4)})
})
const {unlock,listen,play,step,diagnostics,monitor,audioCount,confirmedHit,receivedHit,postureSound,musicStatus,musicVolume}=await import('../public/sound.mjs')
await unlock();await unlock()
const ctx=monitor().context
assert.deepEqual(diagnostics().failed,[])
assert.equal(diagnostics().loads,audioCount)
const loops=()=>[...scheduled].filter(s=>s.loop)
const effects=()=>[...scheduled].filter(s=>!s.loop)
postureSound(.9,0)
postureSound(.87,0)
postureSound(.09,0)
assert.equal(diagnostics().postureCues,1)
ctx.advance(.52)
postureSound(0,1)
assert.equal(diagnostics().postureCues,2)
ctx.advance(.52)
postureSound(0,0,true)
assert.equal(diagnostics().postureCues,2)
const beds=loops()
assert.equal(beds.length,6)
const bedKey={foundry:'surf',school:'atrium',train:'rolling',tide:'rolling',relay:'atrium'}
assert.deepEqual(beds.map(s=>s.buffer.key).filter(k=>['atrium','surf','rolling'].includes(k)),[bedKey[arenaName]])
for(const key of combatKeys){
 const clips=[]
 for(let i=0;i<combatTakes*3;i++){
  play(key,.5)
  const clip=effects()[0].buffer
  assert.equal(clip.sampleRate,48000)
  assert.equal(clip.key,key)
  assert.notEqual(clips.at(-1),clip,key+' adjacent repeat')
  clips.push(clip);ctx.advance(1)
  if(clips.length%combatTakes===0)assert.equal(new Set(clips.slice(-combatTakes)).size,combatTakes)
 }
}
for(const kill of [false,true])for(const head of [false,true])for(const shield of [false,true]){
 const stop=confirmedHit({kill,head,shield,amount:38})
 const layers=effects().map(s=>s.buffer.key)
 assert(stop)
 assert.equal(layers.filter(k=>k===(kill?'fxStamp':'hit')).length,1)
 assert(!layers.some(k=>k.startsWith('kill')||kill&&k==='hit'))
 assert.equal(layers.includes('fxWetStrike'),!shield)
 assert.equal(layers.some(k=>k.startsWith('headshot')),head)
 assert.equal(layers.some(k=>k.startsWith('crack')),shield)
 assert(layers.some(k=>k.startsWith('thud')))
 ctx.advance(2)
}
confirmedHit({kill:true,replay:true})
receivedHit({flesh:true,replay:true})
assert.equal(effects().length,0)
confirmedHit({armored:true,shield:false})
assert(!effects().some(e=>e.buffer.key==='fxWetStrike'))
ctx.advance(1)
for(const [armor,flesh] of [[false,true],[true,false],[true,true]]){
 receivedHit({armor,flesh});receivedHit({armor,flesh})
 assert.equal(effects().filter(e=>e.buffer.key==='fxWound').length,+flesh)
 assert.equal(effects().filter(e=>e.buffer.key.startsWith('shield')).length,+armor)
 ctx.advance(.88)
}
const stopCord=play('bowDraw',.34)
assert.equal(effects().filter(e=>e.buffer.key==='fxCord').length,1)
stopCord();ctx.advance(.05);assert.equal(effects().length,0)
play('bow',.81,null,false,0,1,12)
assert.equal(effects().filter(e=>e.buffer.key==='fxFlex').length,1)
ctx.advance(4)
for(const local of [true,false]){
 const gain=(speed,crouch=0)=>stepMix('stone',{speed:speed/7.6,crouch},local,1).level
 assert(gain(3.2)<gain(6.1)*.55)
 assert(gain(2.1,1)<gain(3.2)*.48)
}
if(train){
 const style=y=>roomAt({x:0,y,z:0},false,[],trace,true)
 const base=style(0),roof=style(3.2)
 assert(base.late>roof.late&&base.levels.rolling>roof.levels.rolling)
 assert(roof.levels.draught>4*base.levels.draught)
 for(let n=0;n<=32;n++){
  const y=n*.1
  assert(style(y).inside>=style(y+.01).inside)
  listen({id:0,x:0,y,z:n*1.2},0,0)
  ctx.advance(.24)
 }
 assert.deepEqual(loops(),beds)
}
ctx.advance(8)
for(const [i,gun] of guns.entries()){
 if(i===3)continue
 for(const bits of i===12?[]:[0,256]){
  const seconds=reloadTime(i,bits)
  const cancel=play('load',.57,null,false,0,seconds,i)
  const take=effects()
  assert.equal(take.length,i===7||i===10?13:i===11?11:i===2?8:9)
  const seat=take.find(s=>s.buffer.key.startsWith('seat'))
  assert(Math.abs(seat.begins-ctx.currentTime-(i===10?.51:i===11?.657:.583)*seconds)<1e-5)
  if(i===10){
   const time=key=>take.filter(s=>s.buffer.key.startsWith(key)).map(s=>+((s.begins-ctx.currentTime)/seconds).toFixed(3))
   assert.deepEqual(time('seat'),[.51,.619])
   assert.deepEqual(time('husk'),[.399,.424])
   assert.deepEqual(time('bolt'),[.816])
   assert.deepEqual(time('cycle'),[])
  }
  assert(take.every(s=>s.begins>=ctx.currentTime&&s.begins<ctx.currentTime+seconds))
  cancel()
  ctx.advance(.04)
  assert.equal(effects().length,0)
 }
 for(const key of i===12?[gun.id]:[gun.id,'quiet']){
  play(key,.8,null,false,0,1,i)
  const report=effects()[0]
  assert(report.buffer.key.startsWith(key==='bolt'?'single':key))
  assert.equal(effects().some(s=>s.buffer.key.startsWith('cycleManual')),i===6)
  assert.equal(effects().some(s=>s.buffer.key.startsWith('cyclePump')),key==='scatter')
  if((i===10&&key==='twin')||(i===11&&key==='revolver'))assert(!effects().some(s=>/^(case|husk)/.test(s.buffer.key)))
  ctx.advance(3)
 }
}
for(const key of ['metal','grate','roof','stone','splash','tile']){
 const variants=[]
 for(let i=0;i<24;i++){
  play(key,.25,null,false,0,i%2?.97:1.046)
  const take=effects()[0].buffer.key
  assert.notEqual(take,variants.at(-1))
  variants.push(take)
  if(i%6===5)assert.equal(new Set(variants.slice(-6)).size,6)
  ctx.advance(1)
 }
}
const contact=p=>tread(p,contacts,train,school,false,null,arenaName)
const atop=b=>contact({...b,y:b.hi})
if(train){
 assert.equal(contact({x:0,y:0,z:41}),'metal')
 assert.equal(contact({x:0,y:3.2,z:41}),'roof')
 assert.equal(atop(blocks.find(b=>b.tag==='step')),'grate')
}else if(school){
 for(let y=0;y<=12;y+=4)assert.equal(contact({x:0,y,z:0}),'tile')
}else if(expedition){
 assert.equal(contact({x:0,y:0,z:0}),'tile')
 if(arenaName==='tide')assert.equal(contact({x:-46,y:0,z:28}),'stone')
 else assert.equal(contact({x:36,y:0,z:0}),'metal')
}else{
 assert.equal(atop(blocks.find(b=>b.tag==='bridge')),'grate')
 assert.equal(atop(blocks.find(b=>b.tag==='cargo')),'roof')
 assert.equal(atop(blocks.find(b=>b.tag==='step')),'grate')
 assert.equal(contact({x:38,y:-4,z:0}),'stone')
}
const listener={id:0,x:0,y:0,z:0,peek:.72}
listen(listener,Math.PI/3,1.17)
ctx.advance(8)
// Score and effects use independent faders. Never restart a victory cue.
musicVolume(0);play('win',.67)
assert(!musicStatus().victory)
assert(effects().some(s=>s.buffer.key==='win'))
ctx.advance(3)
musicVolume(.4);play('win',.67)
assert(musicStatus().victory)
assert.equal(diagnostics().victories,1)
assert.equal(effects().filter(s=>s.buffer.key==='victory').length,1)
play('roundReset');ctx.advance(3)
assert(!musicStatus().victory)
for(const [use,useDuration,n] of [['heal',4,5],['wrap',2,4],['plate',2,4],['heavyPlate',6,5]]){
 const player={id:0,x:1,y:0,z:0,hp:100,use,useDuration,heal:useDuration}
 const before=diagnostics().useCues
 for(let j=0;j<100;j++){
  player.useProgress=j/100;player.heal=useDuration*(1-j/100)
  listen(listener,0,0,[player]);listen(listener,0,0,[player])
  ctx.advance(useDuration/100)
 }
 assert.equal(diagnostics().useCues-before,n,use)
 player.useProgress=.143;player.heal=useDuration*(1-player.useProgress)
 listen(listener,0,0,[player])
 const held=effects().filter(s=>/^(vest|wrap)/.test(s.buffer.key))
 assert.equal(held.length,1)
 player.heal=0;listen(listener,0,0,[player])
 ctx.advance(.04);assert(!scheduled.has(held[0]))
}
// A nearby player is spatial. Entering earshot late must never replay the
// already missed sleeve sound, and a cancellation must release the HRTF path.
const distant={x:36,y:0,z:0,hp:100,id:3,use:'plate',useDuration:2,heal:1.7,useProgress:.15}
const priorUse=diagnostics().useCues
listen(listener,0,0,[distant])
distant.x=2;distant.useProgress=.16
listen(listener,0,0,[distant])
assert.equal(diagnostics().useCues,priorUse)
distant.useProgress=.37
listen(listener,0,0,[distant])
const sleeve=effects().find(s=>s.buffer.key.startsWith('plate'))
assert(sleeve)
assert.equal(sleeve.outputs[0].outputs[0].outputs[0].panningModel,'HRTF')
distant.hp=0;listen(listener,0,0,[distant])
ctx.advance(.05);assert(!scheduled.has(sleeve))
listen(listener,Math.PI/3,1.17)
ctx.advance(6) // let any ambient one-shot finish before inspecting the next heel strike
const l=ctx.listener
const dot=['X','Y','Z'].reduce((sum,axis)=>sum+l['forward'+axis].value*l['up'+axis].value,0)
assert(Math.abs(dot)<1e-5)
assert(Math.abs(l.positionX.value-.72*.398*.5)<1e-5)
for(const surface of ['stone','tile','metal','splash','grate','roof']){
 for(let phase=0;phase<2;phase++){
  step(surface,{speed:1},true,phase)
  const source=effects()[0]
  assert(source.buffer.key.startsWith(surface))
  assert(source.outputs[0].pan.value*(phase?-1:1)>0)
  ctx.advance(1)
 }
 step(surface,{x:3,y:4,z:0,id:2,speed:1},false,0,true)
 const land=effects()
 assert(land[0].begins>ctx.currentTime)
 assert(land.some(s=>s.buffer.key.startsWith('landing')))
 assert.equal(land[0].outputs[0].outputs[0].outputs[0].panningModel,'HRTF')
 ctx.advance(1)
}
ctx.state='suspended';ctx.onstatechange()
window.dispatchEvent(new Event('focus'))
await new Promise(resolve=>setTimeout(resolve,0))
assert.equal(ctx.state,'running')
assert.equal(diagnostics().resumes,1)
assert.deepEqual(loops(),beds)
// Compare real geometry across the four floors. A direct line in the open
// atrium must remain audible even when the source has a different level ID.
const across=(x,z,y)=>transmission({x,y:1.57,z},{x,y:y+.086,z},'step',school,trace)
if(school){
 for(let level of [4,8,12]){
  const open=across(0,-5,level),blocked=across(0,6,level)
  assert.equal(open.walls,0)
  assert(blocked.walls>1&&blocked.gain<.35&&blocked.filter<1200)
  const here={x:-5,y:level-4+1.57,z:-8}
  const bars=transmission(here,{x:-3,y:level+1.45,z:-1},'shot',school,trace)
  assert(bars.walls>0&&bars.walls<.5&&bars.filter>6500)
  if(level<12){
   const behind=transmission(here,{x:-4,y:level+5.45,z:3.2},'shot',school,trace)
   assert(behind.walls>1&&behind.filter<1200)
  }
 }
 for(const y of [0,4,8,12]){
  // Shooter stands just left of the door. Their right lean clears the
  // frame while their pelvis remains hidden from the listener.
  const shooter={id:1,x:3.23,y,z:1.77,yaw:0}
  assert.equal(leanLimit(shooter,0,1),1)
  listen({id:0,x:3.16,y,z:-.5},0,0)
  ctx.advance(3)
  const sample=peek=>{
   play('smg',.7,{...shooter,peek})
   return effects().at(-1).outputs[0].outputs[0]
  }
  const blocked=sample(0),open=sample(1)
  assert(blocked.frequency.value<2200&&open.frequency.value>12000)
  assert(Math.abs(open.outputs[0].positionX.value-shooter.x-.398)<.001)
  ctx.advance(1)
 }
}else if(expedition){
 const at=(x,z)=>roomAt({x,y:0,z},false,[],trace,false,arenaName)
 if(arenaName==='tide')assert(at(46,28).late>at(0,0).late)
 else assert(at(36,0).late<at(0,0).late)
}else if(!train){
 const at=(x,y,z)=>roomAt({x,y,z},false,industry.shops,trace)
 assert(at(0,0,0).inside>.9)
 assert(at(0,19,0).inside<.1)
 assert(at(38,-4,25).late>at(-110,0,80).late)
 for(const {x,z} of industry.shops)assert(at(x,0,z).inside>.9)
}
// Repeated snapshots, the local listener and a cancelled reload may never
// create a second set of mechanical cues. The far player stays out of range.
const players=Array.from({length:capacity},(_,id)=>({x:id===1?3:id?21:0,y:0,z:0,id,hp:100,load:0,bits:0,weapon:10}))
const snapshot=()=>listen(players[0],0,0,players,0)
for(let j=0;j<99;j++){
 for(const q of players)q.load=reloadTime(10,0)*(1-j/100)
 snapshot();snapshot()
 if(j===11||j===64){
  players[1].load+=.085
  snapshot()
 }
 ctx.advance(.0204)
}
assert.equal(diagnostics().remoteCues,13)
players[1].load=0;snapshot();ctx.advance(2)
players[1].load=reloadTime(10,0)*.96;snapshot()
players[1].load=0;snapshot();ctx.advance(2)
assert.equal(diagnostics().remoteCues,14)
assert(!effects().some(s=>s.buffer.key.startsWith('seat')))
// Move past fixtures while every other slot reports from fixed
// positions. No scheduled ambient source should be restarted by this.
for(let k=0;k<320;k++){
 ctx.advance(.094)
 listen({x:(halfWidth-.71)*(2*k/320-1),y:school?4*Math.floor(k/80):0,z:halfDepth*.52},0,0)
 for(let i=0;i<capacity-1;i++)play('belt',.72,{id:i+1,x:i*10-12,y:0,z:halfDepth*.3})
}
ctx.advance(12)
assert.deepEqual(loops(),beds)
const report=diagnostics()
assert.equal(report.starts,6)
assert.equal(report.active,0)
assert.equal(report.paths,0)
assert(report.sharedPaths>(capacity-1)*300)
assert(report.peakVoices<=76)
assert(report.tests>0)
// An unusually dense packet arriving in a single frame still has room for
// local high-priority audio, regardless of distant effects occupying paths.
for(let i=0;i<120;i++)play('pdw',.67,{id:i%6,x:i%6*5,y:0,z:3})
play('heavy',.81,null,false,0,1,9)
assert(effects().some(s=>s.buffer.key.startsWith('heavy')))
assert(diagnostics().culled>0)
assert(diagnostics().active<=76)
ctx.advance(3)
assert.equal(diagnostics().active,0)
assert.equal(diagnostics().paths,0)
assert.deepEqual(loops(),beds)

// Start almost one entire frame late, repeat every packet and land
// between the final latch and the first idle snapshot. No missed cues
// at low FPS, no double onsets for a packet containing several cues.
let reloadTrials=0
const observing=[players[0],players[1]],operator=observing[1]
const observe=()=>listen(observing[0],0,0,observing,0)
for(const fps of [60,10,7,6,4])for(let i=0;i<guns.length;i++){
 if(i===3||i===12)continue
 for(const bits of [0,256]){
  const dt=1/fps,length=reloadTime(i,bits)
  listen(players[0],0,0)
  Object.assign(operator,{load:0,weapon:i,bits})
  observe()
  const before=diagnostics().remoteCues
  for(let t=dt-.001;t<=length+dt;t+=dt){
   ctx.advance(dt)
   operator.load=Math.max(0,length-t)
   const previous=diagnostics().remoteCues
   observe();observe()
   const made=diagnostics().remoteCues-previous
   if(made>1){
    const starts=effects().filter(s=>/^(?:seat|feed|gear|husk|cycle|strip|release|rustle|bolt|case)/.test(s.buffer.key)).slice(-made).map(s=>s.begins)
    assert.equal(new Set(starts).size,made)
    assert(Math.max(...starts)-Math.min(...starts)<.074)
   }
  }
  assert.equal(diagnostics().remoteCues-before,i===7||i===10?13:i===11?11:i===2?8:9,'weapon '+i+' at '+fps+' FPS')
  ctx.advance(2)
  reloadTrials++
 }
}
// Six close footsteps plus bunched packets already fill the remote
// budget. The local reload, hit confirm and next shot still get slots.
ctx.advance(4)
for(let i=0;i<80;i++)play('pdw',.67,{id:i%6+1,x:i%6+3,y:0,z:0})
for(let i=0;i<6;i++)step(school?'tile':'metal',{id:i+1,x:i+3,y:0,z:0},false,1)
step('stone',{speed:1},true,1)
const voices=diagnostics().active
const stop=play('load',.57,null,false,0,reloadTime(10,0),10)
assert.equal(diagnostics().active-voices,13)
stop()
assert(play('hit',.38))
assert(play('heavy',.81,null,false,0,1,9))
assert(diagnostics().active<=76)
ctx.advance(4)
assert.equal(diagnostics().active,0)
assert.equal(diagnostics().paths,0)
assert.deepEqual(loops(),beds)
// A strafing group keeps creating distinct positions. The first 16
// close rays get HRTF, then cheaper panners must retire normally too.
listen({x:0,y:0,z:-1,id:0},0,0)
ctx.advance(4)
const cheap=diagnostics().lightPans
for(let i=0;i<9;i++){
 for(let id=1;id<(train?4:capacity);id++){
  const moving={id,x:i*.65-3,y:0,z:-2+id,speed:1}
  play('belt',.72,moving,false,0,1,7)
  if(i%3===0)step(school?'tile':'stone',moving,false,i/3)
 }
 ctx.advance(.094)
}
assert(diagnostics().lightPans>cheap)
ctx.advance(4)
assert.equal(diagnostics().active,0)
assert.equal(diagnostics().paths,0)
assert.deepEqual(loops(),beds)
const after=diagnostics()
// Simulate a missing primary variant with all alternative takes intact.
// The graph still plays each trigger and reconnects the recovered take.
const healthy=globalThis.fetch
globalThis.fetch=async url=>url.endsWith('smg0.wav')?{ok:false}:healthy(url)
const damaged=await import('../public/sound.mjs?failed-take')
await damaged.unlock()
assert.deepEqual(damaged.diagnostics().failed,['smg0'])
for(let j=0;j<24;j++){
 assert(damaged.play('smg',.8,{id:1,x:3,y:0,z:0}))
 damaged.monitor().context.advance(1)
}
globalThis.fetch=healthy
window.dispatchEvent(new Event('online'))
for(let j=0;j<100&&damaged.diagnostics().failed.length;j++)await new Promise(resolve=>setTimeout(resolve,10))
assert.deepEqual(damaged.diagnostics().failed,[])
assert.equal(damaged.diagnostics().loads,audioCount)
console.log(JSON.stringify({map:arenaName==='foundry'?'factory':arenaName,capacity,reloadTrials,failedTakeTriggers:24,...after}))
