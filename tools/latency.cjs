// Simulate ordered one-way queues, in both directions. Never change the server clock.
const assert=require('node:assert/strict')
const fs=require('node:fs')
exports.setup=async t=>{
 await t.addInitScript(ms=>{
  window.feed=[]
  window.probe=(type,data={})=>feed.push({type,t:performance.now(),...data})
  const defer=()=>{
   const q=[]
   function pump(){
    while(q.length&&q[0].at<=performance.now()+.35)q.shift().fn()
    if(q.length)setTimeout(pump,Math.max(1,q[0].at-performance.now()))
   }
   return fn=>{
    const now=performance.now(),jitter=Math.sin(now*.017)*Math.min(ms*.37,16)
    q.push({fn,at:now+ms/2+jitter})
    if(q.length===1)pump()
   }
  }
  const up=defer(),down=defer()
  const WS=WebSocket
  window.WebSocket=class extends WS {
   set onmessage(callback){
    this.addEventListener('message',e=>down(()=>{
     let m=JSON.parse(e.data)
     if(m.event==='frame')m=readTestFrame(m)
     if(m.event==='state'){
      window.inventory=m
      probe('state',{seq:m.seq,shots:m.report?.shots,cd:m.cd})
     }
     if(m.event==='shot'&&m.id===inventory.id)probe('confirmed',{seq:m.seq,i:m.i,serial:m.serial})
     callback(e)
    }))
   }
   send(text){
    let m=JSON.parse(text)
    if(m.type==='input'&&m.fire)probe('trigger',{seq:m.seq})
    up(()=>{if(this.readyState===1)super.send(text)})
   }
  }
 },Number(process.env.LAG))
 await t.route('**/game.mjs*',async route=>{
  const res=await route.fetch()
  const body=(await res.text()).replace(/function localShot\(([^)]*\)?[^)]*)\)\{/,'$&probe("feedback",{i});')
  assert(body.includes('probe("feedback"'))
  await route.fulfill({response:res,body})
 })
}
exports.play=async(t,shot)=>{
 await t.evaluate(async()=>{window.readTestFrame=(await import('/wire.mjs')).decoder()})
 await t.evaluate(()=>{
  const fn=r.muzzle?'muzzle':'shot',old=r[fn]
  r[fn]=(...a)=>{if(fn==='muzzle'||a[1])probe('muzzle');return old(...a)}
 })
 await t.click('#create');await t.waitForSelector('#start');await t.click('#start')
 await t.waitForFunction(()=>window.inventory?.time>.6)
 await t.keyboard.down('w');await t.waitForTimeout(743);await t.keyboard.up('w')
 await t.waitForTimeout(400)
 await t.keyboard.press('f')
 await t.waitForFunction(()=>inventory.players[inventory.id].weapon<2,null,{timeout:3000})
 await t.waitForTimeout(620)
 const out=[]
 const test=async(name,action)=>{
  const before=await t.evaluate(()=>{feed.length=0;return inventory.report.shots})
  await action()
  await t.waitForTimeout(Math.max(510,Number(process.env.LAG)+340))
  const {log,count}=await t.evaluate(()=>({log:feed,count:inventory.report.shots}))
  const first=key=>log.find(e=>e.type===key)?.t
  const n=key=>log.filter(e=>e.type===key).length
  const lag=key=>Math.round(first(key)-first('trigger'))
  const score={name,shots:count-before,feedback:n('feedback'),muzzle:n('muzzle'),confirmed:n('confirmed'),soundMs:lag('feedback'),motionMs:lag('muzzle'),echoMs:lag('confirmed')}
  console.log(score);out.push({score,log})
 }
 const burst=async ms=>{await t.mouse.down();await t.waitForTimeout(ms);await t.mouse.up()}
 await test('ADS',async()=>{
  await t.mouse.down({button:'right'});await t.waitForTimeout(445)
  await burst(1835);await t.mouse.up({button:'right'})
 })
 await test('empty',()=>burst(1280))
 await t.waitForTimeout(2120)
 await test('pairs',async()=>{for(let i=0;i<6;i++){await burst(57);await t.waitForTimeout(110)}})
 await t.keyboard.press('3');await t.waitForTimeout(700)
 await test('pistol',()=>burst(1350))
 await t.keyboard.press('4');await t.waitForTimeout(700)
 await test('knife',()=>burst(1260))
 fs.writeFileSync('review/'+process.argv[2]+'-latency.json',JSON.stringify(out))
 if(process.env.STRICT)for(const {score:s} of out){
  assert(s.shots>0&&s.confirmed===s.shots&&s.feedback===s.shots&&s.muzzle===s.shots,JSON.stringify(s))
  assert(s.motionMs<40&&s.soundMs<40,JSON.stringify(s))
 }
}
