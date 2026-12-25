// One file:// or HTTPS browser host and eleven isolated protocol clients.
// All pages are headless. Only the host renders 3D, and no real pointer is captured.
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
exports.run=async (b,create,log,errors,base,protocolOnly=false,website=null)=>{
 let host,code,capture=async()=>{}
 if(protocolOnly){
  host=await create(true)
  await host.evaluate(()=>join({type:'create',name:'ATLAS'}))
  await host.waitForFunction(()=>window.ticket&&ws.state==='open',null,{timeout:40000})
  code=await host.evaluate(()=>ticket.code)
 }else{
 const high=website&&process.argv.includes('--high')
 host=await b.newPage({viewport:high?{width:1920,height:1080}:{width:1280,height:720}})
 host.on('pageerror',e=>errors.push(e.message.slice(0,150)))
 host.on('console',m=>{if(m.type()==='error')errors.push(m.text().split('?')[0].slice(0,150))})
 await host.addInitScript(({level,pace})=>{
  let lock=null
  Object.defineProperty(document,'pointerLockElement',{get:()=>lock})
  Element.prototype.requestPointerLock=async function(){lock=this;document.dispatchEvent(new Event('pointerlockchange'))}
  document.exitPointerLock=()=>{lock=null;document.dispatchEvent(new Event('pointerlockchange'))}
  localStorage.f07level=level;localStorage.f07auto='0'
  // Limit just the visual test window, leaving signaling, simulation, data
  // channels and clocks at native speed.
  const frame=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>setTimeout(()=>frame(fn),pace)
 },{level:high?'2':'0',pace:website?43:15})
 await host.goto(website?website+'/':pathToFileURL(process.cwd()+'.html').href,{waitUntil:'commit',timeout:50000})
 await host.waitForFunction(()=>window.ready,null,{timeout:website?165000:70000})
 if(website)log({renderer:await host.evaluate(()=>({webgpu:r.stats.gpu,level:r.level,viewport:[innerWidth,innerHeight]}))})
 capture=async name=>{await host.waitForTimeout(420);await host.screenshot({path:base+'-'+name+'.jpg',quality:93,timeout:13000})}
 await capture('home')
 await host.fill('#name','ATLAS')
 await host.click('#create')
 await host.waitForSelector('#connection[data-state="open"]',{timeout:40000})
 code=await host.locator('#copy').textContent()
 }
 const clients=[]
 for(let i=0;i<11;i++){
  const c=await create();clients.push(c)
  await c.evaluate(({code,i})=>{
   window.samples=0
   join({type:'join',code,air:i%3===1,name:['RAVEN','LANTERN','SABLE','INDIGO','FLINT','HARBOR','SLATE','ASH','ECHO','KITE','BASALT'][i]})
  },{code,i})
  await c.waitForFunction(i=>window.snap?.players.length===i+2,i,{timeout:27000})
 }
 if(protocolOnly){
  await host.waitForFunction(()=>snap.players.length===12)
  await host.evaluate(()=>send({type:'start'}))
 }else{
 await host.waitForFunction(()=>document.querySelectorAll('.slot em').length===12&&!document.querySelector('#menu').textContent.includes('等待加入'))
 await host.click('[data-entry="air"]')
 await host.waitForFunction(()=>document.querySelector('[data-entry="air"]').ariaPressed==='true')
 await capture('lobby')
 await host.click('#start')
 }
 await clients[0].waitForFunction(()=>snap.phase==='play'&&snap.time>0)
 if(!protocolOnly){
 await host.keyboard.press('Space')
 await host.waitForTimeout(620)
 await host.keyboard.press('Space')
 await capture('glide')
 }
 for(let client of clients){
  await client.waitForFunction(()=>p?.hp&&!p.drop)
  assert(await client.evaluate(()=>p.weapon===3&&!snap.ammo.some(Boolean)))
 }
 if(!protocolOnly){
 await capture('knife')
 await host.keyboard.down('v')
 await host.keyboard.press('ArrowUp');await capture('wheel');await host.keyboard.up('v')
 }
 const drive=async client=>client.evaluate(async()=>{
  const {distance,visible,guns}=await import('f07/world.mjs')
  const {lootFor}=await import('f07/distribution.mjs')
  const {gunFor}=await import('f07/loadout.mjs')
  const {inReach}=await import('f07/arsenal.mjs')
  // The automation's path planner is stateless between route requests.
  const path=parent.planRoute??=(await import('f07/navigation.mjs')).path
  clearInterval(window.walk)
  let seq=0,next=0,way=[],attempt=0
  window.walk=setInterval(()=>{
   if(!window.snap||snap.phase!=='play'||p.hp<=0)return
   const t=snap.time
   if(t>=next){
    next=t+1.15
    const candidates=lootFor(snap.seed).flatMap((v,i)=>snap.items[i]==='1'&&gunFor(v.t)>=0&&!v.y?[{i,v,d:distance(v,p)}]:[]).sort((a,b)=>a.d-b.d)
    const hand=candidates.find(({v})=>inReach(p,v))
    if(p.weapon===3&&hand)send({type:'take',i:hand.i})
    const z=snap.zone.next,k=snap.id*1.17+t*.035
    const goal=p.weapon===3&&candidates.length?candidates[Math.floor(attempt++/6)%Math.min(candidates.length,3)].v:{x:z.x+z.r*.65*Math.sin(k),y:0,z:z.z+z.r*.65*Math.cos(k)}
    way=path(p,goal)
   }
   while(way.length&&distance(p,way[0])<.82)way.shift()
   const q=snap.players.find(q=>p.id!==q.id&&q.hp&&distance(p,q)<Math.min(39,guns[p.weapon].range)&&visible(p,q))
   const n=way[0]||p,target=q||n
   const yaw=Math.atan2(target.x-p.x,p.z-target.z),pitch=Math.atan2(target.y-p.y-.33,distance(p,target)+.001)
   send({type:'input',seq:++seq,x:n.x-p.x,z:n.z-p.z,yaw,pitch,fire:!!q&&t%2.2<.61,run:!q,ads:!!q})
  },1000/30)
 })
 await Promise.all(clients.map(drive))
 await clients[0].waitForFunction(()=>snap.time>=21)
 const who=await clients[0].evaluate(()=>snap.players.findIndex(p=>p.id>0&&p.hp&&p.weapon!==3))
 assert(who>0)
 const guest=clients[who-1]
 const saved=await guest.evaluate(()=>{clearInterval(window.walk);ws.close();return {code:ticket.code,token:ticket.token,weapon:p.weapon,id:p.id}})
 const witness=clients[who===1?1:0]
 await witness.waitForFunction(id=>!snap.players[id].online,who)
 await host.waitForTimeout(780)
 await guest.evaluate(v=>join({type:'resume',token:v.token,code:v.code}),saved)
 await guest.waitForFunction(v=>window.snap&&snap.id===v.id&&p.weapon===v.weapon,saved)
 await drive(guest)
 log({test:'one host and five direct guest frames',protocolOnly,rejoin:true,weapon:saved.weapon,pass:true})
 await capture('yard')
 const closing=Date.now()+460000
 let stage=0,watched=false,nextSample=0
 while(Date.now()<closing){
  const data=await witness.evaluate(()=>({phase:snap.phase,stage:snap.zone.stage,time:Math.round(snap.time),online:snap.players.filter(p=>p.online).length,alive:snap.players.filter(p=>p.hp>0).length}))
  if(data.phase==='end')break
  if(data.time>=nextSample){
   log({...data,...await host.evaluate(()=>({heapMB:Math.round(performance.memory.usedJSHeapSize/1048576)}))})
   nextSample=data.time+30
  }
  if(data.stage!==stage){stage=data.stage;log(data);await capture('stage'+stage)}
  if(!protocolOnly&&!watched&&await host.locator('#spectate').textContent()){watched=true;await capture('follow')}
  await host.waitForTimeout(2500)
 }
 if(protocolOnly)await host.waitForFunction(()=>snap.phase==='end')
 else await host.waitForSelector('#rank',{timeout:17000})
 await capture('winner')
 const results=await Promise.all(clients.map(client=>client.evaluate(()=>({winner:snap.winner,seconds:Math.round(snap.time),closes:window.closes,standings:snap.standings?.length,alive:snap.players.filter(p=>p.hp>0).length,online:snap.players.filter(p=>p.online).length}))))
 assert(results.every(x=>x.winner===results[0].winner&&x.alive===1&&x.standings===12&&x.online===12))
 assert.equal(results.reduce((n,o)=>n+o.closes,0),1)
 if(protocolOnly){
  assert.equal(await host.evaluate(()=>snap.winner),results[0].winner)
  await host.evaluate(()=>send({type:'again'}))
 }else await host.click('#again')
 for(const client of clients)await client.waitForFunction(()=>snap.phase==='lobby'&&snap.players.length===12)
 if(website){
  await host.waitForSelector('#copy:enabled')
  const sound=await host.evaluate(async()=>(await import('/sound.js')).diagnostics())
  log({afterMatch:sound})
  assert(!sound.failed.length&&sound.loads===139&&sound.loops===6)
 }
 assert.equal(protocolOnly?await host.evaluate(()=>ticket.code):await host.locator('#copy').textContent(),code)
 await capture('again')
 assert.deepEqual(errors,[])
 log({test:'one full direct room and rematch',protocolOnly,guests:results,watched,errors:0,pass:true})
}
if(require.main===module)require('./transport.cjs')
