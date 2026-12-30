import {readPref,putPref} from './player-settings.mjs'
// Field mixer. Ambient sources stay attached to the audio clock for the life of the page.
// Network events and rendering never schedule the loop boundaries.
import {coasterPoint} from './district.mjs'
import {blocks,dir,distance,lamps,machines,industry,eyePoint,trace,clamp,halfDepth,halfWidth} from './world.mjs'
import {arenaName,school,train,levelOf} from './arena.mjs'
import {reloadTime} from './loadout.mjs'
import {bowSamples} from './bow-sfx.mjs'
import {fullDraw} from './archery.mjs'
import {combatKeys,combatPCM,combatTakes} from './combat-sfx.mjs'
import {sceneCues} from './scene-cues.mjs'
import {reports,strides,velocity,suppressedPitch,reloadPitch,profile,stepMix,roomAt,transmission} from './acoustics.mjs'
let bearing=[0,0],context,master,airBus,effects,returns,reverb,limiter,head,ear,lastMix=-1,nextMetal=0,nextDrop=0,nextBird=0,readyTask,echoSend,hallReflections,fieldReflections
const setting=(v,fallback)=>Number.isFinite(+v)&&v!=null?clamp(+v,0,1):fallback
let amb=setting(readPref('amb'),.87),fxLevel=setting(readPref('fx'),.85)
let waking=false,retryWake=0,repairAt=0,repairing=false
const bank=new Map(),beds=new Map(),lastClip=new Map(),active=new Set(),bags=new Map(),emitters=new Set()
function roomBed(){return school||arenaName==='relay'?'atrium':train||arenaName==='tide'?'rolling':'surf'}
const layers=['draught',roomBed(),'roomtone','duct','vapor','buzz']
const uiEvents=['click','win','loss','ring','victory','hit']
const environment=['wren','groan','drip']
const firearms=[...reports.filter(key=>key!=='blade'),'quiet']
const library={}
for(const key of strides)library[key]=6
for(const key of [...firearms,'gear','drip','bolt','release','seat','case','feed','strip','cycle'])library[key]=4
for(const key of ['bow','crack','groan','thud','rustle','heal','kit','plate','kill','blade','katana','pan','hammer','passby','husk','wren','landing','headshot','shield','seatSide','seatShell','seatLoader','boltLid','boltHinge','cycleManual','cyclePump','vest','insert','wrap','tape'])library[key]=2
export const audioCount=layers.length+uiEvents.length+Object.values(library).reduce((sum,n)=>sum+n,0)
let fixtures,floorLights,vents,steelwork,soundStage
function positionSources(){
 soundStage=arenaName
 layers[1]=roomBed()
 if(arenaName==='tide'||arenaName==='relay'){
  const hall=arenaName==='relay'
  const sites=blocks.filter(b=>hall?['office','ticker','coach'].includes(b.tag):['pavilion','relay','cargo','lookout'].includes(b.tag))
  fixtures=sites.flatMap(({x,z,w,lo,hi})=>[-1,1].map(s=>({x:x+s*w/2,y:Math.min(hi,lo+(hall?2.47:3.3)),z})))
  vents=hall?sites.map(({x,z,hi})=>({x,y:hi+.71,z})):[{x:0,y:4.6,z:0}]
  steelwork=hall?blocks.filter(b=>b.tag==='vestibule').map(({x,y,z})=>({x,y,z})):vents
  floorLights=null
  return
 }
 fixtures=lamps.map(p=>({x:p.x,y:school?p.h:p.h-.31,z:p.z,floor:levelOf(p.y)}))
 floorLights=school?Array.from({length:4},(_,i)=>fixtures.filter(p=>p.floor===i)):null
 vents=machines.filter(m=>m.type==='pump'||m.type==='kiln').map(m=>({x:m.x,y:m.h-.56,z:m.z}))
 for(const {x,z,r,storage} of industry.columns)if(!storage)vents.push({x:x+(x<134?r:-r),y:3.34,z})
 for(const {x,z} of industry.hoppers)vents.push({x,y:3.28,z})
 steelwork=[...industry.cranes.map(({x,z})=>({x,y:10,z})),...industry.hoppers.map(({x,z})=>({x,y:7,z}))]
}
positionSources()
const status={loads:0,failed:[],resumes:0,interruptions:0,starts:0,crossfades:0,culled:0,peakVoices:0,sharedPaths:0,peakPaths:0,tests:0,occluded:0,lightPans:0,restarts:0,remoteCues:0,postureCues:0,uiClicks:0,useCues:0,victories:0}
let ambienceTrim,raised=false,braced=false,lastFabric=-1
const random=(a,b)=>a+Math.random()*(b-a)
const targets=new WeakMap()
function set(param,value,lag=.065){
 if(targets.get(param)===value)return
 targets.set(param,value)
 param.setTargetAtTime(value,context.currentTime,lag)
}
function gain(parent,vol=1){
 const node=context.createGain()
 node.gain.value=vol
 if(parent)node.connect(parent)
 return node
}
function panAt(node,p,height=1){
 for(let k of ['X','Y','Z']){
  node['position'+k].value=p[k.toLowerCase()]+(k==='Y'?height:0)
 }
}
function spatial(p,ref=5,height=1,light=false){
 const pan=context.createPanner()
 pan.panningModel=light?'equalpower':'HRTF';pan.distanceModel='inverse';pan.refDistance=ref;pan.maxDistance=176;pan.rolloffFactor=.94
 panAt(pan,p,height)
 return pan
}
// A stationary automatic weapon can have a dozen overlapping tails. A single
// HRTF convolution serves that position until all of those tails are over.
// The snapshot prevents old reports from moving along with a running shooter.
function emitter(p,dist,weapon,foot,key){
 const kind=weapon?'shot':foot?'step':environment.includes(key)?'ambient':'effect'
 // The listener and the muzzle must both follow the lean. At a doorway
 // the operator's feet may still be behind a wall while their gun is clear.
 const source=weapon?eyePoint(p):{x:p.x,y:p.y+(foot?.086:1),z:p.z}
 if(weapon)source.y-=.13
 const height=source.y-p.y
 const ref=weapon?.ref??(foot?5.25:4.7)
 const tolerance=clamp((foot?.016:.034)*dist,.045,weapon?1.32:.52)
 const update=path=>{
  const mix=transmission(ear,path.source,kind,school||train,trace)
  path.check=context.currentTime;path.ear=ear;path.transmission=mix
  status.tests++
  if(mix.walls)status.occluded++
  if(path.users)set(path.filter.frequency,mix.filter,.023)
  else path.filter.frequency.value=mix.filter
 }
 for(const path of emitters){
  if(path.kind!==kind||path.ref!==ref||path.id!==p.id||Math.abs(path.height-height)>.057)continue
  if(distance(path.source,source)>tolerance)continue
  if(weapon&&Math.abs(path.peek-(p.peek||0))>.25)continue
  if(context.currentTime-path.check>.134||distance(ear,path.ear)>(dist<15?.15:.41))update(path)
  path.users++
  status.sharedPaths++
  return path
 }
 const filter=context.createBiquadFilter()
 filter.type='lowpass'
 filter.Q.value=.6
 const light=emitters.size>=16||(emitters.size>=11&&dist>26&&!foot)
 if(light)status.lightPans++
 const pan=spatial(source,ref,0,light)
 filter.connect(pan)
 const wet=gain(reverb,weapon?weapon.room*(.82+.36*clamp(dist/63,0,1)):foot?.38:key==='passby'?.15:.52)
 if(kind==='ambient')pan.connect(airBus)
 else{pan.connect(effects);pan.connect(wet)}
 const echo=weapon?gain(echoSend,weapon.room):null
 if(echo)pan.connect(echo)
 const path={source,id:p.id,peek:p.peek||0,
  height,kind,ref,filter,users:0,release(){
  if(--path.users)return
  pan.disconnect();filter.disconnect();wet.disconnect();echo?.disconnect();emitters.delete(path)
 }}
 update(path);path.users=1
 emitters.add(path)
 status.peakPaths=Math.max(status.peakPaths,emitters.size)
 return path
}
// Both spatial paths read the same constantly running source. Never move an
// audible panner across the listener when the nearest lamp or pump changes.
function spatialBed(src,g,ref){
 const paths=Array.from({length:2},()=>{
  const pan=spatial(head,ref,0,true),level=gain(g,0)
  src.connect(pan).connect(level)
  return {pan,level}
 })
 let location,active=0,changed=-1
 return (target,listener,t)=>{
  if(!target)return
  if(location){
   if(distance(target,location)<.05||t-changed<.32)return
   if((!school||location.floor===target.floor)&&distance(target,listener)>.937*distance(location,listener)&&distance(location,listener)<15)return
   set(paths[active].level.gain,0,.047)
   active=1-active
   status.crossfades++
  }
  panAt(paths[active].pan,target,0)
  set(paths[active].level.gain,1,.047)
  changed=t;location=target
 }
}
function nearest(list,p){
 let best=list[0],d=Infinity
 for(let item of list){let a=distance(item,p);if(a<d){best=item;d=a}}
 return best
}
function response(){
 // One shared stereo response. The hard, low school ceiling returns sooner
 // than the distant steel roof. Short direct paths remain outside the tail.
 const station=arenaName==='relay',openAir=arenaName==='tide'
 const n=Math.round(context.sampleRate*(station?1.72:openAir?.7:train?.51:school?.87:1.35)),buf=context.createBuffer(2,n,context.sampleRate)
 const taps=station?[.018,.033,.055,.071,.086,.109,.138,.19]:openAir?[.017,.045,.084,.164]:train?[.005,.009,.014,.021,.044,.059]:school?[.009,.016,.023,.036,.051,.082]:[.014,.029,.047,.076,.112,.153]
 const onset=station?.031:openAir?.019:train?.006:school?.012:.024,decay=station?4.35:openAir?10.4:train?13:school?8.5:5.7
 for(let c=0;c<2;c++){
  const a=buf.getChannelData(c);let prev=0,wall=0
  for(let j=0;j<n;j++){
   let t=j/context.sampleRate
   prev+=(Math.random()*2-1-prev)*Math.max(.08,.82-.48*t)
   wall+=(prev-wall)*(.13+.22*Math.exp(-t*5.8))
   a[j]=(wall+.34*prev)*Math.exp(-t*decay)*clamp((t-onset)*54,0,1)
  }
  for(let t of taps)a[Math.floor((t+c*.0015)*context.sampleRate)]+=(Math.random()>.5?1:-1)*Math.exp(-t*12)*7
 }
 return buf
}
// Directional reflections are two fixed delay pairs shared by every weapon.
// Crossfade their levels, never their delay times, as the listener moves.
function reflect(taps){
 const bus=gain(effects,0)
 const sides=[]
 for(const [time,azimuth,cutoff] of taps){
  const line=context.createDelay(.25),filter=context.createBiquadFilter(),pan=context.createStereoPanner()
  line.delayTime.value=time
  filter.type='lowpass';filter.frequency.value=cutoff;filter.Q.value=.46
  pan.pan.value=azimuth
  const trim=gain(bus)
  sides.push(trim)
  echoSend.connect(line).connect(filter).connect(pan).connect(trim)
 }
 return {gain:bus.gain,sides}
}
async function load(key,field=true){
 for(let i=0;i<3;i++)try{
  const res=await fetch('assets/'+(field?'field/':'')+key+'.wav',{cache:i?'reload':'default'})
  if(!res.ok)throw Error('audio '+key)
  const clip=await context.decodeAudioData(await res.arrayBuffer())
  bank.set(key,clip);status.loads++
  const missing=status.failed.indexOf(key)
  if(missing>=0)status.failed.splice(missing,1)
  return clip
 }catch{if(i<2)await new Promise(resolve=>setTimeout(resolve,180*(i+1)))}
 if(!status.failed.includes(key))status.failed.push(key)
 return null
}
function startBed(name,clip){
 if(!clip||beds.has(name))return
 let src=context.createBufferSource()
 src.buffer=clip;src.loop=true;src.loopStart=0;src.loopEnd=clip.duration
 const g=gain(airBus,0)
 let pan
 if(name==='rolling'&&soundStage==='tide'){
  const panNode=spatial(coasterPoint(performance.now()*.000157),24,0,true)
  src.playbackRate.value=.81
  src.connect(panNode).connect(g)
  pan=target=>{
   if(!target)return
   for(const axis of ['X','Y','Z'])set(panNode['position'+axis],target[axis.toLowerCase()],.08)
  }
 }else if(['duct','vapor','buzz'].includes(name)){
  pan=spatialBed(src,g,name==='buzz'?1.8:4)
 }else src.connect(g)
 src.start(context.currentTime+.01,Math.random()*clip.duration)
 src.onended=()=>{
  if(context.state==='closed'||beds.get(name)?.src!==src)return
  src.disconnect();g.disconnect()
  beds.delete(name);status.restarts++
  startBed(name,clip)
 }
 status.starts++;beds.set(name,{g,pan,src})
 lastMix=-1
 if(head)listen(head,...bearing,null)
}
async function prepareCombat(){
 // Synthesize during streaming, never during a hit or a frame update. Make
 // one of each sound available before filling the alternate takes.
 // Render the same cable resonance as the PC bank even on 96 kHz devices.
 // AudioBufferSourceNode resamples from this fixed rate on playback.
 const hz=48000
 for(let v=0;v<combatTakes;v++)for(const key of combatKeys){
  const pcm=combatPCM(key,v,hz)
  const clip=context.createBuffer(1,pcm.length,hz)
  clip.getChannelData(0).set(pcm)
  bank.set(key+v,clip)
  await new Promise(done=>setTimeout(done,0))
 }
}
async function prepare(){
 bowSamples(context,bank)
 const combat=prepareCombat()
 for(const [key,wave] of sceneCues(context.sampleRate)){
  const clip=context.createBuffer(1,wave.length,context.sampleRate)
  clip.getChannelData(0).set(wave)
  bank.set(key,clip)
 }
 // Keep wav fetch/decode bounded while the map and GLBs are loading. Each
 // family has a playable take before any additional takes enter the queue.
 // Do not let long environmental loops or end-of-round stings occupy
 // all five connections while the first shots and steps are still silent.
 const floor=train?'metal':school||arenaName==='relay'||arenaName==='tide'?'tile':'stone'
 const queue=['click','roomtone',floor+'0','blade0','katana0','pan0','hammer0','kit0','hit','gear0','rustle0',
  'draught',...firearms.map(k=>k+'0'),'thud0',...strides.filter(k=>k!==floor).map(k=>k+'0'),
  ...layers.filter(k=>!['draught','roomtone'].includes(k)),...uiEvents.slice(1,-1)]
 const primed=new Set(queue)
 for(let i=0;i<6;i++)for(const [key,count] of Object.entries(library)){
  if(i<count&&!primed.has(key+i))queue.push(key+i)
 }
 await Promise.all(Array.from({length:5},async()=>{
  while(queue.length){
   const key=queue.shift(),clip=bank.get(key)||await load(key,!uiEvents.includes(key))
   if(layers.includes(key))startBed(key,clip)
  }
 }))
 await combat
 return status
}
async function recover(force=false){
 if(!context||repairing||!status.failed.length||(!force&&context.currentTime<repairAt))return
 repairing=true
 repairAt=context.currentTime+15
 try{
  const pending=status.failed.slice().sort((a,b)=>Number(layers.includes(b))-Number(layers.includes(a)))
  await Promise.all(Array.from({length:2},async()=>{
   while(pending.length){
    const key=pending.shift(),clip=await load(key,!uiEvents.includes(key))
    if(layers.includes(key))startBed(key,clip)
   }
  }))
 }finally{repairing=false}
}
function create(){
 context=new AudioContext({sampleRate:48000,latencyHint:'interactive'})
 master=gain(context.destination,setting(readPref('vol'),.65))
 ambienceTrim=gain(master)
 airBus=gain(ambienceTrim,amb)
 limiter=context.createDynamicsCompressor()
 limiter.threshold.value=-10;limiter.ratio.value=6;limiter.knee.value=5;limiter.attack.value=.003;limiter.release.value=.104
 limiter.connect(master)
 effects=gain(limiter,fxLevel)
 returns=gain(effects,.123)
 setRoom()
 head=school||train?{x:0,y:0,z:0}:{x:-96,y:1.1,z:88}
 ear=eyePoint(head)
 nextBird=random(4,13);nextMetal=random(8,18);nextDrop=random(1,3)
 readyTask=atBase?load('click',false):undefined
 context.onstatechange=()=>{
  if(context.state==='interrupted'||context.state==='suspended'){
   status.interruptions++
   scheduleWake(70)
  }else{
   clearTimeout(retryWake);retryWake=0
  }
 }
}
// A single streamed score for the bay, independent of the combat banks.
// Never keep minutes of decompressed music in graphics-constrained browsers.
let fieldTask,atBase=false,track,musicBus,stopMusic=0,retryMusic=0
let scoreLevel=setting(readPref('score'),.42)
function playScore(){
 if(!context||!atBase||document.hidden||!scoreLevel||typeof Audio==='undefined')return
 if(!track){
  track=new Audio()
  track.loop=true
  track.preload='none'
  track.src=window.f07Asset?.('base.mp3')||'assets/base.mp3'
  musicBus=gain(master,0)
  context.createMediaElementSource(track).connect(musicBus)
  track.addEventListener('error',()=>{
   if(atBase&&!document.hidden&&retryMusic===0){
    retryMusic=setTimeout(()=>{retryMusic=0;if(atBase&&!document.hidden){track.load();playScore()}},14000)
   }
  })
 }
 clearTimeout(stopMusic)
 set(musicBus.gain,scoreLevel*.63,.28)
 if(track.paused)track.play()?.catch(()=>{})
}
function fadeScore(){
 if(!track)return
 clearTimeout(stopMusic);clearTimeout(retryMusic);retryMusic=0
 set(musicBus.gain,0,.063)
 stopMusic=setTimeout(()=>{if(!atBase||document.hidden||!scoreLevel)track.pause()},500)
}
let finale,pendingFinale
function stopFinale(){
 pendingFinale=null
 if(!finale)return
 const {source,level}=finale
 finale=null
 set(level.gain,0,.026)
 source.stop(context.currentTime+.14)
}
function victoryTheme(){
 if(!scoreLevel||atBase||document.hidden||!context||finale)return
 const clip=bank.get('victory')
 if(!clip){
  // A forfeit can end a room before decoding finishes. Do not replay
  // a stale victory after a rematch, a return to base or a slow load.
  if(fieldTask&&!pendingFinale){
   const request=pendingFinale={until:context.currentTime+1.25}
   fieldTask.then(()=>{
    if(pendingFinale!==request)return
    pendingFinale=null
    if(bank.has('victory')&&context.currentTime<request.until)victoryTheme()
   }).catch(()=>{})
  }
  return
 }
 const level=gain(master,scoreLevel*.88),source=context.createBufferSource()
 source.buffer=clip;source.connect(level)
 source.onended=()=>{
  if(finale?.source===source)finale=null
  source.disconnect();level.disconnect()
 }
 finale={source,level}
 source.start(context.currentTime+.125)
 status.victories++
}
export function musicVolume(value,save=true){
 scoreLevel=setting(value,.42)
 if(save)putPref('score',scoreLevel)
 if(finale)set(finale.level.gain,scoreLevel*.88,.048)
 if(scoreLevel)playScore()
 else fadeScore()
}
export function baseAudio(active){
 if(atBase===active)return
 atBase=active;lastMix=-1
 if(active){stopFinale();clearUses();playScore()}
 else{fadeScore();primeField()}
}
export function musicStatus(){
 return {base:atBase,victory:!!finale,playing:!!track&&!track.paused,level:scoreLevel,position:track?.currentTime||0}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){fadeScore();stopFinale();clearUses()}else playScore()})
window.addEventListener('online',()=>{if(track?.error)track.load();playScore()})
function scheduleWake(after){
 if(document.hidden||retryWake||(navigator.userActivation&&!navigator.userActivation.hasBeenActive))return
 retryWake=setTimeout(()=>{retryWake=0;wake()},after)
}
function wake(){
 if(status.failed.length)recover()
 if(!context||context.state==='running'||context.state==='closed'||waking)return
 waking=true
 context.resume().then(()=>{status.resumes++}).catch(()=>{}).finally(()=>{
  waking=false
  if(context.state==='interrupted'||context.state==='suspended')scheduleWake(1250)
 })
}
// Menus only need the confirmation click and score. Arm the heavier
// banks once a seat is confirmed, without replaying UI audio downloads.
export function primeField(){
 if(!context)return
 if(!fieldTask){
  if(soundStage!==arenaName){positionSources();setRoom()}
  fieldTask=Promise.resolve(readyTask).then(prepare)
 }else if(soundStage!==arenaName)changeStage()
 return fieldTask
}
export function unlock(full=true){
 if(!context)create()
 wake();playScore()
 return full||!atBase?primeField():readyTask
}
for(let event of ['pageshow','focus','pointerdown','keydown'])window.addEventListener(event,wake,{passive:true})
window.addEventListener('online',()=>recover(true))
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()})
export function volume(v,save=true){
 const value=setting(v,.65)
 if(save)putPref('vol',value)
 if(master)set(master.gain,value,.025)
}
export function balance(bed,fx,save=true){
 amb=setting(bed,.87);fxLevel=setting(fx,.85)
 if(save){putPref('amb',amb);putPref('fx',fxLevel)}
 if(context){set(airBus.gain,amb);set(effects.gain,fxLevel)}
}
function setRoom(){
 reverb?.disconnect();echoSend?.disconnect()
 reverb=context.createConvolver();reverb.buffer=response();reverb.connect(returns)
 echoSend=gain()
 const station=arenaName==='relay',openAir=arenaName==='tide'
 hallReflections=reflect(station?[[.019,-.71,7150],[.039,.67,5660]]:openAir?[[.027,-.53,3100],[.054,.56,2610]]:train?[[.006,-.62,7130],[.014,.54,5630]]:school?[[.011,-.45,6430],[.023,.52,4980]]:[[.024,-.56,5290],[.041,.61,4310]])
 fieldReflections=reflect(station?[[.071,.73,4010],[.097,-.81,3280]]:openAir?[[.135,.55,2210],[.189,-.5,1580]]:train?[[.047,.51,3390],[.085,-.53,2410]]:school?[[.046,.56,3750],[.072,-.65,2900]]:[[.118,.66,2190],[.183,-.71,1640]])
}
function changeStage(){
 const old=layers[1],bed=beds.get(old)
 positionSources()
 if(!context)return
 lastMix=-1
 remote.clear();clearUses();stopFinale();setRoom()
 if(bed){
  beds.delete(old)
  set(bed.g.gain,0,.055)
  bed.src.onended=()=>{bed.src.disconnect();bed.g.disconnect()}
  bed.src.stop(context.currentTime+.32)
 }
 const key=layers[1]
 if(bank.has(key))startBed(key,bank.get(key))
 else load(key).then(clip=>{if(key===layers[1])startBed(key,clip)})
}
export function listen(p,a,b,players,viewer=p.id){
 if(!atBase&&soundStage!==arenaName)changeStage()
 if(!context)return
 const t=context.currentTime,l=context.listener
 head=p;bearing=[a,b];ear=eyePoint(p,a)
 let [x,y,z]=dir(a,b)
 if(l.positionX){
  l.positionX.value=ear.x;l.positionY.value=ear.y;l.positionZ.value=ear.z
  l.forwardX.value=x;l.forwardY.value=y;l.forwardZ.value=z
  if(l.upX){
   l.upX.value=-Math.sin(a)*y;l.upY.value=Math.cos(b);l.upZ.value=Math.cos(a)*y
  }
 }
 if(players){
  remoteActions(players,viewer)
  supplyAudio(players,viewer)
 }else if(players!==null){remote.clear();clearUses()}
 if(t-lastMix<.103)return
 lastMix=t
 if(status.failed.length&&!repairing&&t>=repairAt)recover()
 if(atBase){
  // The bay has its own acoustics. Keep the ambience running under transitions,
  // with no train wheels, surf or positional outdoor foley at the menu.
  for(const [key,o] of beds)set(o.g.gain,key==='roomtone'?.26:key==='draught'?.041:0,.16)
  set(returns.gain,.065);set(hallReflections.gain,0);set(fieldReflections.gain,0)
  return
 }
 const space=roomAt(p,school,industry.shops,trace,train,arenaName),inside=space.inside
 const floor=levelOf(p.y)
 const truck=train?{x:0,y:-.42,z:Math.round(p.z/4.6)*4.6}:null
 const ceiling=train?{...truck,y:2.74}:school?{x:clamp(11*Math.round(p.x/11),1-halfWidth,halfWidth-1),y:floor*4+3.55,
  z:clamp(9*Math.round(p.z/9),1-halfDepth,halfDepth-1),floor}:null
 const vent=truck||ceiling||nearest(vents,p)
 const positions={rolling:arenaName==='tide'?coasterPoint(performance.now()*.000157-.07):null,duct:space.duct?{x:35.69,y:-2.71,z:10*Math.round(p.z/10)}:vent,vapor:vent,buzz:train?ceiling:nearest(school?floorLights[floor]:fixtures,p)||ceiling}
 for(let [key,o] of beds){
  set(o.g.gain,space.levels[key],.55)
  if(o.pan)o.pan(positions[key],p,t)
 }
 // Both fixed reflection times remain stable during fast turns. Vary only
 // the level and direction of near returns based on the nearest real wall.
 const cs=Math.cos(a),sn=Math.sin(a)
 for(let i=0;i<2;i++){
  const s=i?1:-1
  const metres=trace(ear.x,ear.y,ear.z,s*cs,0,s*sn,12)
  set(hallReflections.sides[i].gain,.72+.78*(1-metres/12),.067)
 }
 set(returns.gain,space.late,.21)
 set(hallReflections.gain,space.early,.14)
 set(fieldReflections.gain,space.distant,.18)
 if(train)return
 if(t>nextBird){
  nextBird=t+random(17,43)
  if(school||inside<.58)play('wren',school?.047:.104,{x:p.x+random(-13,13),y:p.y+3.4,z:p.z+random(-14,14)})
 }
 if(!school&&t>nextMetal){
  nextMetal=t+random(11.5,27.5)
  const frame=nearest(steelwork,p)
  if(arenaName==='tide'||arenaName==='relay'){
   if(frame&&distance(p,frame)<26)play('groan',.13,frame,false,0,1.18)
  }else if(frame&&distance(p,frame)<30)play('groan',.28,frame,false,0,.84)
  else play('groan',.19,{x:p.x+random(-16,16),y:p.y+4,z:p.z+random(-21,21)})
 }
 if(!school&&arenaName!=='relay'&&arenaName!=='tide'&&t>nextDrop){
  nextDrop=t+random(.44,4.08)*(inside?.76:1)
  play('drip',.069+inside*.039,{x:p.x+random(-7,7),y:p.y-1,z:p.z+random(-6,6)})
 }
}
function pick(key){
 const n=combatKeys.includes(key)?combatTakes:library[key]
 if(!n)return bank.get(key)
 // Hear every take once, with no repeat at shuffle boundaries.
 let bag=bags.get(key)
 if(!bag?.length){
  bag=Array.from({length:n},(_,i)=>i)
  for(let i=n-1;i>0;i--){
   let j=Math.floor(Math.random()*(i+1)),swap=bag[i]
   bag[i]=bag[j];bag[j]=swap
  }
  if(lastClip.get(key)===bag[n-1]){
   const swap=bag[n-1];bag[n-1]=bag[0];bag[0]=swap
  }
  bags.set(key,bag)
 }
 while(bag.length){
  const i=bag.pop(),clip=bank.get(key+i)
  if(!clip)continue
  lastClip.set(key,i)
  return clip
 }
 // A missing take (including take 0) must not mute a whole family during
 // streaming or while the failed file is waiting for its next retry.
 for(let i=0;i<n;i++){
  const clip=bank.get(key+i)
  if(clip){lastClip.set(key,i);return clip}
 }
}
function voice(key,level,pos,delay,rate,panLocal=0,priority=false,slice=0){
 const clip=pick(key);if(!clip)return
 const weapon=profile(key),foot=strides.includes(key)
 const dist=head&&pos?distance(pos,head):0
 const ref=weapon?.ref??(foot?5.25:4.7)
 const audible=level*Math.min(1,ref/Math.max(1,dist))
 // Remote fire, nearby steps and a local step can fill 61 slots. Keep
 // 13 more for the longest reload, one for a hit and one for a shot.
 // Future layers count as soon as the audio clock receives their cues.
 let limit=audible>.12?48:36
 if(weapon)limit=pos?59:76
 else if(foot)limit=!pos?61:priority?60:57
 else if(!pos&&(uiEvents.includes(key)||key==='fxStamp'||key==='kill'))limit=75
 else if(!pos&&priority)limit=74
 if(active.size>=limit||(!priority&&pos&&audible<.009)||!Number.isFinite(audible)||level<=0){
  status.culled++
  return
 }
 const source=context.createBufferSource();source.buffer=clip
 const path=pos?emitter(pos,dist,weapon,foot,key):null
 const curve=path?.transmission
 const bus=pos&&environment.includes(key)?airBus:effects
 const g=gain(path?.filter||bus,Math.min(1.23,level)*(curve?.gain??1)*(weapon?.gain??1)*(foot?random(.921,1.042):1))
 source.playbackRate.value=rate*(weapon?random(.985,1.016):foot?random(.968,1.029):random(.971,1.032))
 let tail=source,parts=[source,g]
 if(!pos&&(panLocal||foot)){
  const pan=context.createStereoPanner()
  pan.pan.value=panLocal||(rate<1?-.126:.126)
  parts.push(pan);tail=source.connect(pan)
 }
 tail.connect(g)
 if(!pos&&weapon){
  const wet=gain(echoSend,weapon.room)
  wet.connect(reverb);g.connect(wet);parts.push(wet)
 }else if(!pos&&!uiEvents.includes(key)&&key!=='kill'&&!combatKeys.includes(key)&&!environment.includes(key)){
  const wet=gain(reverb,foot?.33:.48);g.connect(wet);parts.push(wet)
 }
 const at=context.currentTime+delay+(curve?.delay||0)
 active.add(source)
 status.peakVoices=Math.max(active.size,status.peakVoices)
 source.onended=()=>{active.delete(source);for(let n of parts)n.disconnect();path?.release()}
 if(key==='click'){
  source.start(at,.16*slice,.16)
  status.uiClicks++
 }else source.start(at)
 // Keep the onset of each report even during a full-room burst. Under load,
 // shorten only the diffuse part of distant tails with a smooth fade.
 if(pos&&weapon&&dist>14&&active.size>33&&clip.duration>.33){
  // With many simultaneous emitters, propagation delay also consumes slots.
  // Let the reverb carry distant tails instead of dropping subsequent attacks.
  const dense=emitters.size>=8&&active.size>38&&dist>38
  g.gain.setTargetAtTime(0,at+(dense?.072:.166),dense?.013:.031)
  source.stop(at+(dense?.144:.33))
 }
 return ()=>{try{set(g.gain,0,.006);source.stop(context.currentTime+.03)}catch{}}
}
function cueSheet(i){
 // Events use normalized magazine and hand IK progress. Quick magazines
 // accelerate the travel gaps without transposing the whole weapon.
 const scale=reloadPitch[i]||1
 const events=[],pistol=i===2,belt=i===7,manual=i===6
 function at(time,key,volume,pan,pitch=1){
  if(key==='seat')key=({2:'seatSide',5:'seatShell',10:'seatShell',11:'seatLoader'})[i]||key
  if(key==='bolt')key=({7:'boltLid',10:'boltHinge'})[i]||key
  if(key==='cycle')key=({5:'cyclePump',6:'cycleManual'})[i]||key
  events.push({time,key,volume,pan,rate:scale*pitch})
 }
 if(i===11){
  // The latch, swing-out yoke and extractor are timed to the wheel rig.
  at(.029,'rustle',.21,-.08)
  at(.104,'release',.62,.034,1.08)
  at(.213,'strip',.36,-.16,.89)
  at(.268,'cycle',.51,-.18,1.21)
  at(.378,'case',.18,-.28,1.07)
  at(.414,'case',.15,-.38,.91)
  at(.484,'gear',.23,-.21)
  at(.587,'feed',.44,-.24,1.22)
  at(.657,'seat',.63,-.18,.97)
  at(.816,'bolt',.69,.04,.87)
  at(.869,'release',.35,.088,1.17)
  return events
 }
 if(i===10){
  // Break-open receiver. Two distinct ejection clicks, falling plastic
  // hulls, two insertions guided by the support hand, then the latch.
  at(.028,'rustle',.19,-.05)
  at(.102,'release',.67,.08,.82)
  at(.172,'strip',.55,.04,.71)
  at(.264,'release',.48,-.12,1.12)
  at(.283,'release',.41,.12,1.16)
  at(.399,'husk',.24,-.33,.86)
  at(.424,'husk',.21,.32,.95)
  at(.468,'gear',.24,-.22)
  at(.51,'seat',.52,-.13,1.16)
  at(.619,'seat',.56,.05,1.11)
  at(.735,'strip',.32,-.09,.94)
  at(.816,'bolt',.97,.07,.73)
  at(.871,'release',.46,.061,.85)
  return events
 }
 at(.016,'rustle',.23,-.068)
 if(belt)at(.077,'feed',.47,-.16)
 at(.139,'release',pistol?.71:.87,-.088)
 at(.201,'strip',belt?.73:.51,-.16)
 if(belt)at(.295,'feed',.59,-.21)
 at(.348,'gear',.276,-.237)
 at(.427,'strip',pistol?.33:.51,-.198,1.06)
 if(belt)at(.532,'feed',.45,-.14)
 at(.583,'seat',belt?1.09:.94,-.071)
 if(belt)at(.657,'feed',.71,-.125)
 if(!pistol)at(.742,'cycle',manual?.87:.58,manual?.133:-.127)
 at(.85,'bolt',.88,manual?.137:-.127)
 at(.895,'rustle',.18,manual?.073:-.066,1.16)
 return events
}
const sheets=reports.map((_,i)=>cueSheet(i)),remote=new Map()
function reload(level,pos,delay,length,i){
 const layers=(sheets[i]||sheets[0]).map(c=>
  voice(c.key,level*c.volume,pos,delay+c.time*length,c.rate,c.pan,!pos))
 return ()=>layers.forEach(stop=>stop?.())
}
function remoteActions(players,viewer){
 // The network buffer may repeat a snapshot or briefly rewind its progress.
 // Advance a high-water mark per operator instead of scheduling a full reload
 // each frame. Late packets and newly spectated players cannot replay a latch.
 const now=context.currentTime
 for(const q of players){
  const i=q.weapon,old=remote.get(q.id)
  if(q.id===viewer||q.hp<=0||q.drop||i===3||!sheets[i]){
   if(old)remote.delete(q.id)
   continue
  }
  const finished=!(q.load>0)
  const length=reloadTime(i,q.bits)
  if(finished){
   if(!old||old.weapon!==i){
    remote.set(q.id,{weapon:i,finished:true,at:now})
    continue
   }
   if(old.finished){old.at=now;continue}
   // A slow frame may span the final latch and completion. Only catch
   // up to the end if enough real time elapsed, never on early cancel.
   old.finished=true
   if((1-old.phase)*length>now-old.at+.04)continue
  }
  const phase=finished?1:clamp(1-q.load/length,0,1)
  const restart=old?.finished&&(old.phase===undefined||phase*length<=now-old.at+.05)
  const fresh=!old||old.weapon!==i||!finished&&(restart||phase<.23&&(old.finished||phase<old.phase-.19))
  const cursor=fresh?{weapon:i,phase:-1,finished:false,at:now}:old
  if(fresh)remote.set(q.id,cursor)
  if((!finished&&cursor.finished)||phase<=cursor.phase)continue
  const range=distance(q,head)
  if(range<16){
   // Follow the actual interval between advances, with a hard bound on
   // stale packets. Preserve separate transients when one frame spans
   // both shells of the twin or multiple steps of the belt reload.
   const window=old&&old.weapon===i?clamp(now-old.at+.05,.112,.27):.112
   const floor=Math.max(cursor.phase,phase-window/length)
   const level=.414*clamp((16-range)/4,0,1)
   const sheet=sheets[i]
   let first=0,last=sheet.length-1
   while(first<=last&&sheet[first].time<=floor)first++
   while(first<=last&&sheet[last].time>phase)last--
   const spacing=first<last?Math.min(length,.073/(sheet[last].time-sheet[first].time)):0
   for(let k=first;k<=last;k++){
    const c=sheet[k],delay=(c.time-sheet[first].time)*spacing
    if(voice(c.key,c.volume*level,q,delay,c.rate))status.remoteCues++
   }
  }
  cursor.phase=phase;cursor.at=now
 }
}
// Cues follow the server-owned action rather than starting a long
// uninterruptible sample. A rewind or repeated snapshot cannot double-tap.
const useSheets={
 plate:[[.14,'vest',.33],[.335,'plate',.239],[.483,'insert',.4],[.77,'gear',.22]],
 heavyPlate:[[.135,'vest',.39],[.281,'gear',.24],[.39,'plate',.32],[.547,'insert',.47],[.76,'rustle',.315]],
 wrap:[[.132,'wrap',.31],[.39,'rustle',.21],[.555,'tape',.32],[.78,'gear',.137]],
 heal:[[.119,'wrap',.31],[.252,'heal',.265],[.497,'rustle',.24],[.655,'tape',.356],[.792,'kit',.205]]
}
const using=new Map()
function stopUse(id,state){
 for(const stop of state.voices)stop()
 using.delete(id)
}
function clearUses(){for(const [id,state] of using)stopUse(id,state)}
function supplyAudio(players,viewer){
 for(const [id,s] of using){
  const q=players.find(p=>p.id===id)
  if(!q?.hp||!q.heal||q.use!==s.use||q.useProgress+.23<s.progress)stopUse(id,s)
 }
 if(document.hidden)return
 for(const q of players){
  if(!q.hp||!q.heal||!(q.useDuration>0))continue
  const sheet=useSheets[q.use]
  if(!Array.isArray(sheet))continue
  let s=using.get(q.id)
  if(!s)using.set(q.id,s={use:q.use,progress:0,voices:[]})
  const p=q.useProgress
  if(!(p>s.progress))continue
  const local=q.id===viewer
  if(local||distance(q,head)<13){
   for(const [at,key,level] of sheet){
    if(at<=s.progress||at>p||(p-at)*q.useDuration>.17)continue
    const stop=voice(key,local?level:level*.69,local?null:q,0,q.use==='heavyPlate'?.86:1,at<.4?-.085:.05,local)
    if(stop){s.voices.push(stop);status.useCues++}
   }
  }
  s.progress=p
 }
}
// Delegate once so rebuilt menus, dialogs and the inventory share the same
// response. Combat mouse-down and browser text editing never enter this path.
function uiCue(slice){
 if(document.hidden||!fxLevel||typeof AudioContext==='undefined')return
 const at=performance.now()
 const tap=()=>{
  if(context?.state==='running'&&performance.now()-at<300&&!document.hidden)
   voice('click',slice===2?.45:.32,null,0,random(.976,1.027),0,true,slice)
 }
 if(bank.has('click')&&context?.state==='running')tap()
 else Promise.resolve(unlock(false)).then(tap).catch(()=>{})
}
document.addEventListener('click',e=>{
 if(e.button!==0)return
 const el=e.target?.closest?.('button,[role=button],[role=tab],summary')
 if(!el||el.disabled||el.getAttribute('aria-disabled')==='true'||el.dataset?.deal==='pick')return
 const slice=el.matches('#start,#create,#submit,#again,#join,[type=submit],[data-buy],[data-equip]')?2:
  el.matches('#done,#back,#leave,[data-close],[data-back],.close,[formmethod=dialog]')?3:
  el.matches('[data-map],[data-target],[data-setting-page],[role=tab],[data-tab]')?1:
  el.matches('[aria-pressed],#quickShield,#safeScreen')?4:0
 uiCue(slice)
},true)
document.addEventListener('change',e=>{
 if(e.target?.matches?.('select,input[type=checkbox],input[type=radio]'))uiCue(4)
},true)
export function play(key,level=1,pos=null,loop=false,delay=0,rate=1,weapon=0){
 if(!context||context.state==='closed'||loop)return
 if(key==='roundReset'){stopFinale();clearUses();return}
 if(key==='win')victoryTheme()
 if(key==='load')return reload(level,pos,delay,rate,weapon)
 if(key==='bolt')key='single'
 const firing=profile(key),manual=key==='single'||(key==='quiet'&&weapon===6)
 if(key==='quiet')rate*=suppressedPitch[weapon]||1
 const archery=key.startsWith('bow')
 const stop=voice(key,level,pos,delay,rate,archery&&!pos ? .085 : 0,!pos&&(archery||firing||uiEvents.includes(key)))
 if(!pos&&(key==='bowDraw'||key==='bow')){
  const layer=key==='bowDraw'?voice('fxCord',level*.55,null,delay,.745*30/(fullDraw-1),.062,true):
   voice('fxFlex',level*.44,null,delay+.006,rate,.071,true)
  return ()=>{stop?.();layer?.()}
 }
 if(!stop||!firing||pos)return stop
 const parts=[stop]
 // Make space only in the ambient bed. Enemy steps and nearby actions
 // retain their full positional level, even under automatic fire.
 const param=ambienceTrim.gain,at=context.currentTime+delay
 param.cancelScheduledValues?.(at)
 param.setTargetAtTime(key==='quiet'?.93:manual||key==='twin'||key==='scatter'?.74:.82,at,.009)
 param.setTargetAtTime(1,at+.064,.108)
 if(manual){
  parts.push(voice('cycleManual',.33,null,delay+.283,.93,.18))
  parts.push(voice('bolt',.39,null,delay+.548,.856,.16))
 }
 if(key==='scatter')parts.push(voice('cyclePump',.235*level,null,delay+.214,.98,-.07))
 if(key==='revolver')parts.push(voice('release',.148*level,null,delay+.108,1.115,-.047))
 if(key==='belt'&&Math.random()<.32)parts.push(voice('feed',.085*level,null,delay+.023,1.105,-.18))
 const when=delay+random(.302,.487)+(manual?.401:key==='scatter'?.197:0)
 if(firing.caseLevel)parts.push(voice(key==='scatter'?'husk':'case',firing.caseLevel*level,null,when,key==='scatter'?.86:random(.94,1.07),random(.21,.45)))
 return ()=>parts.forEach(end=>end?.())
}
// Confirmation belongs to the server's single damage event. A shotgun
// pellet fan and a reliable feed replay must never multiply these voices.
let lastHit=-1,lastHurt=-1
export function receivedHit(m){
 if(!context||context.state==='closed'||!m||m.replay)return
 const at=context.currentTime,span=at-lastHurt
 if(span<.031)return
 lastHurt=at
 const stack=span<.11?.74:1
 voice('thud',(m.armor?.33:.27)*stack,null,.004,.86,0,true)
 if(m.armor)voice('shield',.26*stack,null,.007,.84,0,true)
 if(m.flesh)voice('fxWound',(m.armor?.17:.48)*stack,null,.014,.943,0,true)
}
export function confirmedHit(m,delay=0){
 if(!context||context.state==='closed'||!m||m.replay)return
 const weight=clamp((m.amount||20)/86,0,1)
 const at=context.currentTime+delay,stack=at-lastHit<.088?.79:1
 lastHit=at
 // Reserve the confirmation before any low-priority detail voice.
 const stop=m.kill?voice('fxStamp',.69,null,delay+.062,m.head?1.047:.987,0,true):
  voice('hit',stack*(m.head?.31:.19),null,delay,m.head?1.19:1.04-.12*weight,0,true)
 if(!stop)return
 if(!m.shield&&!m.armored)voice('fxWetStrike',(.54+.083*weight)*stack,null,delay+.003,m.head?1.054:.983,0,true)
 else if(!m.shield)voice('shield',.18*stack,null,delay+.01,.91,.02,true)
 if(m.shield){
  voice('shield',.23,null,delay,.97,-.046,true)
  voice('crack',.41,null,delay+.012,1.08,.071,true)
 }
 if(active.size<48){
  voice('thud',(.129+weight*.167)*stack,null,delay+.003,m.kill?.81:.926,0)
  if(m.head)voice('headshot',.205,null,delay+.016,1.04,.052)
 }
 return stop
}
// One soft fabric movement on entering or leaving a stable posture.
// A short sight tap can reverse before it would have touched the stock.
export function postureSound(aim,crouch,muted=false){
 if(!context||context.state!=='running')return
 const up=aim>(raised?.23:.57),low=crouch>(braced?.3:.63)
 const aimChanged=up!==raised
 if(!aimChanged&&low===braced)return
 raised=up;braced=low
 if(muted||context.currentTime-lastFabric<.21||active.size>=28)return
 lastFabric=context.currentTime
 if(voice('rustle',aimChanged?.084:.121,null,0,aimChanged?(up?1.28:1.08):(low?.89:.97),aimChanged?.09:-.06))status.postureCues++
}
export function step(surface,q,local,phase,landing=false){
 if(!context||context.state==='closed'||!q)return
 const {key,level,pitch,pan,kit,kitDelay}=stepMix(surface,q,local,phase,landing)
 const pos=local?null:q
 const distanceToHead=local?0:distance(q,head)
 if(distanceToHead>52)return
 voice(key,level,pos,0,pitch*(train&&key==='metal'?.953:1),pan,local||distanceToHead<12)
 // Side plants scrape the sole on a hard change of direction. Keep a
 // remote plant at the actor's feet instead of adding screen-space pan.
 if(!landing&&distanceToHead<13&&Math.abs(q.lateral||0)>.56&&q.speed>.24&&active.size<30)
  voice('rustle',level*.263,pos,.046,1.37,pan*.58)
 if(landing)voice('landing',level*(key==='splash'?.38:.66),pos,.014,.81,-pan*.34)
 if(local&&!landing&&active.size<24&&q.speed>.48){
  // Only the closest shoe's release is distinct. Avoid a second
  // directional transient that could masquerade as another player.
  if(key==='splash')voice('drip',level*.17,null,.109,1.24,pan*.72)
  else if(key==='metal')voice('thud',level*.16,null,.026,.94,pan*.39)
 }
 if(distanceToHead<17&&active.size<32)voice('gear',kit,pos,kitDelay,.976+phase%2*.093,pan*.55)
}
// Only play close passes over the unoccluded part of a confirmed enemy ray.
export function nearMiss(m){
 if(!context||!head||m.i===3||m.body&&m.victim==null)return
 const [x,y,z]=m.from,[ex,ey,ez]=m.to
 const dx=ex-x,dy=ey-y,dz=ez-z,d2=dx*dx+dy*dy+dz*dz
 if(d2<9)return
 const t=((ear.x-x)*dx+(ear.y-y)*dy+(ear.z-z)*dz)/d2
 if(t<=0||t>=1)return
 const px=x+t*dx,py=y+t*dy+(m.flight?4.905*m.flight*m.flight*t*(1-t):0),pz=z+t*dz
 const away=Math.hypot(px-ear.x,py-ear.y,pz-ear.z)
 const speed=velocity[m.i]||410
 if(away<2.6)play('passby',.36*(1-away/2.6),{x:px,y:py-1,z:pz},false,(m.flight||Math.sqrt(d2)/speed)*t,m.flight?.71:1)
}
export function diagnostics(){return {...status,state:context?.state,rate:context?.sampleRate,time:context?.currentTime,active:active.size,paths:emitters.size,loops:beds.size}}
export function monitor(){return {context,airBus,master}}
