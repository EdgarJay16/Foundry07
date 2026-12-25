// Real isolated renderer + room. Inputs go only to Playwright's virtual document.
const budget=require('./budget.cjs')
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events')
const fs=require('node:fs'),assert=require('node:assert/strict')
const panels=process.argv[1].endsWith('panel.cjs')
const tag=process.argv[2],mode=process.argv[3]||'flight',port=17800+Math.floor(Math.random()*400)
assert(/^[\w-]+$/.test(tag))
const hd=process.argv.includes('--hd')
const base='review/polish/'+tag,fixture=mode==='range',bench=mode==='measure'
const log=obj=>{console.log(JSON.stringify(obj));fs.appendFileSync(base+'.jsonl',JSON.stringify({...obj,at:new Date().toISOString()})+'\n')}
async function main(){
 let b,server,guests=[],errors=[],messages=[]
 try{
  await budget.startMonitor()
  server=spawn(process.execPath,[fixture?'tools/range.mjs':'server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',F07_TEST_SPEED:'1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
  await once(server.stdout,'data')
  b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling',panels?'--disable-gpu':'--enable-gpu','--disable-renderer-backgrounding','--disable-gpu-shader-disk-cache','--no-first-run','--disable-extensions','--mute-audio']}))
  const page=await b.newPage({viewport:hd?{width:1920,height:1080}:{width:1280,height:720}})
  if(!hd&&process.argv.includes('--paced')){
   log({limited:true,reason:'low-impact visual review'})
   await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>setTimeout(()=>raf(fn),22)
   })
  }
  page.on('pageerror',e=>errors.push(e.stack?.slice(0,480)))
  page.on('console',m=>{
   if(m.type()==='error')errors.push(m.text().slice(0,270))
   if(m.type()==='warning'&&messages.length<8)messages.push(m.text().slice(0,165))
  })
  await page.addInitScript(({en,level})=>{
   localStorage.f07lang=en?'en':'zh';localStorage.f07level=level;localStorage.f07auto='0'
   let captured=null
   Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
   const signal=el=>{captured=el;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){signal(this)}
   document.exitPointerLock=()=>signal(null)
   const Channel=window.WebSocket
   window.WebSocket=class extends Channel{
    constructor(...args){
     super(...args);window.pipe=this
     this.addEventListener('message',e=>{
      const msg=JSON.parse(e.data)
      const m=msg.event==='frame'?window.readTestFrame(msg):msg
      if(m.event==='joined')window.seat=m
      if(m.event==='state'){window.s=m;window.p=m.players[m.id]}
     })
    }
   }
  },{en:!!process.env.EN,level:process.env.LEVEL||'2'})
  const url='http://127.0.0.1:'+port
  if(fixture){
   // Static fixture rows use the same indices on the referee and each client.
   // They are never exported in the game.
   const extra=fs.readFileSync('tools/yard.mjs','utf8').split('\n')
    .filter(l=>/^(?:export const (?:station|bench)|const (?:spawns|west))=/.test(l))
    .map(l=>l.replace(/\bspawns\b/g,'laneSpawns').replace('anchors.map','spawns.map')).join('\n')
   await page.route('**/world.mjs',route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync('public/world.mjs','utf8')+'\n'+extra}))
  }
  const boundaryStudy=bench&&process.argv.includes('--front')
  if(boundaryStudy){
   // Bind the previous material only in the inspection page. Both takes
   // use the same camera, renderer and fixed instant in the wind field.
   await page.route('**/render.mjs',route=>{
    const src=fs.readFileSync('public/render.mjs','utf8')
     .replace('const fronts=textures[23]',`const classic=boundary.material.clone(),updated=boundary.material
      classic.opacityNode=float(.18).add(sin(uv().y.mul(176).add(clock.mul(1.3))).mul(.06)).add(smoothstep(.42,.5,uv().y).oneMinus().mul(.3))
      const fronts=textures[23]`)
     .replace('boundary.visible=!!(play&&zone?.r)',`if(window.frontProbe){
        zone=frontProbe.circle
        clock.value=9.35
        boundary.material=frontProbe.legacy?classic:updated
       }
       boundary.visible=!!(zone?.r)`)
    return route.fulfill({contentType:'text/javascript',body:src.replace('if(boundary.visible)ringXZ','if(boundary.visible&&!window.frontProbe?.legacy)ringXZ')})
   })
  }
  if(bench&&process.argv.includes('--before')){
   // Recover the previous yanfa revision directly into the isolated page.
   // No worktree switch or checkout. Use the same angle and lens as the repair.
   await page.route(/\/(?:[a-z]+\.mjs|design\.css|assets\/yard\.png)$/,async route=>{
    const f=new URL(route.request().url()).pathname
    const img=f.endsWith('.png')
    let bytes=require('node:child_process').execFileSync('git',['show','e3f4d07:public'+f],{windowsHide:true,maxBuffer:16000000})
    if(f==='/render.mjs')bytes=Buffer.from(bytes.toString().replace('window.setView=',"views[11]=[44.8,1.57,.25,4.0841,-.195];window.setView=").replace('look(cam,a,b);cam.fov=59',"look(cam,a,b);cam.fov=params.get('view')==='11'?68:59"))
    return route.fulfill({body:bytes,contentType:img?'image/png':f.endsWith('.css')?'text/css':'text/javascript'})
   })
  }
  if(panels){
   await page.route('**/base-stage.mjs',r=>r.fulfill({contentType:'text/javascript',body:"export async function createBaseStage(){return {activate(){},suspend(){},draw(){},stats:{panelTest:true,base:true},level:1}}"}))
   await page.route('**/render.mjs',r=>r.fulfill({contentType:'text/javascript',body:"window.setView=()=>{};export async function createRenderer(){return {draw(){},shot(){},muzzle(){},footing(){return 'stone'},stats:{panelTest:true},level:1}}"}))
  }
  if(panels||process.argv.includes('--silent')){
   log({audio:false})
   await page.route('**/sound.mjs',r=>r.fulfill({contentType:'text/javascript',body:"export const unlock=async()=>{},play=()=>{},baseAudio=play,musicVolume=play,primeField=unlock,balance=play,volume=play,listen=play,step=play,nearMiss=play,confirmedHit=play,postureSound=play"}))
  }
  await page.goto(url+'/?test'+(process.env.GL?'&gl':'')+(bench?'&clean':''))
  if(!process.argv.includes('--before'))await page.evaluate(async()=>{window.readTestFrame=(await import('/wire.mjs')).decoder()})
  const wait=(fn,timeout=25000)=>page.waitForFunction(fn,null,{timeout})
  const sleep=n=>page.waitForTimeout(n)
  const capture=async(name,n=320)=>{
   await sleep(n);await page.screenshot({path:base+'-'+name+'.jpg',quality:93,timeout:18000})
   log({name,...await page.evaluate(()=>({...r.stats,phase:window.s?.phase,drop:window.p?.drop?.stage,weapon:window.p?.weapon}))})
  }
  await wait(()=>window.ready||!document.getElementById('recover').hidden,52000)
  if(!await page.evaluate(()=>!!window.ready))throw Error('Load failure '+await page.locator('#recover').textContent())
  log({mode,adapter:panels?null:await page.evaluate(async()=>{const a=await navigator.gpu?.requestAdapter();return [a?.info?.vendor,a?.info?.architecture]}),gpu:await page.evaluate(()=>r.stats.gpu)})
  if(boundaryStudy){
   for(const [v,dist,circle] of [[0,'distant',{x:27,z:88,r:113}],[1,'close',{x:-20,z:91,r:6.4}],[2,'hall',{x:-35,z:21,r:12.5}],[4,'bridge',{x:-22,z:-37,r:16}]]){
    for(const legacy of [true,false]){
     await page.evaluate(([id,c,old])=>{window.frontProbe={circle:c,legacy:old};setView(id)},[v,circle,legacy])
     await capture(dist+(legacy?'-old':'-new'),1250)
    }
   }
  }else if(bench){
   for(const i of process.argv.includes('--before')?[11,2]:process.argv.includes('--new')?[7,8,9,10,11,2]:[0,1,2,3,4,5,6]){
    await page.evaluate(i=>setView(i),i)
    await capture('view'+i,1630)
   }
  }else{
   await capture('home',1700)
   if(await page.locator('#operations').count()){
    await page.click('nav [data-page=field]');await capture('recon',530)
    await page.keyboard.press('ArrowRight');await capture('hall',480)
    await page.click('nav [data-page=arsenal]');await capture('armory',540)
    await page.keyboard.press('ArrowRight')
    for(const [j,label] of [[3,'bolt'],[4,'lmg'],[5,'pdw'],[7,'sidearm'],[8,'blade']]){
     await page.click('[data-item="'+j+'"]');await capture(label,430)
    }
    const turntable=page.locator('[aria-valuenow]').first()
    if(await turntable.count()){
     const rect=await turntable.boundingBox()
     if(rect&&rect.width>120){
      const x=rect.x+rect.width*.5,y=rect.y+rect.height*.5
      await page.mouse.move(x,y);await page.mouse.down()
      await page.mouse.move(x+86,y-21,{steps:13});await page.mouse.up()
      assert(+await turntable.getAttribute('aria-valuenow')>0)
      await capture('rotate',295)
      await page.mouse.dblclick(x,y)
      assert.equal(await turntable.getAttribute('aria-valuenow'),'0')
     }
    }
    await page.click('nav [data-page=customize]');await capture('dresser',710)
    await page.click('#fitPanel [data-kit="1"]')
    await page.click('[data-view-fit="2"]')
    await capture('portrait',730)
    if(process.argv.includes('--trade')){
     await page.click('[data-fit="1"][data-value="3"]')
     await page.click('[data-fit-tab="1"]');await page.click('[data-fit="6"][data-value="2"]')
     await capture('headKit',610)
     await page.click('[data-fit-tab="2"]')
     for(let i=0;i<3;i++){
      const el=page.locator('[data-shape="'+i+'"]');await el.focus()
      await el.press(i===1?'Home':'End')
     }
     await capture('shape',620)
     await page.click('[data-view-fit="0"]');await capture('full',920)
    }
    await page.click('#fitSave')
    await wait(()=>document.querySelector('#create')&&!!localStorage.f07look)
    await capture('saved',580)
    await page.click('#lang');await capture('language',420)
    await page.click('#lang')
   }
   await page.click('#join');await capture('join')
   if(await page.locator('#operations').count()){
    await page.fill('#code','A1BZ23');assert.equal(await page.inputValue('#code'),'A1B23')
    assert(await page.locator('#submit').isDisabled())
   }
   await page.click('#back');await page.click('#create')
   await wait(()=>window.s?.phase==='lobby')
   if(fixture){
    const code=await page.evaluate(()=>seat.code)
    for(let i=0;i<5;i++){
     let ws=new WebSocket('ws://127.0.0.1:'+port)
     ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.event==='probe')ws.send(JSON.stringify({type:'echo',n:o.n}))}
     await once(ws,'open');guests.push(ws);ws.send(JSON.stringify({type:'join',code,name:['PINE','WOLF','SHORE','ECHO','IRON'][i]}))
    }
    await wait(()=>s.players.length===6)
   }
   const airborne=!fixture&&(mode==='flight'||process.argv.includes('--air'))
   await page.click('[data-entry="'+(airborne?'air':'ground')+'"]')
   await capture('lobby',590)
   if(process.argv.includes('--patrol'))await require('./patrol.cjs').preload(page)
   await page.click('#start');await wait(()=>window.s?.phase==='play')
   if(airborne){
    await capture('flight',1560);await page.keyboard.press('Space')
    await wait(()=>p.drop?.stage===2)
    await page.keyboard.press('Space')
    await wait(()=>p.drop?.stage===3)
    await capture('glide',420)
   }
   if(!fixture&&!airborne)assert(await page.evaluate(()=>!p.drop&&p.y===0))
   assert(await page.evaluate(()=>p.look===localStorage.f07look))
   await wait(()=>p.hp&&!p.drop&&s.time>0)
   assert(await page.evaluate(()=>p.weapon===3&&s.ammo.every(v=>!v)))
   await capture('knife',710)
   if(process.argv.includes('--controls')){
    await require('./control-check.cjs')(page,log,capture,wait,sleep)
    assert.deepEqual(errors,[])
    log({test:'combat controls',pass:true,errors:0,notices:messages.length})
    return
   }
   await page.keyboard.down('v');await page.keyboard.press('ArrowRight')
   await wait(()=>!document.querySelector('#wheel').hidden)
   await capture('wheel');await page.keyboard.up('v')
   await page.keyboard.press('b');await wait(()=>document.querySelector('#backpack').open)
   await capture('bag')
   await page.keyboard.press('b')
   if(fixture){
    const grab=async t=>page.evaluate(async t=>{
     const {loot}=await import('/world.mjs')
     const i=loot.findIndex(o=>o.t===t&&Math.hypot(p.x-o.x,p.z-o.z)<2.8)
     pipe.send(JSON.stringify({type:'take',i:i<0&&t===17?loot.length+2:i}))
    },t)
    if(process.argv.includes('--trade')){
     await require('./swap.cjs')(page,capture,wait,sleep)
     assert(!errors.length)
     log({pass:true,trade:true,errors:0,notices:messages.length})
     return
    }
    await grab(17);await wait(()=>s.repairs===1)
    await page.keyboard.down('v');await page.keyboard.press('4');await capture('repair')
    await page.keyboard.up('v');await wait(()=>p.use==='repair');await capture('repairing',770)
    await wait(()=>p.armor===75&&!s.repairs,6500)
    await page.keyboard.down('w');await wait(()=>p.z<82.52,6200);await page.keyboard.up('w');await sleep(450)
    for(let t of [8,11,6]){await grab(t);await sleep(210)}
    await wait(()=>p.weapon===4&&s.bag.length===2,3100)
    await capture('base',410)
    await page.keyboard.press('b');await capture('equipment',400)
    for(let id of [8,11]){
     if(id===8&&await page.locator('[data-part="8"]').count()){
      await page.hover('[data-part="8"]')
      await capture('compare',220)
      await page.dragAndDrop('[data-part="8"] .partName','[data-mount="0"]')
     }else await page.click('[data-act=fit][data-index="'+id+'"]')
     await sleep(490)
    }
    await wait(()=>p.bits===9)
    await capture('fitted')
    if(await page.locator('.gearAdvice').count()){
     await page.click('[data-act=weapon]')
     assert(await page.locator('[data-act=weapon]').evaluate(b=>b.classList.contains('armed')))
     await page.click('[data-act=remove][data-index="8"]')
     await wait(()=>p.bits===8);await sleep(330)
     await page.click('[data-act=fit][data-index="8"]')
     await wait(()=>p.bits===9);await sleep(300)
    }
    await page.keyboard.press('b')
    await page.mouse.down({button:'right'});await capture('ads',650)
    await page.mouse.down();await sleep(360);await page.mouse.up()
    await page.mouse.up({button:'right'});await wait(()=>s.report.shots>=1)
    await page.keyboard.press('r');await capture('reload',650)
    await wait(()=>p.load===0)
    await page.evaluate(()=>pipe.close())
    await wait(()=>pipe.readyState===1&&p.bits===9&&p.armor===75)
    await capture('restored',630)
    if(hd){
     // Fixed route with repeated sweeps across the railyard. Do not take
     // screenshots or sample via the DevTools protocol during measurement.
     const result=await page.evaluate(async()=>{
      const key=(name,down)=>document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:name}))
      const collect=async(ms,active)=>{
       const frames=[],gpu=[],draw=[],tris=[]
       let begin,last,side
       await new Promise(resolve=>requestAnimationFrame(function sample(t){
        if(!begin)begin=t
        if(last&&t>last){frames.push(t-last);gpu.push(r.stats.ms);draw.push(r.stats.calls);tris.push(r.stats.triangles)}
        if(active){
         const sec=(t-begin)*.001,n=Math.sin(sec*1.7)>0?'KeyA':'KeyD'
         if(side!==n){if(side)key(side,false);key(n,true);side=n}
         const dx=Math.round(Math.cos(sec*1.26)*.57*(t-(last||t)))
         document.dispatchEvent(new MouseEvent('mousemove',{movementX:dx,movementY:0}))
        }
        last=t
        if(t-begin<ms)requestAnimationFrame(sample);else resolve()
       }))
       if(side)key(side,false)
       const percentile=(a,v)=>a.sort((a,b)=>a-b)[Math.floor(a.length*v)]
       const delta=last-begin
       return {ms:Math.round(delta),frames:frames.length,avgFPS:+(1000*frames.length/delta).toFixed(1),median:percentile(frames,.5),p95:percentile(frames,.95),p99:percentile(frames,.99),over33:frames.filter(f=>f>33.4).length,medianGpu:percentile(gpu,.5),calls:percentile(draw,.5),triangles:percentile(tris,.5)}
      }
      return {test:'frame-pacing',size:[innerWidth,innerHeight],renderer:r.stats.gpu?'WebGPU':'WebGL',quality:r.level,scale:r.stats.scale,stationary:await collect(9000,false),moving:await collect(24000,true)}
     })
     log(result);await capture('sweep',410)
    }
   }
   if(mode==='match'){
    if(process.argv.includes('--patrol'))await require('./patrol.cjs').play(page,log,capture)
    await wait(()=>s.phase==='end',470000);await capture('result',900)
    await page.click('#again');await wait(()=>s.phase==='lobby')
    await capture('rematch',400)
   }
  }
  assert(!errors.length)
  log({pass:true,errors:0,notices:messages.length})
 }finally{
  if(errors.length||messages.length)log({errors:errors.slice(0,3),messages})
  for(let g of guests)g.close()
  await b?.close();server?.kill();budget.stopMonitor()
 }
}
main().catch(e=>{budget.stopMonitor();console.error(e);process.exitCode=1})
