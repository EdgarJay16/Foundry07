import {output} from './output.mjs'
// Isolated, silent Chrome. Exercise the HTTPS game assets and actual audio graph.
// Keep the real desktop, system clipboard and diagnostic database untouched.
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion} from '../public/wire.mjs'
import {open} from '../tools/online-guard.cjs'
import {watchStage} from '../tools/stage-assets.mjs'
import {isIPv4} from 'node:net'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
const addr=process.argv[2]
assert(isIPv4(addr)||addr==='--local')
const baseline=process.argv.includes('--baseline')
if(baseline)assert(addr==='--local')
const local=addr==='--local'?await (await import('./test-host.mjs')).testHost(baseline):null
const origin=local?.url??'https://'+addr
const train=process.argv.includes('--train'),school=process.argv.includes('--school'),peak=process.argv.includes('--profile')
const map=train?'train':school?'school':'foundry',monitors=new WeakMap()
const capture=process.argv.includes('--views'),inspect=process.argv.includes('--inspect'),victory=process.argv.includes('--victory')
const hall=process.argv.includes('--hall')
if(hall)assert(!train&&!school&&peak&&victory,'Use --hall --profile --victory for a private twelve-seat route')
const level=process.argv.includes('--ultra')?3:process.argv.includes('--high')?2:process.argv.includes('--medium')?1:0,roomGuests=[]
const integrated=process.argv.includes('--igpu'),edge=process.argv.includes('--edge')
const prefix=(integrated?'amd-':'')+(edge?'edge-':'')+(level===1?'medium-':'')+(train?'train-':school?'school-':'')+(level===2?'high-':level===3?'ultra-':'')+(local?'local':'live')+(process.argv.includes('--gl')?'-gl':'')+(process.argv.includes('--pair')?'-pair':'')
const audioOnly=process.argv.includes('--audio-only'),slow=process.argv.includes('--slow')
const cpu=process.argv.includes('--cpu')
if(cpu)assert(local&&level===2&&school&&process.argv.includes('--gl'))
let b
try{
 b=await open(!audioOnly,{lowPower:integrated,channel:edge?'msedge':'chrome',cpu})
 const errors=[]
 async function newClient(){
  const p=await b.newPage({viewport:hall&&level===3?{width:2560,height:1440}:peak?{width:1920,height:1080}:{width:1366,height:768}})
  monitors.set(p,watchStage(p,{cloud:true,local:!!local,baseline}))
  if(process.argv.includes('--guide')){
   assert(local&&school)
   // Exercise only the visual guide by overriding the HUD's preview zone.
   await p.route('**/game.mjs',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    const old='const full=!!keys.KeyM'
    assert(source.includes(old))
    await route.fulfill({response,body:source.replace(old,
     'const goal=p.y<6?2:1;z={...z,sealed:15^(1<<goal),warning:-1,stage:3,final:goal};'+old)})
   })
  }
  if(audioOnly){
   for(const [file,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
    await p.route('**/'+file+'.mjs',r=>r.fulfill({contentType:'application/javascript',
     body:"export async function "+entry+"(){return {activate(){},draw(){},muzzle(){},shot(){},footing(){return 'stone'},level:0,stats:{base:"+(file==='base-stage')+"}}}"}))
   }
  }
  p.on('pageerror',e=>errors.push(e.stack?.slice(0,480)||e.message.slice(0,155)))
  let warnings=0
  p.on('console',m=>{
   if(m.type()==='error')errors.push(m.text().slice(0,100))
   if(m.type()==='warning'&&!m.text().includes('powerPreference option is currently ignored')){
    if(/No timestamp query pool|Destroyed texture|Validation Error|invalid.*(bind group|texture|command buffer)|Queue.*Submit/i.test(m.text()))errors.push(m.text().slice(0,200))
    if(warnings++<5)console.log('WARN',m.text().slice(0,280))
   }
  })
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
  await p.addInitScript(({level,peak,slow})=>{
   performance.setResourceTimingBufferSize(700)
   localStorage.f07level=String(level)
   localStorage.f07entry='ground'
   let pointer
   Object.defineProperty(document,'pointerLockElement',{get:()=>pointer})
   const capture=v=>{pointer=v;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){capture(this)}
   document.exitPointerLock=()=>capture(null)
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>window.invite=v}})
   const raf=requestAnimationFrame.bind(window)
   if(slow)window.requestAnimationFrame=f=>window.slowFrame?setTimeout(()=>raf(f),140):raf(f)
   else if(!peak)window.requestAnimationFrame=f=>setTimeout(()=>raf(f),22)
  },{level,peak,slow})
  return p
 }
 if(audioOnly)console.log('Audio and UI test only. 3D renderer disabled in this browser.')
 const p=await newClient()
 if(cpu)await p.addInitScript(()=>localStorage.f07auto='0')
 const link=process.argv.includes('--cold')
 if(link){
  assert(local&&!audioOnly,'Throttle only the isolated release')
  const session=await p.context().newCDPSession(p)
  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled',{cacheDisabled:true})
  await session.send('Network.emulateNetworkConditions',{offline:false,latency:48,downloadThroughput:3000000,uploadThroughput:1000000})
 }
 const start=Date.now()
 const dest=new URL(origin)
 if(process.argv.includes('--gl'))dest.searchParams.set('gl','1')
 if(train)dest.searchParams.set('map','train')
 if(school)dest.searchParams.set('map','school')
 const r=await p.goto(dest.href,{waitUntil:'commit',timeout:25000})
 assert.equal(r.status(),200)
 await p.waitForFunction(()=>window.ready||!document.querySelector('#recover').hidden,null,{timeout:150000})
 assert(await p.evaluate(()=>window.ready),JSON.stringify(errors)+' '+await p.textContent('#recover'))
 const shot=async (name,page=p)=>{
  const path=resolve(output+'/'+(baseline?'before-':'')+prefix+'-'+name+'.jpg')
  await page.screenshot({path,quality:91})
  if(!audioOnly&&['round','rescue','restored','floor-guide','sweep','guest'].includes(name)){
   const stats=JSON.parse(execFileSync(process.env.F07_PY||'python',['tools/world-visibility.py',path]))
   console.log('Scene',name,stats)
   assert(stats.visible>.65&&stats.spread>5,'Missing or empty background: '+name)
  }
 }
 const info=await p.evaluate(()=>({secure:isSecureContext,protocol:performance.getEntriesByType('navigation')[0].nextHopProtocol,webgpu:window.r.stats.gpu,cloud:'dedicated' in document.documentElement.dataset}))
 assert(info.secure&&info.cloud)
 if(integrated){
  const chip=await p.evaluate(()=>{
   const api=window.r.renderer.backend,gl=api.gl
   if(gl){
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
   }
   const a=api.device?.adapterInfo||api.adapter?.info
   return [a?.vendor,a?.architecture,a?.description].join(' ')
  })
  console.log('Adapter',chip)
  assert.match(chip,/amd|radeon/i,'Cannot count this as integrated GPU coverage')
 }
 console.log('Ready in',Date.now()-start,'ms',info)
 const initial=await p.evaluate(()=>{
  const entries=performance.getEntriesByType('resource')
  const size=pattern=>entries.reduce((n,e)=>n+(pattern.test(e.name)?e.transferSize:0),0)
  return {ms:Math.round(performance.now()),requests:entries.length,bytes:size(/./),images:size(/\.(png|jpg|webp)\b/),meshes:size(/\.glb\b/),audio:size(/\.(wav|mp3)\b/)}
 })
 console.log('COLD',JSON.stringify({limited:link,...initial}))
 assert.equal(await p.locator('#menu [data-allow-diag]').isChecked(),false)
 await p.waitForTimeout(800)
 assert.equal(await p.getAttribute('.maps [aria-pressed=true]','data-map'),map)
 if(!audioOnly&&!baseline){
  console.log('Base',await monitors.get(p).scene())
  await monitors.get(p).standby()
  const renderer=await p.evaluateHandle(()=>window.r)
  for(const choice of [...['foundry','school','train'].filter(x=>x!==map),map]){
   await p.click('.maps [data-map="'+choice+'"]')
   assert.equal(await p.getAttribute('.maps [aria-pressed=true]','data-map'),choice)
   assert(await p.evaluate(view=>window.r===view&&document.querySelector('#loading').hidden,renderer))
   await monitors.get(p).scene()
   await monitors.get(p).standby(true)
  }
  await renderer.dispose()
  console.log('PASS map cards kept the same base, initial rigs and UI audio only')
 }
 if(!audioOnly)await shot('menu')
 if(cpu){
  const stats=await p.evaluate(()=>({saved:[localStorage.f07level,localStorage.f07auto],level:r.level,auto:r.auto,...r.stats}))
  assert.deepEqual(stats.saved,['2','0'])
  if(!baseline){
   assert(stats.base&&stats.software&&stats.lite&&stats.rescue&&stats.auto&&stats.level===0&&stats.scale<=.47)
   await p.click('#options')
   await p.waitForSelector('#settings[open] .deviceHint')
   await shot('software')
   await p.click('#done')
  }
 }
 if(process.argv.includes('--joints')||process.argv.includes('--crossings')){
  assert(local&&!train&&!school)
  await p.click('nav [data-page=field]')
  if(!baseline)await p.waitForFunction(()=>!r.stats.base&&document.querySelector('#loading').hidden,null,{timeout:150000})
  const cameras=[]
  if(process.argv.includes('--joints'))cameras.push(
   ['masonry',[-79.1,1.6,-13,.82,.175]],['lintel',[-48,6.4,-4,-1.28,.36]],['girder',[-14,15.85,-29,-1.14,.23]])
  if(process.argv.includes('--crossings'))cameras.push(
   ['substation',[-23,1.57,-43.493,-1.57,-.019]],['switchyard',[-115.382,1.57,-36.695,.28,-.019]],
   ['loading',[-32.91,1.57,23.39,-.75,-.019]],['freight',[-94.614,1.57,67.573,-1.73,-.019]])
  for(const [tag,pose] of cameras){
   await p.evaluate(async pose=>{
    for(const n of ['menu','bar','foot','shade'])document.getElementById(n).hidden=true
    const {views}=await import('/render.mjs')
    setView(views.push(pose)-1)
   },pose)
   await p.waitForTimeout(780)
   await shot(tag+(process.argv.includes('--before')?'-before':'-after'))
  }
  await p.evaluate(()=>{for(const n of ['menu','bar','foot','shade'])document.getElementById(n).hidden=false;setView(0)})
  await p.click('nav [data-page=home]')
 }
 if(capture||inspect){
  await p.click('nav [data-page=arsenal]')
  for(const [index,key] of [[1,'AR68'],[8,'TW2']]){
   await p.click('[data-item="'+index+'"]')
   await p.waitForTimeout(700);await shot(key)
  }
  if(capture){
  await p.click('nav [data-page=field]')
  if(!baseline)await p.waitForFunction(()=>!r.stats.base&&document.querySelector('#loading').hidden,null,{timeout:150000})
  for(const i of (train?[0,1,2,3,4]:school?[0,1,2,3,4,5,6]:[0,1,6,3,4,11])){
   await p.evaluate(v=>{for(const n of ['menu','bar','foot','shade'])document.getElementById(n).hidden=true;setView(v)},i)
   await p.waitForTimeout(550)
   await shot('view-'+i)
  }
  await p.evaluate(()=>{for(const n of ['menu','bar','foot','shade'])document.getElementById(n).hidden=false;setView(0)})
  }
  await p.click('nav [data-page=home]')
 }
 await p.fill('#name','CHECK')
 await p.click('#create')
 await p.click('#copy:enabled')
 assert(await p.evaluate(()=>new URL(invite).origin===location.origin&&/^#join=[A-F0-9]{6}$/.test(new URL(invite).hash)))
 if(!baseline)console.log('Room audio',await monitors.get(p).primed(map))
 await p.evaluate(async()=>{
  const sound=window.audioTest=await import('/sound.mjs')
  const {context,master}=sound.monitor()
  const meter=context.createAnalyser()
  master.connect(meter)
  const a=new Float32Array(meter.fftSize)
  const result=window.signal={peak:0,active:0,count:0,quiet:0,maxQuiet:0}
  setInterval(()=>{
   meter.getFloatTimeDomainData(a)
   let peak=0
   for(const x of a)peak=Math.max(peak,Math.abs(x))
   result.peak=Math.max(peak,result.peak)
   result.count++
   if(peak>1e-5){result.active++;result.quiet=0}
   else if(result.active>8)result.maxQuiet=Math.max(result.maxQuiet,++result.quiet)
  },120)
  sound.unlock().then(()=>window.audioLoaded=true)
 })
 await p.waitForFunction(()=>window.audioLoaded,null,{timeout:100000})
 if(!baseline){
  await p.waitForFunction(()=>{
   const s=audioTest.musicStatus()
   return s.base&&s.playing&&s.level>0&&s.position>.05
  },null,{timeout:30000})
 }
 let guest
 if(process.argv.includes('--pair')){
  if(!audioOnly){
   // Check two visible worlds on a common GPU. Never use these results for
   // performance claims, and keep both clients on the low preset.
   const free=JSON.parse(execFileSync(process.env.F07_PY||'python',['tools/reserve.py']))
   assert(level===0&&!peak&&!victory&&!slow&&free.disk>10&&free.physical>8&&free.commit>12)
  }
  const invite=await p.evaluate(()=>window.invite)
  guest=await newClient()
  await guest.goto(invite,{waitUntil:'commit',timeout:25000})
  await guest.waitForFunction(()=>window.ready,null,{timeout:120000})
  assert.equal(await guest.inputValue('#code'),new URL(invite).hash.slice(6))
  await guest.fill('#name','GUEST')
  await guest.click('#submit')
  await p.waitForSelector('.slot.live')
  await guest.waitForSelector('.slot.live')
  assert.equal(await guest.locator('.count b').textContent(),'2')
  assert.equal(await p.locator('.count b').textContent(),'2')
  if(!baseline)await monitors.get(guest).primed(map)
  console.log('PASS second isolated browser context joined through copied invite')
 }
 if(victory){
  const code=new URL(await p.evaluate(()=>window.invite)).hash.slice(6)
  assert.equal(code.startsWith('A'),school);assert.equal(code.startsWith('B'),train)
  for(let i=1;i<(train?2:school?4:12);i++){
   const seat=new WebSocket(origin.replace(/^http/,'ws')+(train?'/train':school?'/school':'/'),{origin})
   roomGuests.push(seat)
   await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('seat timeout')),8000)
    const send=msg=>seat.readyState===1&&seat.send(JSON.stringify(msg))
    seat.on('open',()=>send({type:'join',name:'QA'+i,code,wire:wireVersion}))
    seat.on('error',reject)
    seat.on('message',raw=>{
     const m=JSON.parse(raw)
     if(m.event==='joined'){clearTimeout(timeout);resolve()}
     if(m.event==='probe')send({type:'echo',n:m.n})
     if(m.event==='frame')send({type:'seen',round:m.round,at:m.time})
    })
   })
  }
  await p.waitForFunction(n=>document.querySelectorAll('.slot.live').length===n,roomGuests.length)
  if(!audioOnly)await shot('lobby')
 }
 // Explicit Recon and weapon previews are allowed to stream before a game.
 // Ordinary map selection and room entry must keep the shared base intact.
 if(!audioOnly&&!baseline){
  if(!capture&&!inspect&&!process.argv.includes('--joints')&&!process.argv.includes('--crossings'))await monitors.get(p).scene()
  if(guest)await monitors.get(guest).scene()
 }
 await p.click('#start')
 const loaded=new WeakMap()
 for(const page of guest?[p,guest]:[p]){
  await page.waitForSelector('#hud:visible',{timeout:150000})
  if(!audioOnly){
   loaded.set(page,await monitors.get(page).scene(map))
   console.log('Arena',map,loaded.get(page))
  }
 }
 await p.waitForTimeout(4600)
 if(!baseline)assert(await p.evaluate(()=>{const s=audioTest.musicStatus();return !s.base&&!s.playing}),'Score still active during combat')
 // After the movement checks we can be nose-to-wall. Check the world at
 // spawn instead, with the same visibility and contrast requirements.
 const checkSpawn=process.argv.includes('--feel')&&!audioOnly&&!process.argv.includes('--guide')
 if(checkSpawn)await shot('round')
 await p.keyboard.down('KeyW')
 if(process.argv.includes('--loot')){
  for(let i=0;i<27;i++){
   await p.waitForTimeout(115)
   // Only act on the first offer when it actually shows a firearm.
   if(await p.locator('#pickup .offer:first-child[data-gun] kbd').count())await p.keyboard.press('KeyF')
   if(await p.locator('#ammo b').count())break
  }
 }else await p.waitForTimeout(train?260:1100)
 await p.keyboard.up('KeyW')
 if(cpu){
  await p.waitForTimeout(4300)
  const measured=await p.evaluate(()=>({level:r.level,auto:r.auto,...r.stats}))
  console.log('SOFTWARE',JSON.stringify(measured))
  assert(measured.software&&measured.fps>0)
  if(!baseline)assert(measured.lite&&measured.rescue&&measured.auto&&measured.level===0&&measured.scale<=.45)
 }
 if(process.argv.includes('--loot')){
  try{await p.waitForSelector('#ammo b',{timeout:3000})}
  catch(error){await shot('pickup-failure');console.error('Last offer:',await p.textContent('#pickup'));throw error}
  await p.waitForTimeout(800)
  const rounds=Number(await p.textContent('#ammo b'))
  assert(rounds>0)
  await p.mouse.click(680,380,{delay:100})
  await p.waitForFunction(n=>Number(document.querySelector('#ammo b')?.textContent)<n,rounds,{timeout:4000})
  await p.keyboard.press('KeyR')
  await p.waitForFunction(n=>Number(document.querySelector('#ammo b')?.textContent)===n,rounds,{timeout:7500})
  console.log('PASS pickup, fire, reload',await p.textContent('#ammo .gun-name'),rounds)
 }
 if(process.argv.includes('--feel')){
  assert(local&&victory&&process.argv.includes('--loot'))
  async function walk(key){
   await p.keyboard.down(key)
   const data=await p.evaluate(async()=>{
    const start=performance.now(),c=r.cam
    let roll=0,travel=0,n=0,x=c.position.x,z=c.position.z
    while(performance.now()-start<720){
     await new Promise(requestAnimationFrame)
     roll=Math.max(roll,Math.abs(c.rotation.z))
     travel+=Math.hypot(c.position.x-x,c.position.z-z)
     x=c.position.x;z=c.position.z;n++
    }
    return {deg:roll*180/Math.PI,travel,n}
   })
   await p.keyboard.up(key)
   return data
  }
  const free=await walk('KeyS')
  await p.mouse.down({button:'right'})
  await p.waitForSelector('#cross.aim',{timeout:2000})
  await p.waitForTimeout(490)
  const ads=await walk('KeyW')
  await p.mouse.up({button:'right'})
  await p.waitForTimeout(360)
  await p.keyboard.press('F1')
  await p.waitForSelector('#settings[open] #bob')
  assert.equal(await p.inputValue('#bob'),'0.35')
  await shot('motion')
  await p.focus('#bob');await p.keyboard.press('Home')
  assert.equal(await p.evaluate(()=>localStorage.f07bob),'0')
  await p.click('#done')
  await p.waitForFunction(()=>document.pointerLockElement!=null)
  const off=await walk('KeyW')
  const cues=await p.evaluate(()=>audioTest.diagnostics().postureCues)
  console.log('FEEL',JSON.stringify({free,ads,off,cues}))
  assert(free.deg>.01&&free.deg<.17&&free.travel>.25)
  assert(ads.deg<.001&&off.deg===0&&ads.travel>.25&&off.travel>.25&&cues>0)
  console.log('PASS walking, ADS, feedback and zero bob')
 }
 if(process.argv.includes('--guide')){
  assert.match(await p.textContent('#message'),/楼层已封锁/)
  assert.match(await p.textContent('#pin'),/楼梯/)
  await shot('floor-guide')
 }else if(!audioOnly&&!checkSpawn)await shot('round')
 if(process.argv.includes('--resize')){
  assert(local&&!audioOnly&&!peak&&!guest)
  // Exercise the actual canvas and HUD across display changes. Check the
  // first fully sized frame and require visible 3D content, not just UI.
  for(const [width,height] of [[1152,768],[1520,720],[1366,768]]){
   await p.setViewportSize({width,height})
   await p.waitForFunction(([w,h])=>{
    const el=window.r.renderer.domElement
    return el.width===w&&el.height===h
   },[width,height],{timeout:4800})
   await shot('sweep')
  }
  console.log('PASS 3 viewport changes and visible world')
 }
 if(process.argv.includes('--kit')){
  assert(train&&victory)
  await p.mouse.down({button:'right'})
  await p.waitForSelector('#cross.aim',{timeout:2000})
  await p.waitForTimeout(400);await shot('optic')
  await p.mouse.up({button:'right'})
  await p.keyboard.press('KeyB')
  await p.waitForSelector('#backpack[open] .weaponView')
  assert(await p.locator('.weaponView i').count()>=2)
  await p.waitForTimeout(700);await shot('pack')
  await p.keyboard.press('KeyB')
  await p.keyboard.press('F1')
  await p.waitForSelector('#settings[open]')
  await p.click('#tab-controls')
  await p.waitForTimeout(330);await shot('controls')
  await p.click('#done')
  await p.waitForFunction(()=>document.pointerLockElement!=null)
  console.log('PASS ADS, attached parts in backpack, controls, return to live match')
 }
 if(slow){
  assert(local&&victory,'Isolated full scripted lobby required')
  await p.evaluate(()=>{window.slowFrame=true})
  await p.waitForFunction(()=>r.stats.rescue&&r.stats.scale<=.37&&r.stats.fps<=10,null,{timeout:13000})
  console.log('Induced slow frame cadence',await p.evaluate(()=>({...r.stats})))
  await shot('rescue')
  const released=Date.now()
  await p.evaluate(()=>{window.slowFrame=false})
  await p.waitForFunction(min=>!r.stats.rescue&&r.stats.scale>=min,[.67,.83,.99][level],{timeout:108000})
  console.log('Rescue to restored resolution ms',Date.now()-released)
  await shot('restored')
  assert(await p.isVisible('#hud'))
  console.log('PASS light path recovered',await p.evaluate(()=>r.stats.scale))
 }
 if(hall){
  const {hallTest}=await import('./hall-test.mjs')
  await hallTest(p,process.argv.includes('--breakdown'),shot)
 }else if(peak){
  console.log('Frame test',await p.evaluate(async()=>{
   const sample=[],r=window.r,begin=performance.now()
   // Rotate once around the actual local spawn. The QA hook changes the
   // camera only, never outgoing input, world state, timing or server AI.
   const original=r.draw,work=[]
   r.draw=(state,dt,t)=>{
    if(state.play)state={...state,yaw:state.yaw+(performance.now()-begin)*.00078539816}
    original(state,dt,t)
    work.push(r.stats.calls)
   }
   let last=begin
   while(last-begin<8000){
    const t=await new Promise(requestAnimationFrame)
    if(t>last)sample.push(t-last);last=t
   }
   r.draw=original
   sample.sort((a,b)=>a-b)
   if(r.renderer.backend.trackTimestamp&&r.stats.gpu&&r.renderer.backend.timestampQueryPool?.render)assertTiming(r.stats.ms)
    function assertTiming(ms){if(!(ms>0))throw Error('Missing supported WebGPU render measurement')}
    return {maxCalls:Math.max(...work),actual:Math.round(1000*sample.length/(last-begin)),p95:sample[Math.floor(.95*sample.length)],p99:sample[Math.floor(.99*sample.length)],...r.stats}
  }))
 }
 if(victory){
  if(!baseline){
   await p.evaluate(()=>{
    window.rightEvents=[]
    for(const kind of ['mousedown','mousemove','mouseup','contextmenu','auxclick']){
     window.addEventListener(kind,e=>{
      if(e.button>=2||e.buttons&2)rightEvents.push([kind,e.button,e.defaultPrevented])
     },true)
    }
   })
   await p.mouse.move(620,394)
   await p.mouse.down({button:'right'})
   await p.mouse.move(659,364,{steps:5})
  }
  for(const c of roomGuests)c.send(JSON.stringify({type:'leave'}))
  await p.waitForSelector('.champion',{timeout:10000})
  const count=await p.evaluate(()=>document.getAnimations().filter(a=>a.animationName?.startsWith('win')).length)
  assert(count>=1)
  if(!baseline){
   await p.mouse.move(742,415,{steps:3})
   await p.mouse.up({button:'right'})
   const flags=await p.evaluate(()=>{
    const el=document.querySelector('.matchBanner')
    for(const [type,button] of [['contextmenu',2],['mousedown',3],['mouseup',3],['auxclick',3],['mousedown',4],['mouseup',4],['auxclick',4]]){
     if(el.dispatchEvent(new MouseEvent(type,{button,cancelable:true,bubbles:true})))throw Error('unguarded '+type)
    }
    return rightEvents
   })
   assert.ok(flags.some(([type,button])=>type==='mouseup'&&button===2))
   assert.ok(flags.length>9&&flags.every(([, ,blocked])=>blocked),JSON.stringify(flags))
   console.log('PASS right drag across victory and browser side buttons',flags.length)
  }
  await p.waitForTimeout(1450);await shot('victory')
  if(!baseline)assert(await p.evaluate(()=>audioTest.musicStatus().victory&&audioTest.diagnostics().victories===1),'Victory score did not start once')
  await p.click('#again');await p.waitForSelector('#start')
  if(!baseline)await p.waitForFunction(()=>{const s=audioTest.musicStatus();return s.base&&s.playing&&!s.victory},null,{timeout:10000})
  console.log('PASS victory',count,'animations and rematch')
 }
 if(process.argv.includes('--defeat')){
  assert(!victory&&!guest)
  try{await p.waitForSelector('body[data-shot=replay] #lastFrame',{timeout:105000})
  // Recreate a fullscreen exit during a third person shot. Both
  // compositors bind the hands target even though the gun is hidden.
  if(local&&!peak){await p.setViewportSize({width:1312,height:738});await p.waitForTimeout(140);await p.setViewportSize({width:1366,height:768})}
  await p.waitForTimeout(790);await shot('replay')
  await p.waitForTimeout(1050);await shot('fall')
  await p.waitForFunction(()=>document.body.dataset.shot!=='replay'&&[...document.querySelectorAll('#duelCard,.defeat')].some(e=>e.textContent.includes('YOU LOSE')),null,{timeout:6100})
  await p.waitForTimeout(620);await shot('defeat')
  if(!baseline)assert(await p.evaluate(()=>!audioTest.musicStatus().victory&&audioTest.diagnostics().victories===0),'Unexpected victory cue on defeat')
  }catch(error){
   console.log('Replay failure',errors.slice(-5),await p.evaluate(()=>[document.body.dataset.shot,document.body.dataset.page,document.querySelector('#menu').textContent.slice(0,112),document.querySelector('#duelCard').textContent]))
   await shot('replay-failure')
   throw error
  }
  console.log('PASS actual elimination, 0.44x replay and defeat')
 }
 const rounds=Number(process.argv.find(arg=>arg.startsWith('--rounds='))?.split('=')[1]||0)
 if(rounds){
  assert(local&&!guest&&!audioOnly&&!victory&&!peak&&rounds<=5&&Number.isInteger(rounds))
  const {playThrough}=await import('./play-through.mjs')
  await playThrough(p,rounds,train?'train':school?'school':'foundry',shot,errors)
 }
 const audio=await p.evaluate(()=>({signal,expected:audioTest.audioCount,...audioTest.diagnostics()}))
 console.log('Audio',audio,'errors',errors)
 assert(audio.loops>0&&audio.signal.active>8&&audio.state==='running')
 const audioFiles=await monitors.get(p).audio(map,audio.expected)
 assert.equal(audio.loads,audioFiles.wav)
 if(!audioOnly){
  const assets=await p.evaluate(()=>{
   const all=performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.startsWith('/assets/'))
   const tagged=all.filter(e=>/\?v=[a-f0-9]{16}$/.test(e.name))
   const count=ext=>new Set(tagged.filter(e=>e.name.includes(ext)).map(e=>e.name)).size
   return {tagged:tagged.length,glb:count('.glb'),wav:count('.wav'),compact:count('/compact/'),
    bytes:all.reduce((n,e)=>n+e.transferSize,0),retry:all.filter(e=>/retry|undefined/.test(e.name)).length}
  })
  console.log('Assets',assets)
  assert.equal(assets.glb,loaded.get(p).glb)
  assert.equal(assets.wav,audioFiles.wav)
  assert.equal(assets.compact>0,cpu&&!baseline||level===0||level===1&&!info.webgpu);assert.equal(assets.retry,0)
 }
 assert.equal(audio.interruptions,0)
 assert.deepEqual(audio.failed,[])
 if(guest){
  if(!audioOnly){
   await guest.keyboard.down('KeyD');await guest.waitForTimeout(520);await guest.keyboard.up('KeyD')
   await shot('guest',guest)
   for(const page of [p,guest]){
    const stats=await page.evaluate(()=>({calls:r.stats.calls,triangles:r.stats.triangles,glbs:new Set(performance.getEntriesByType('resource').filter(e=>e.name.includes('.glb?')).map(e=>e.name)).size}))
    console.log('Pair scene',stats)
    const {glb}=await monitors.get(page).scene(map)
    assert(stats.calls>0&&stats.triangles>5000)
    assert.equal(stats.glbs,glb)
   }
  }
  await guest.evaluate(async()=>{await (await import('/sound.mjs')).unlock()})
  const g=await guest.evaluate(async()=> (await import('/sound.mjs')).diagnostics())
  assert.equal(g.loads,(await monitors.get(guest).audio(map,audio.expected)).wav)
  assert.equal(g.interruptions,0)
  assert.deepEqual(g.failed,[])
  console.log('PASS guest in-match HUD and audio',g.loads)
 }
 assert.deepEqual(errors,[])
 console.log('PASS',prefix,audioOnly?'audio and UI only':'full browser','invite, audio and in-match HUD')
}finally{
 for(const c of roomGuests)c.close()
 await b?.close()
 local?.stop()
}
