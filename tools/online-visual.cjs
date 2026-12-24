// Real live page, renderer, sound and room. All inputs remain inside a
// disposable headless profile. Observe player movement from a second peer.
const assert=require('node:assert/strict'),fs=require('node:fs')
const {open}=require('./online-guard.cjs')
const tag=process.argv[2]
assert(/^web[a-z0-9_-]+$/.test(tag))
const gl=process.argv.includes('--gl'),high=process.argv.includes('--high')
const profile=process.argv.includes('--profile')
const base='review/polish/'+tag
function log(o){
 const line=JSON.stringify({...o,at:new Date().toISOString()})
 fs.appendFileSync(base+'.jsonl',line+'\n');console.log(line)
}
async function main(){
 const {website}=await import('../public/friends.mjs'),browser=await open(true)
 const faults=[],warnings=new Set()
 try{
  const page=await browser.newPage({viewport:high?{width:1920,height:1080}:{width:1280,height:720}})
  page.on('pageerror',e=>{faults.push(e.message.split('://')[0].slice(0,150));log({exception:e.name,message:faults.at(-1)})})
  page.on('console',m=>{
   const text=m.text().replace(/https?:\/\/[^ ]+/g,'[site]').slice(0,185)
   if(m.type()==='error'){faults.push(text);log({error:text})}
   if(m.type()==='warning'&&!warnings.has(text)&&warnings.size<6){warnings.add(text);log({warning:text})}
  })
  page.on('response',r=>{if(r.status()>=400)log({status:r.status(),path:new URL(r.url()).pathname.slice(0,65)})})
  await page.addInitScript(level=>{
   localStorage.f07level=level;localStorage.f07auto='0'
   localStorage.f07entry='ground'
   // No OS pointer capture or access to the user's actual clipboard.
   let pointer=null
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.link=value}})
   Object.defineProperty(document,'pointerLockElement',{get:()=>pointer})
   const capture=el=>{pointer=el;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){capture(this)}
   document.exitPointerLock=()=>capture(null)
   // Limit GPU duty cycle on the shared workstation. Not a frame-rate benchmark.
   const raf=window.requestAnimationFrame.bind(window)
   window.requestAnimationFrame=fn=>window.sampling?raf(fn):setTimeout(()=>raf(fn),44)
  },high?'2':'0')
  const res=await page.goto(website+(gl?'/?gl':'/'),{waitUntil:'commit',timeout:50000})
  assert.equal(res.status(),200)
  const shot=async(key,delay=440)=>{
   await page.waitForTimeout(delay)
   const stats=await page.evaluate(()=>({...window.r?.stats,page:document.body.dataset.page,
    level:window.r?.level,position:window.r?.cam.position.toArray().map(x=>+x.toFixed(2))}))
   await page.screenshot({path:base+'-'+key+'.jpg',quality:93,timeout:15000})
   log({key,...stats})
  }
  const wait=(fn,timeout=15000)=>page.waitForFunction(fn,null,{timeout})
  const start=Date.now()
  for(let i=0;i<36;i++){
   if(await page.evaluate(()=>!!window.ready))break
   if(i%2===0)log({loading:await page.evaluate(()=>document.querySelector('output')?.textContent+' '+document.querySelector('#loadStep')?.textContent)})
   await page.waitForTimeout(5000)
  }
  await wait(()=>window.ready)
  log({startedMs:Date.now()-start,accelerated:await page.evaluate(()=>r.stats.gpu),paced:true})
  await shot('home')
  await page.locator('button[data-page="field"]').click()
  for(const key of ['yard','hall','towers','tunnel','port','refinery']){
   if(key!=='yard')await page.keyboard.press('ArrowRight')
   await shot(key,680)
  }
  await page.locator('button[data-page="customize"]').click()
  await shot('operator',760)
  await page.locator('button[data-page="arsenal"]').click()
  await shot('armory',850)
  await page.locator('button[data-page="home"]').click()
  await page.fill('#name','HARBOR')
  await page.click('#create')
  await wait(()=>document.querySelector('#copy:enabled'),36000)
  await page.click('#copy')
  await page.evaluate(async()=>{
   const ticket=new URL(window.link)
   if(ticket.origin!==location.origin||!/^#join=[A-F0-9]{6}$/.test(ticket.hash))throw Error('Bad URL')
   const sound=window.mix=await import('/sound.js')
   await sound.unlock()
   const {master,context}=sound.monitor()
   const analyser=context.createAnalyser()
   master.connect(analyser)
   const block=new Float32Array(analyser.fftSize)
   window.meter={samples:0,peak:0,nonSilent:0}
   setInterval(()=>{
    analyser.getFloatTimeDomainData(block)
    let peak=0
    for(const v of block)peak=Math.max(peak,Math.abs(v))
    meter.samples++;meter.peak=Math.max(meter.peak,peak);if(peak>0.00001)meter.nonSilent++
   },100)
   const frame=document.createElement('iframe')
   frame.hidden=true;document.body.append(frame)
   frame.contentDocument.body.append(Object.assign(frame.contentDocument.createElement('div'),{id:'connection'}))
   const script=frame.contentDocument.createElement('script')
   const loaded=new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=reject})
   script.src='/vendor/peerjs.min.js';frame.contentDocument.head.append(script)
   await loaded
   const js=frame.contentDocument.createElement('script')
   js.type='module'
   js.textContent=`import {openRoom} from '/portable.js'
    import {decoder,wireVersion} from '/wire.js'
    const code='${ticket.hash.slice(6)}',read=decoder()
    const link=window.link=openRoom({type:'join',code},()=>{},(a,b)=>b)
    const send=m=>link.send(JSON.stringify(m))
    link.onopen=()=>send({type:'join',wire:wireVersion,name:'BRAVO',code})
    link.onmessage=e=>{
     const p=read(JSON.parse(e.data))
     if(p.event==='probe')send({type:'echo',n:p.n})
     if(p.event==='state'){parent.state=p;parent.p=p.players[0]}
     if(p.event==='shot'&&p.id===0)parent.shots=(parent.shots||0)+1
    }`
   frame.contentDocument.body.append(js)
  })
  await wait(()=>window.state?.players.length===2,35000)
  await shot('lobby')
  await page.click('#start')
  await wait(()=>state.phase==='play'&&state.time>.12&&p.hp>0,20000)
  assert.equal(await page.evaluate(()=>p.weapon),3)
  await shot('landing')
  await page.keyboard.down('w')
  try{
   for(let i=0;i<25;i++){
    await page.waitForTimeout(120)
    if(await page.evaluate(()=>p.weapon!==3||!p.hp))break
    await page.keyboard.press('f')
   }
  }finally{await page.keyboard.up('w')}
  await page.waitForTimeout(550)
  const actor=await page.evaluate(()=>({hp:p.hp,slot:p.weapon,humans:state.players.filter(q=>!q.bot).length,
   rounds:p.rounds,captured:!!document.pointerLockElement}))
  log({actor})
  await shot('field')
  log({oldHint:await page.evaluate(()=>document.querySelector('#message')?.textContent.includes('仅携带战术刀')&&p.weapon!==3)})
  if(actor.slot!==3&&actor.hp){
   await page.mouse.down({button:'right'})
   await shot('aim',660)
   await page.mouse.down()
   await page.waitForTimeout(330)
   await page.mouse.up()
   await page.mouse.up({button:'right'})
   await page.waitForTimeout(155)
   await page.keyboard.press('r')
   await shot('reload',640)
   log({combat:await page.evaluate(()=>({shots:window.shots||0,rounds:p.rounds,reloading:p.load>0}))})
  }
  await page.keyboard.press('b')
  await shot('bag')
  const art=()=>page.evaluate(()=>{
   const el=document.querySelector('#backpack .bagRack .preview')
   const res=performance.getEntriesByType('resource').find(e=>e.name.endsWith('/rack.png'))
   return {sheetLoaded:!!res,elapsedMs:Math.round(res?.duration||0),width:el?.clientWidth,height:el?.clientHeight,
     css:el?getComputedStyle(el).backgroundImage.includes('rack.png'):false}
  })
  log({firstBag:await art()})
  await page.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/rack.png')),null,{timeout:10000}).catch(()=>{})
  await shot('inventory',330)
  log({settledBag:await art()})
  await page.keyboard.press('b')
  await page.waitForTimeout(300)
  await page.keyboard.down('v')
  await shot('wheel')
  await page.keyboard.up('v')
  if(profile){
   // Restore normal browser timing for one stationary first-person sample.
   const readings=await page.evaluate(async()=>{
    const intervals=[],stats=[]
    window.sampling=true
    const next=()=>new Promise(requestAnimationFrame)
    try{
     for(let i=0;i<48;i++)await next()
     const start=await next()
     let last=start
     while(last-start<8500&&p.hp>0){
      const t=await next()
      if(t>last)intervals.push(t-last)
      if(!stats.length||t-start-stats.at(-1).at>1000)stats.push({at:Math.round(t-start),...r.stats})
      last=t
     }
     const sec=(last-start)/1000
     const values=intervals.sort((a,b)=>a-b)
     const quantile=x=>+(values[Math.floor(values.length*x)]||0).toFixed(2)
     return {sec,frames:values.length,fps:+(values.length/sec).toFixed(2),medianMs:quantile(.5),p95Ms:quantile(.95),
      p99Ms:quantile(.99),over33:values.filter(t=>t>33.5).length,stats}
    }finally{window.sampling=false}
   })
   log({readings})
   assert(readings.sec>=8)
  }
  const end=await page.evaluate(()=>({sound:mix.diagnostics(),meter,shots:window.shots||0,online:state.players.filter(q=>!q.bot&&q.online).length}))
  log({...end,errors:faults.length})
  assert.equal(end.sound.loads,121)
  assert.equal(end.sound.loops,6)
  assert.equal(end.online,2)
  assert(end.shots>0,'The guest did not see the owner fire')
  assert(end.meter.peak>0&&end.meter.nonSilent>0)
  assert.equal(faults.length,0)
  assert.notEqual(actor.slot,3)
  log({test:'live renderer, mixer, movement, pickup and second peer',pass:true})
 }finally{await browser.close()}
}
main().catch(e=>{log({failed:true,error:e.message.split('://')[0].slice(0,230)});process.exitCode=1})
