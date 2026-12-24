// Headless local test. One real renderer, one deliberately late WebSocket
// peer and a clean profile. No connection to any live room or online site.
import {open} from './online-guard.cjs'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const socket=createServer().listen(0,'127.0.0.1')
await once(socket,'listening')
const port=socket.address().port
await new Promise(resolve=>socket.close(resolve))
const dir=mkdtempSync(join(tmpdir(),'f07-stage-'))
const origin='http://127.0.0.1:'+port
const proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,
 HOST:'127.0.0.1',PORT:String(port),F07_ORIGIN:'',F07_DATA:dir},stdio:['ignore','pipe','inherit']})
let browser,guest
const issues=[]
try{
 await once(proc.stdout,'data')
 browser=await open(true)
 const p=await browser.newPage({viewport:{width:1100,height:680}})
 p.setDefaultTimeout(45000)
 p.on('pageerror',e=>{issues.push(e.message);console.error(e.stack?.slice(0,550))})
 p.on('console',async m=>{
  if(m.type()==='error'||m.type()==='warning'){
   const s=m.text().slice(0,400)
   if(m.type()==='error'||/validation error|scene initialization|while destroyed|destroyed texture/i.test(s))issues.push(s)
   console.log(s)
  }
 })
 let assets=0
 const requested=new Set()
 p.on('request',req=>{
  const path=new URL(req.url()).pathname
  // Only the renderer's 3D assets. Chrome can revalidate CSS card and
  // dialog sprites when the menu DOM is recreated.
  if(path.startsWith('/assets/')&&/\.(glb|jpg|png)$/.test(path)&&!/(rack\.png|fittings\.png|sectors\.jpg)$/.test(path)){
   if(requested.has(path))console.log('Repeat request',path,req.resourceType())
   requested.add(path);assets++
  }
 })
 await p.addInitScript(quality=>{localStorage.f07level=quality},process.argv.includes('--high')?'2':'0')
 const click=s=>p.locator(s).first().click()
 const ready=()=>p.waitForFunction(()=>window.ready&&document.querySelector('#loading').hidden)
 const stats=()=>p.evaluate(()=>[r.stats.gpu,r.stats.resident,r.stats.assets,r.renderer.info.memory.geometries,r.renderer.info.memory.textures])
 await p.goto(origin+(process.argv.includes('--gl')?'/?gl':''));await ready()
 await p.evaluate(()=>{window.deviceBefore=r.renderer})
 console.log('boot',await stats(),assets)
 const count=process.argv.includes('--long')?20:5
 let allAssets
 for(let i=0;i<count;i++){
  const map=['school','train','foundry'][i%3],started=Date.now()
  await click('[data-map='+map+']')
  await click('[data-page=field]')
  await ready()
  await p.waitForFunction(()=>document.body.dataset.page==='field')
  assert(await p.evaluate(()=>r.renderer===window.deviceBefore))
  assert.equal(await p.evaluate(async()=>(await import('/arena.mjs')).arenaName),map)
  await click('[data-page=home]')
  console.log(map,await stats(),assets,Date.now()-started+'ms')
  if(i===2)allAssets=assets
 }
 assert.equal(assets,allAssets)
 await click('#enterRange')
 await ready()
 if(process.argv.includes('--burst')){
  await click('#practice [data-cmd=start]')
  await p.waitForFunction(()=>document.pointerLockElement)
  await p.mouse.down({button:'right'});await wait(1100)
  await p.evaluate(()=>{
   const {cam}=r,q=cam.quaternion.clone(),pos=cam.position.clone()
   const cross=document.getElementById('cross'),y=cross.getBoundingClientRect().y
   const s=window.burst={angle:0,shift:0,rise:0,samples:0}
   function frame(){
    if(s.done)return
    s.angle=Math.max(s.angle,q.angleTo(cam.quaternion))
    s.shift=Math.max(s.shift,pos.distanceTo(cam.position))
    s.rise=Math.max(s.rise,y-cross.getBoundingClientRect().y)
    s.samples++
    requestAnimationFrame(frame)
   }
   frame()
  })
  await p.mouse.down();await wait(650)
  await p.screenshot({path:join(dir,'burst.png')});await wait(900)
  await p.mouse.up()
  const shot=await p.evaluate(()=>{window.burst.done=true;return window.burst})
  console.log('ADS burst, world rotation (rad), position (m) and aim rise (px)',shot)
  assert(shot.samples>=6&&shot.rise>3&&shot.angle<.0001&&shot.shift<.0005)
  await p.mouse.up({button:'right'})
  await p.evaluate(()=>document.exitPointerLock())
 }
 await click('#practice [data-cmd="leave"]')
 await ready()
 assert.equal(await p.locator('#practice').count(),0)
 await click('[data-map=school]')
 await click('#create')
 const code=await p.locator('#copy').textContent()
 guest=new WebSocket('ws://127.0.0.1:'+port+'/school')
 await once(guest,'open')
 let gate,phase
 guest.addEventListener('message',e=>{
  const m=JSON.parse(e.data)
  if(m.event==='state'){gate=m.zone?.warm;phase=m.phase}
 })
 const send=m=>guest.send(JSON.stringify(m))
 send({type:'join',code,readyGate:1,name:'Observer'})
 await p.waitForSelector('.slot.live')
 await click('#start')
 for(let i=0;i<100&&gate?.ready!==1;i++)await wait(100)
 assert.equal(gate?.total,2)
 assert.equal(gate?.ready,1)
 await p.screenshot({path:join(dir,'launch.png')})
 send({type:'prepared',gate:gate.id+1})
 await wait(600);assert.equal(phase,'lobby')
 send({type:'prepared',gate:gate.id})
 await p.waitForFunction(()=>document.body.dataset.page==='play')
 await ready()
 assert.equal(phase,'play')
 await wait(3500)
 await p.screenshot({path:join(dir,'match.png')})
 console.log('Verified same device, cached download count, practice, lobby barrier and live match.',dir)
 assert.deepEqual(issues,[])
}finally{
 guest?.close();proc.kill();await browser?.close()
}
