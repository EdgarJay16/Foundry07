// Pure input tests. No OS key events, no browser permissions.
import assert from 'node:assert/strict'
import {LookFilter,Roll,actions,bindings,defaults,gameKeys,shieldKeys,preferences,protection,readSensitivity,reassigned,shotPitch,stance,wrap} from '../public/controls.mjs'
import {MotionBuffer,LinkMeter,inputPacket} from '../public/network.mjs'
import {StrideCamera,readBob} from '../public/controls.mjs'
const link=new LinkMeter()
const command={round:7,seq:19,x:0,z:-1,fire:false,run:false,jump:true,ads:true,peek:0,crouch:false,yaw:1e-6,pitch:.07,treat:true}
assert.deepEqual(inputPacket(command,{round:7,at:9}),{type:'input',seq:19,round:7,z:-1,jump:true,ads:true,yaw:1e-6,pitch:.07,ack:9})
assert.equal(inputPacket(command,{round:6,at:8}).ack,undefined)
link.input(17,940);link.input(19,975);link.frame(1065,19);link.ping(40)
assert.equal(link.ack95,90);assert.equal(link.sent.size,0)
 assert.equal(link.stallLimit(true),3050)
 link.clear();assert.equal(link.stallLimit(false),3300)
for(let i=0;i<24;i++)link.ping(i<22?48:500)
assert.equal(link.p95,500)
 assert.equal(link.stallLimit(true),5100)
 assert.equal(link.stallLimit(false),5800)
link.frame(1000);link.frame(1050);link.frame(1500);link.ping(51)
assert.equal(link.gap,450)
link.clear()
assert.equal(link.samples.length,0)
assert.equal(readBob('0'),0);assert.equal(readBob('no'),.35);assert.equal(readBob('2'),1)
for(const hz of [20,30,60,144,240]){
 const head=new StrideCamera(),p={vy:0,peek:0,crouch:0},dt=1/hz
 let roll=0,lift=0
 for(let i=0;i<hz*3;i++){
  head.step(1,p,i*12.7*dt,1,0,.35,dt)
  roll=Math.max(roll,Math.abs(head.roll))
  lift=Math.max(lift,Math.abs(head.lift))
 }
 assert(roll>.001&&roll<=.00281&&lift>.002&&lift<=.00561)
 for(let i=0;i<hz;i++)head.step(1,p,0,0,0,.35,dt)
 assert(Math.abs(head.roll)+Math.abs(head.lift)<1e-6)
 head.step(1,{...p,vy:-9},0,0,0,.35,dt)
 assert(head.step(1,p,0,0,0,.35,dt).lift<0)
 for(const args of [[1,p,1,1,1,.35],[1,p,1,1,0,0],[2,p,1,1,0,1],[2,{...p,drop:{}},1,1,0,1]]){
  head.step(...args,dt)
  assert.equal(head.roll,0);assert.equal(head.lift,0)
 }
}
let samples=0,stances=0,layouts=0,wraps=0
for(const value of ['NaN','Infinity',undefined,'','bad'])assert.equal(readSensitivity(value),1)
assert.equal(readSensitivity('54'),3)
assert.equal(readSensitivity('-4'),.01)
assert.equal(readSensitivity('1.35'),1.35)
for(const json of ['{}','null','{',JSON.stringify({...defaults,crouch:'KeyW'}),JSON.stringify({...defaults,right:'KeyC'})]){
 assert.deepEqual(preferences(json),defaults)
}
for(const ctrl of ['ControlLeft','ControlRight']){
 const old={...defaults,ctrl:false}
 delete old.shortCrouchVersion
 assert(preferences(JSON.stringify(old)).ctrl)
 const disabled=preferences(JSON.stringify({...defaults,ctrl:false}))
 const chord={[ctrl]:true,ShiftLeft:true,KeyQ:true}
 assert.deepEqual(stance(chord,defaults,false,false),{crouch:true,peek:-1,run:false})
 assert.equal(stance(chord,disabled,false,false).crouch,false)
}
const legacy=preferences(JSON.stringify({sprint:'Shift',crouch:'KeyX',left:'KeyQ',right:'KeyI',ctrl:true}))
assert.equal(legacy.crouch,'KeyX');assert.equal(legacy.right,'KeyI')
assert.equal(new Set(actions.map(a=>legacy[a])).size,actions.length)
for(const field of actions)for(const code of bindings){
 const next=reassigned(defaults,field,code)
 assert.equal(next[field],code)
 assert.deepEqual(preferences(JSON.stringify(next)),next)
 assert.equal(new Set(actions.map(a=>next[a])).size,actions.length)
 layouts++
}
for(let mask=0;mask<256;mask++){
 const flag=n=>!!(mask&1<<n)
 const keys={ShiftRight:flag(0),ShiftLeft:flag(1),KeyQ:flag(2),KeyE:flag(3),KeyC:flag(4)}
 const config={...defaults,toggle:flag(5)}
 const cmd=stance(keys,config,flag(6),flag(7))
 assert.equal(cmd.run,(flag(5)?flag(6):flag(0)||flag(1))&&!flag(2)&&!flag(3)&&!flag(4)&&!flag(7))
 assert.equal(cmd.crouch,flag(4))
 assert.equal(cmd.peek,+flag(3)-flag(2))
 stances++
}
const filter=new LookFilter()
for(const sens of [.01,.05,.2,.55,1,1.5,3])for(const hz of [60,125,250,500,1000,4000])for(const sign of [-1,1]){
 const gain=sens*.00208,dt=1000/hz
 filter.reset(0)
 let angle=0,expected=0
 for(let i=0;i<200;i++){
  const dx=sign*(1+Math.round(2600/hz*Math.sin(i*.064)**2)),dy=dx*.18
  expected+=dx*gain
  if(filter.accept(dx,dy,gain,150+i*dt)){angle+=dx*gain;samples++}
  else assert.fail('lost normal input at '+hz+' Hz')
 }
 assert.equal(angle,expected)
 for(const [x,y] of [[540,-389],[-540,389],[0,690],[0,-720],[2400,0],[NaN,6],[Infinity,0],[0,0]]){
  assert(!filter.accept(x,y,gain,150+200*dt))
 }
 filter.reset(1000)
 assert(!filter.accept(131,-91,gain,1012))
 assert(filter.accept(3,2,gain,1013))
 assert(!filter.accept(-128,-93,gain,1014))
 assert(filter.accept(-4,-6,gain,1015))
 assert(!filter.accept(-284,2,gain,1222))
 assert(filter.accept(4,-2,gain,1223))
}
for(const dx of [28,65,116,202,299,319]){
 assert(filter.accept(dx,0,.00208,1400+dx*.037))
}
assert(!filter.accept(0,329,.00208,1415))
const bank=new Roll()
for(const hz of [24,30,60,144,240]){
 bank.clear()
 for(let i=0;i<hz;i++)assert(Math.abs(bank.step(1,1,.07,1/hz))<=.07)
 assert(Math.abs(bank.angle+.07)<1e-6)
 assert(bank.step(1,-1,.07,1/hz)<.03)
 assert.equal(bank.step(1,1,0,1/hz),0)
 bank.step(1,1,.15,.2)
 assert.equal(bank.step(2,0,.07,1/hz),0)
}
assert.equal(shotPitch(1.46,4),1.51)
assert.equal(shotPitch(-1.46,-4),-1.51)
for(const direction of [-1,1]){
 const buffer=new MotionBuffer()
 for(let i=0;i<200;i++){
  const now=i*33,angle=direction*i*.132
  const state={phase:'play',time:now/1000,players:[{id:0,yaw:wrap(angle),hp:100,x:1,z:2}]}
  buffer.push(state,now)
  const [out]=buffer.frame(now,state)
  assert(Math.abs(wrap(out.yaw-angle))<.38)
  wraps++
 }
}

// No keyboard or display outside this in-memory browser model.
let locks=0,unlocks=0,calls=[],pending=[],stops=0
const button={dataset:{},setAttribute(name,value){this[name]=value}},hint={dataset:{}}
globalThis.window=new EventTarget()
globalThis.document=Object.assign(new EventTarget(),{
 fullscreenEnabled:true,hidden:false,hasFocus:()=>true,getElementById:id=>id==='shieldHint'?hint:button,
 documentElement:{async requestFullscreen(){document.fullscreenElement=this}},
 async exitFullscreen(){document.fullscreenElement=null;emit('fullscreenchange',document)},
 exitPointerLock(){capture(false)}
})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{keyboard:{
 lock(list){
  assert.deepEqual(list,shieldKeys)
  for(const key of [...gameKeys,'Escape','F1','F5','Tab','Space'])assert(list.includes(key))
  for(const key of ['MetaLeft','ControlLeft','F4','F11'])assert(!list.includes(key))
  locks++
  return new Promise((ok,no)=>pending.push({ok,no}))
 },
 unlock(){unlocks++}
}}})
const guard=protection(text=>calls.push(text),(_,en)=>en,()=>stops++)
const emit=(type,target=window,fields={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),fields))
const capture=on=>{document.pointerLockElement=on?{}:null;emit('pointerlockchange',document)}
let shortcuts=0
function key(code,modifiers={},expected=true){
 const e=Object.assign(new Event('keydown',{cancelable:true}),{code,...modifiers})
 assert.equal(guard.shortcut(e),expected)
 assert.equal(e.defaultPrevented,expected)
 shortcuts++
}
guard.refresh();assert.equal(button['aria-pressed'],'false')
assert(emit('beforeunload'));capture(true);assert.equal(locks,0)
key('Escape',{},false)
await guard.toggle()
assert.equal(locks,1);assert(!guard.enabled());assert.equal(button['aria-pressed'],'false')
guard.duringMatch(true);assert(!emit('beforeunload'));assert.equal(stops,1)
const stale=pending.shift()
emit('blur');assert.equal(unlocks,1)
emit('focus');assert.equal(locks,2)
stale.no();await Promise.resolve();assert.equal(calls.length,0)
pending.shift().ok();await Promise.resolve();assert(guard.enabled())
assert.equal(button['aria-pressed'],'true')
for(let i=0;i<12;i++){
 capture(false);key('Escape');key('Escape',{repeat:true});emit('keyup',window,{code:'Escape'})
 capture(true);assert(guard.enabled())
}
assert.equal(locks,2);assert.equal(unlocks,1)
for(const code of ['KeyW','KeyQ','KeyE','KeyR','KeyT','Digit2','Tab','ArrowLeft'])
 for(const mod of [{ctrlKey:true},{ctrlKey:true,shiftKey:true},{metaKey:true},{altKey:true}])key(code,mod)
key('F5');key('F11',{},false);key('KeyW',{},false)
document.hidden=true;emit('visibilitychange',document);assert.equal(unlocks,2)
document.hidden=false;emit('visibilitychange',document);assert.equal(locks,3)
pending.shift().no();await Promise.resolve()
assert(!guard.enabled());assert.equal(calls.length,1);assert.match(hint.textContent,/denied/)
capture(false);capture(true);assert.equal(locks,3)
await guard.toggle();pending.shift().ok();await Promise.resolve();assert(guard.enabled())
guard.duringMatch(false);assert(emit('beforeunload'));assert(guard.enabled())
await guard.toggle();assert(!guard.enabled());assert(!document.fullscreenElement)
await guard.toggle();const late=pending.shift()
await document.exitFullscreen();late.ok();await Promise.resolve()
assert(!guard.enabled());assert.equal(button['aria-pressed'],'false')
await guard.toggle();pending.shift().ok();await Promise.resolve()
key('Escape');await new Promise(resolve=>setTimeout(resolve,2070))
assert(!document.fullscreenElement&&!guard.enabled())
emit('keyup',window,{code:'Escape'})
await guard.toggle();pending.shift().ok();await Promise.resolve()
assert(guard.enabled())
emit('pagehide');emit('pageshow');assert(!guard.enabled())
document.fullscreenElement=null
document.documentElement.requestFullscreen=async()=>{throw Error('denied')}
await guard.toggle();assert(!guard.enabled());assert.match(hint.textContent,/unavailable/)
navigator.keyboard=null
const unsupported=protection(()=>assert.fail(),(_,en)=>en)
unsupported.refresh();await unsupported.toggle()
assert(button.disabled&&!unsupported.enabled())
console.log(JSON.stringify({samples,stances,layouts,wraps,locks,unlocks,shortcuts,holdExit:true,permissionDenial:true,passed:true}))
