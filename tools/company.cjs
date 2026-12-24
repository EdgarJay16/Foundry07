const budget=require('./budget.cjs')
// Six isolated browser profiles. Drive the game through the UI. Observe the socket
// for measurements and route planning only. Clients never send raw test traffic.
const {chromium}=require('playwright')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const [tag='company',rounds='3']=process.argv.slice(2)
if(!/^[a-z0-9_-]+$/i.test(tag))throw Error('Bad output prefix')
const port=26500+Math.floor(Math.random()*730),url='http://127.0.0.1:'+port
const prefix='review/polish/'+tag,logfile=prefix+'.jsonl'
fs.writeFileSync(logfile,'',{flag:'wx'})
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const start=Date.now(),errors=[]
let round=0,code='',clients=[]
function log(type,info={}){
 const row={type,round,elapsed:Math.round((Date.now()-start)/1000),...info,at:new Date().toISOString()}
 fs.appendFileSync(logfile,JSON.stringify(row)+'\n')
 console.log(JSON.stringify(row))
}
async function until(test,max=14000){
 const end=Date.now()+max
 while(!test()){if(Date.now()>end)throw Error('Timeout '+test);await sleep(80)}
}
const names=['岚','Reed','飞鸟','Cove','山麓','Slate']
const shot=(c,id)=>c.t.screenshot({path:prefix+'-'+round+'-'+id+'.jpg',quality:92,timeout:14000})
async function enter(browser,i){
 const t=await browser.newPage({viewport:{width:960,height:540}})
 let c=clients[i]={i,t,open:0,grab:[],shots:0,held:[],posture:false,route:[],next:0,enemy:-1}
 const fail=e=>{errors.push([i,String(e)]);log('error',{id:i,error:String(e).slice(0,200)})}
 t.on('console',m=>{if(m.type()==='error')fail(m.text())})
 t.on('pageerror',fail)
 t.on('crash',()=>fail('crash'))
 t.on('websocket',ws=>{
  c.open++
  ws.on('framereceived',({payload})=>{
   let m=JSON.parse(payload)
   if(m.event==='state'){c.m=m;c.p=m.players[m.id]}
   if(m.event==='grab')c.grab.push(m.t)
   if(m.event==='shot'&&m.id===i)c.shots++
   if(m.event==='error')fail(m.reason)
  })
 })
 await t.addInitScript(n=>{localStorage.f07level=0;localStorage.f07lang=n%2?'en':'zh-CN'},i)
 const pending=new Set()
 t.on('request',r=>pending.add(r.url().slice(url.length)))
 t.on('requestfinished',r=>pending.delete(r.url().slice(url.length)))
 t.on('requestfailed',r=>log('request',{seat:i,path:r.url().slice(url.length),cause:r.failure()}))
 await t.goto(url+(i%2?'/?gl':'/'))
 for(let k=0;k<10;k++){
  const progress=await t.evaluate(()=>({ready:window.ready,visible:document.visibilityState,progress:document.querySelector('output')?.innerText}))
  if(progress.ready)break
  if(k)log('loading',{seat:i,...progress,pending:[...pending].slice(-4)})
  await sleep(5500)
 }
 await t.waitForFunction(()=>window.ready,null,{polling:250,timeout:12000})
 await t.fill('#name',names[i])
 if(i){
  await t.click('#join')
  await t.fill('#code',code)
  await t.click('#submit')
 }else await t.click('#create')
 await t.waitForSelector('#copy')
 const room=await t.locator('#copy').innerText()
 if(i)assert.equal(room,code);else code=room
 log('join',{seat:c.m.id,gpu:await t.evaluate(()=>r.stats.gpu)})
}
async function lock(c){
 const t=c.t
 if(c.m?.phase!=='play')return
 if(await t.locator('#settings[open]').count())await t.click('#done')
 if(!await t.evaluate(()=>!!document.pointerLockElement)&&c.m.phase==='play')await t.mouse.click(419,297)
 try{
  await t.waitForFunction(()=>!!document.pointerLockElement||document.body.dataset.page!=='play',null,{timeout:5500})
 }catch(err){
  log('focus',{id:c.i,phase:c.m.phase,body:await t.locator('body').innerText()})
  await shot(c,'unlocked')
  throw err
 }
}
async function drive(c,{path,visible,distance,guns,eyeHeight}){
 const m=c.m,p=c.p,t=m.time
 if(!p?.hp||t<0||m.phase!=='play')return
 const i=c.i,z=m.zone
 const en=m.players.filter(q=>q.id!==i&&q.hp&&distance(q,p)<38&&visible(p,q)).sort((a,b)=>distance(p,a)-distance(p,b))[0]
 if(c.enemy!==en?.id){c.aimAt=t+.74;c.enemy=en?.id}
 if(t>c.next){
  c.next=t+3+Math.random()*3
  const theta=i*Math.PI/3+.25*round+.4*Math.sin(t*.11)
  const rad=z.next.r*(t>370?.09:.73)
  let goal=t<42?{x:p.x*.86,y:0,z:40-i*4}:{x:z.next.x+Math.cos(theta)*rad,y:0,z:z.next.z+Math.sin(theta)*rad}
  c.route=path(p,goal)
 }
 while(c.route.length&&distance(p,c.route[0])<1.1)c.route.shift()
 const n=c.route[0]||p,held=[]
 const yaw=en?Math.atan2(en.x-p.x,p.z-en.z):Math.atan2(n.x-p.x,p.z-n.z)
 const pitch=en?Math.atan2(en.y+eyeHeight(en)-p.y-eyeHeight(p)-.27,distance(p,en)):-.066
 const turn=Math.atan2(Math.sin(yaw-p.yaw),Math.cos(yaw-p.yaw))
 const angle=Math.atan2(n.x-p.x,p.z-n.z)-p.yaw,dx=Math.sin(angle),dz=Math.cos(angle)
 if(n!==p&&(!en||t%4<1.6)){
  if(Math.abs(dx)>.38)held.push(dx>0?'KeyD':'KeyA')
  if(Math.abs(dz)>.38)held.push(dz>0?'KeyW':'KeyS')
  if(!en&&t%10<4.1)held.push('ShiftLeft')
 }
 if(en&&t%4>2.6)held.push('KeyC')
 const empty=!m.mags[p.weapon]&&!m.ammo[p.weapon]
 const tap=empty?(m.mags[2]||m.ammo[2]?'Digit3':'Digit4'):!en&&p.hp<74&&m.med&&!p.heal?'KeyH':!en&&!p.load&&m.mags[p.weapon]<.46*guns[p.weapon].mag?'KeyR':t%3.2<.37?'KeyF':''
 const firing=!!en&&t>c.aimAt&&Math.abs(turn)<.12&&t%2.31<1.37
 const state=await c.t.evaluate(({held,tap,turn,pitch,firing})=>{
  const issue=(code,on)=>document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true}))
  for(const key of window.keysDown||[])if(!held.includes(key))issue(key,false)
  for(const key of held)if(!window.keysDown?.includes(key))issue(key,true)
  window.keysDown=held
  if(tap){issue(tap,true);issue(tap,false)}
  document.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.round(Math.max(-.43,Math.min(.43,turn))/.00208*.43),movementY:Math.round(-pitch/.00208*.41)}))
  if(!!window.firing!==firing)document.dispatchEvent(new MouseEvent(firing?'mousedown':'mouseup',{button:0}))
  window.firing=firing
  return {locked:!!document.pointerLockElement,settings:document.querySelector('#settings').open}
 },{held,tap,turn,pitch:pitch-p.pitch,firing})
 if(!state.locked||state.settings){
  log('unlock',{seat:i,receivedPhase:c.m.phase,requestedAt:t})
  if(c.m.phase==='play'&&c.p.hp)await lock(c)
 }
}
async function main(){
 const {path}=await import('../navigation.mjs')
 const helpers={path,...await import('../public/world.mjs')}
 let server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:'1'},stdio:['ignore','pipe','inherit'],windowsHide:true})
 const browsers=[]
 try{
  await once(server.stdout,'data')
  for(let i=0;i<6;i++){
   const b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--enable-gpu','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']}))
   browsers.push(b)
   await enter(b,i)
  }
  await until(()=>clients.every(c=>c.m.players.length===6))
  await shot(clients[0],'joined')
  const all=fn=>Promise.all(clients.map(fn))
  for(round=1;round<=Number(rounds);round++){
   await clients[0].t.click('#start')
   await all(async c=>{
    c.route=[];c.next=0;c.grab=[];c.shots=0;c.enemy=-1
    await c.t.waitForSelector('#hud',{state:'visible'})
    await lock(c)
   })
   await until(()=>clients.every(c=>c.m.time>.2))
   await all(async c=>{
    const t=c.t
    await t.keyboard.down('w');await until(()=>c.p.z<90)
    await t.keyboard.up('w');await t.waitForTimeout(340)
    if((round+c.i)%2)await t.keyboard.press('g')
    await t.keyboard.press('f');await until(()=>c.p.weapon<2,3900)
    await t.keyboard.down('c');await t.keyboard.down('w');await until(()=>c.p.z<87);await t.keyboard.up('w');await t.keyboard.up('c')
    await t.waitForTimeout(237);await t.keyboard.press('f')
    try{await until(()=>c.p.armor>0,3300)}catch(e){
     log('supplyMiss',{seat:c.i,x:c.p.x,z:c.p.z,items:c.grab,tip:await t.locator('#pickup').innerText()});throw e
    }
    await t.mouse.down({button:'right'});await sleep(492);await t.mouse.down();await sleep(410)
    await t.mouse.up();await t.mouse.up({button:'right'});await t.keyboard.press('r')
    await t.evaluate(()=>{window.keysDown=[];window.firing=false})
   })
   log('equipped',{weapons:clients.map(c=>c.p.weapon),armor:clients.map(c=>c.p.armor),shots:clients.map(c=>c.shots)})
   await shot(clients[round%6],'load')
   assert(clients.every(c=>c.shots&&c.p.armor===50))
   const guest=clients[(round-1)%6]
   await guest.t.reload()
   await guest.t.waitForSelector('#hud',{state:'visible',timeout:55000})
   await lock(guest)
   await until(()=>guest.m.id===guest.i&&guest.m.players.every(p=>p.online)&&guest.open>1)
   assert.equal(guest.p.weapon,guest.grab[0])
   log('restored',{seat:guest.i,host:guest.m.host})
   let stamp=0,next=0
   while(clients[0].m.phase==='play'){
    const m=clients[0].m
    if(m.time>stamp){
     log('heartbeat',{time:Math.floor(m.time),alive:m.players.filter(p=>p.hp>0).length,travel:m.players.map(p=>Math.round(p.travel)),errors:errors.length})
     stamp+=60
    }
    if(m.time>next){
     const c=clients.find(c=>c.p.hp>0)
     if(c)await shot(c,'move'+next)
     next+=120
    }
    await all(c=>drive(c,helpers))
    await sleep(118)
   }
   await until(()=>clients.every(c=>c.m.phase==='end'))
   log('end',{seconds:Math.round(clients[0].m.time),winner:clients[0].m.winner})
   const champ=clients[0].m.winner,host=clients[0].m.host
   assert(clients.every(c=>c.m.winner===champ&&c.m.players.length===6&&c.m.players.every(p=>!p.bot)))
   await all(async c=>{
    await c.t.click('#rank')
    assert.equal(await c.t.locator('#board tr.mine').count(),1)
    assert.equal(await c.t.locator('#board tbody tr').count(),6)
    await c.t.click('#dismiss')
   })
   assert(clients.every(c=>JSON.stringify(c.m.standings)===JSON.stringify(clients[champ].m.standings)))
   await shot(clients[champ],'winner')
   await clients[host].t.click('#again')
   await all(async c=>{await c.t.waitForSelector('#copy');assert.equal(await c.t.locator('#copy').innerText(),code)})
   log('match',{champ,host,shots:clients.map(c=>c.shots),errors:errors.length})
   assert(!errors.length)
  }
  log('complete',{count:+rounds})
 }finally{await Promise.allSettled(browsers.map(b=>b.close()));server.kill()}
}
main().catch(e=>{log('fatal',{message:e.stack});process.exitCode=1})
