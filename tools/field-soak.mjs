// Endurance pass through the actual menus and live renderer on a loopback
// server. No player data, persistent profile or system-level mouse capture.
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {root} from './devcache.cjs'
import {mkdirSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [map,tag='full',duration='0',quality='2']=process.argv.slice(2)
assert(['tide','relay'].includes(map)&&/^[a-z0-9_-]+$/.test(tag))
const seconds=Number(duration)
const pace=Number(process.argv.find(x=>x.startsWith('--pace='))?.split('=')[1]||1)
assert(Number.isInteger(pace)&&pace>=1&&pace<=12)
assert(Number.isInteger(seconds)&&seconds>=0&&seconds<=1400&&/^[0123]$/.test(quality))
const dest=join(root,'atmosphere',tag)
mkdirSync(dest,{recursive:true})
let host=await testHost(false,true)
if(pace!==1){
 // A local-only fallback to verify eight drafts and the scoreboard when a
 // real-time browser cannot be kept open. Never use this for pacing data.
 host.env.F07_TEST_SPEED=String(pace);host=await host.restart()
}
let browser
try{
 browser=await open(true)
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 // Optional diagnostics for retained objects. Never force a GC on a timing pass.
 const probe=process.argv.includes('--retained')?await p.context().newCDPSession(p):null
 const sample=probe&&process.argv.includes('--sample')
 const issues=[]
 const fail=e=>{if(issues.length<4)issues.push(String(e).slice(0,280))}
 p.on('pageerror',fail)
 p.on('console',m=>{if(m.type()==='error'||/Destroyed texture|Validation Error/.test(m.text()))fail(m.text())})
 p.on('response',r=>{if(r.status()>=400)fail([r.url(),r.status()])})
 await p.addInitScript(level=>{
  let captured
  const changed=()=>document.dispatchEvent(new Event('pointerlockchange'))
  Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
  document.exitPointerLock=()=>{captured=null;changed()}
  Element.prototype.requestPointerLock=async function(){captured=this;changed()}
  // Tap the in-page game bus before the muted browser destination. No
  // recording device and no samples leave this fresh browser context.
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(target,...args){
   if(!window.meter&&target===this.context.destination){
    window.meter=this.context.createAnalyser()
    connect.call(this,window.meter)
   }
   return connect.call(this,target,...args)
  }
  localStorage.f07level=level;localStorage.f07auto='0'
 },quality)
 await p.goto(host.url+'/')
 await p.waitForFunction(()=>window.ready,null,{timeout:55000})
 await p.click('.maps [data-map="'+map+'"]')
 await p.click('#create');await p.waitForSelector('#copy:enabled')
 const code=await p.textContent('#copy')
 await p.click('#start');await p.waitForSelector('#hud:visible',{timeout:60000})
 await p.waitForSelector('#expHUD .perk')
 await p.evaluate(async()=>{
  const {diagnostics}=await import('/sound.mjs')
  const {trace}=await import('/world.mjs')
  window.qa={stages:new Set(),s:[],poses:new Set(),events:0,diag:diagnostics,drafts:[],reload:0,active:0,
   peak:0,quiet:0,gap:0,known:-1,stage:0}
  const a=window.qa,draw=r.draw
  const once=(k,down)=>document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{bubbles:true,code:k,key:k}))
  let stamp,move='',last=0,fire=false,wasReload=false,slide=0
  const samples=new Float32Array(2048)
  r.draw=(s,dt,t)=>{
   const now=performance.now()
   draw(s,dt,t)
   if(!s.play||!s.zone?.ex)return
   const ex=s.zone.ex
   a.stages.add(ex.i+1);a.stage=ex.i+1
   if(stamp)a.s.push([now-stamp,performance.now()-now,r.stats.ms])
   stamp=now
   if(s.spectating||ex.phase!==1){move='';fire=false;return}
   if(s.reload&&!wasReload)a.reload++
   wasReload=!!s.reload
   a.poses.add(Math.floor(s.loc.x/5)+':'+Math.floor(s.loc.z/5))
   if(now-last<100)return
   last=now
   // Follow the compass and sidestep walls. Test movement independently
   // of combat, without aiming at other players or modifying game state.
   const p=s.loc,goal=s.zone.next,x=goal.x-p.x,z=goal.z-p.z
   const near=Math.hypot(x,z)<goal.r*.49
   const angle=Math.atan2(x,-z)-s.yaw,turn=Math.atan2(Math.sin(angle),Math.cos(angle))
   const obstacle=trace(p.x,p.y+1.05,p.z,Math.sin(s.yaw),0,-Math.cos(s.yaw),3)<2.25
   if(obstacle&&slide<t)slide=t+1.44
   const cycle=near||slide>t?Math.floor(t/9)%2?'KeyD':'KeyA':Math.abs(turn)<.81?'KeyW':'KeyS'
   if(cycle!==move){
    for(const k of ['KeyW','KeyA','KeyD','KeyS'])once(k,false)
    move=cycle;once(move,true)
   }
   const spin=near?21:Math.round(Math.min(84,Math.max(-84,turn*186)))
   document.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,movementX:spin,movementY:0}))
   if(!s.rounds&&!s.reload){once('KeyR',true);once('KeyR',false)}
   const tap=t%4<.31&&s.rounds>0
   if(fire!==tap){
    fire=tap
    document.dispatchEvent(new MouseEvent(fire?'mousedown':'mouseup',{button:0,bubbles:true}))
    if(fire)a.events++
   }
  }
  setInterval(()=>{
   if(!window.meter||meter.context.state!=='running')return
   meter.getFloatTimeDomainData(samples)
   let max=0
   for(const v of samples)max=Math.max(max,Math.abs(v))
   a.peak=Math.max(a.peak,max)
   if(max>.00001){a.active++;a.quiet=0}else a.gap=Math.max(a.gap,++a.quiet)
  },250)
 })
 const t0=Date.now()
 let next=0,last=-1,check=0,finished=false
 // The previous HUD may still be mounted under a kill replay. Hidden
 // choices do not receive keyboard input. Re-check after taking the shot.
 const state=()=>p.evaluate(()=>({
  stage:qa.stage,end:!!document.querySelector('#again')?.offsetWidth,
  draft:document.body.dataset.shot!=='replay'&&!!document.querySelector('#expDraft .perk')?.offsetWidth
 }))
 const photo=name=>p.screenshot({path:join(dest,map+'-'+name+'.jpg'),quality:90})
 for(;;){
  const elapsed=(Date.now()-t0)*.001
  assert(elapsed<1395/pace+12,'match took too long')
  const {stage,draft,end}=await state()
  if(!end&&stage&&stage!==last&&draft){
   await photo('phase'+stage)
   const fresh=await state()
   if(!fresh.draft||fresh.stage!==stage)continue
   await p.keyboard.press('2')
   await p.keyboard.press(String(7+(stage%3)))
   await p.waitForFunction(()=>!document.querySelector('#expDraft .perk')||document.body.dataset.shot==='replay',null,{timeout:4200})
   if(await p.evaluate(()=>document.body.dataset.shot==='replay')){
    await p.waitForFunction(()=>document.body.dataset.shot!=='replay',null,{timeout:8000})
    if((await state()).draft)continue
   }
   last=stage;check++
  }
  if(elapsed>=next||end||seconds&&elapsed>=seconds){
   const stats=await p.evaluate(()=>{
    const a=qa,rows=a.s.splice(0),d=a.diag()
    const pct=(col,n)=>+(rows.map(r=>r[col]).sort((a,b)=>a-b)[Math.floor(rows.length*n)]||0).toFixed(2)
    return {stage:a.stage,frames:rows.length,frame50:pct(0,.5),frame95:pct(0,.95),frame99:pct(0,.99),
     cpu95:pct(1,.95),gpu95:pct(2,.95),long:rows.filter(r=>r[0]>50).length,cells:a.poses.size,
     shots:a.events,reloads:a.reload,heap:Math.round((performance.memory?.usedJSHeapSize||0)/1048576),
     samples:a.active,peak:+a.peak.toFixed(3),silent:a.gap*.25,audio:d.state,loops:d.loops,failed:d.failed.length,restarts:d.restarts}
   })
   const row={elapsed:Math.round(elapsed),map,quality,pace,check,...stats}
   if(probe&&(sample&&next===60||next%240===0||end||seconds&&elapsed>=seconds)){
    await probe.send('HeapProfiler.collectGarbage')
    const {usedSize,backingStorageSize}=await probe.send('Runtime.getHeapUsage')
    const {nodes,jsEventListeners}=await probe.send('Memory.getDOMCounters')
    if(sample&&next===60)await probe.send('HeapProfiler.startSampling',{samplingInterval:32768})
    if(sample&&next===240){
     const {profile}=await probe.send('HeapProfiler.stopSampling')
     const byFunction=new Map()
     function visit(node,source=''){
      const f=node.callFrame
      if(f.url?.startsWith(host.url+'/')){
       const site=f.url.slice(host.url.length+1).split('?')[0]+':'+(f.lineNumber+1)
       source=(f.functionName||'anonymous')+' '+site
      }
      if(node.selfSize&&source)byFunction.set(source,(byFunction.get(source)||0)+node.selfSize)
      for(const child of node.children||[])visit(child,source)
     }
     visit(profile.head)
     row.sites=[...byFunction].sort((a,b)=>b[1]-a[1]).slice(0,16)
    }
    Object.assign(row,{retainedMB:Math.round(usedSize/1048576),buffersMB:Math.round(backingStorageSize/1048576),nodes,jsEventListeners})
   }
   appendFileSync(join(dest,map+'-live.jsonl'),JSON.stringify(row)+'\n')
   if(elapsed<2||end||seconds&&elapsed>=seconds)console.log(row)
   if(elapsed>4&&!end)await photo('field'+Math.round(next))
   next+=60
   if(elapsed>10){
    assert.equal(stats.audio,'running');assert.equal(stats.loops,6);assert.equal(stats.failed,0)
    assert(stats.samples>1)
   }
  }
  assert.deepEqual(issues,[])
  if(end){finished=true;break}
  if(seconds&&elapsed>=seconds)break
  await p.waitForTimeout(pace===1?830:240)
 }
 if(!seconds){
  assert(finished);assert.equal(check,8)
  await photo('end')
  await p.click('#rank')
  assert.equal(await p.locator('#board tbody tr').count(),map==='tide'?12:8)
  await p.click('#dismiss');await p.click('#again')
  await p.waitForSelector('#start')
  assert.equal(await p.textContent('#copy'),code)
  console.log(map,pace+'x outcome, 8 drafts and room reuse passed')
 }
 assert.deepEqual(issues,[])
}finally{await browser?.close();await host.stop()}
