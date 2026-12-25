// A real browser seat against the normal room authority. Only the stationary
// firing lane and pointer capture are deterministic. No personal profile.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync} from 'node:fs'
import {open} from './online-guard.cjs'
import {loot,spawns} from '../public/world.mjs'
const base=loot.length
await import('./yard.mjs')
const light=loot.push({x:-120,y:0,z:91.64,t:3})-1
if(process.argv.includes('--server')){
 await import('./range.mjs')
}else{
 const gpu=process.argv.includes('--gpu'),english=process.argv.includes('--en')
 const out=mkdtempSync(join(tmpdir(),'plate-smoke-'))
 const port=21980+Math.floor(Math.random()*450),url='http://127.0.0.1:'+port
 const env={...process.env,F07_TEST_SPEED:'1',F07_DATA:out,F07_PRIVATE_HOST:'0',F07_MAP:'foundry',F07_ORIGIN:'',HOST:'127.0.0.1',PORT:String(port)}
 const proc=spawn(process.execPath,['tools/plate-ui.mjs','--server'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 let browser,p
 const errors=[],peers=[]
 const shot=async name=>{await p.screenshot({path:join(out,name+'.png')})}
 try{
  console.log(out)
  await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Host ended')})])
  browser=await open(gpu)
  p=await browser.newPage({viewport:{width:1366,height:768}})
  p.setDefaultTimeout(gpu?35000:9000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,210))})
  await p.addInitScript(()=>{
   localStorage.f07level='0'
   let captured
   Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
   function pointer(v){captured=v;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){pointer(this)}
   document.exitPointerLock=()=>pointer(null)
  })
  if(!gpu)for(const [file,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
   await p.route('**/'+file+'.mjs',r=>r.fulfill({contentType:'application/javascript',
    body:"export async function "+entry+"(){return {activate(){},draw(){},muzzle(){},shot(){},footing(){return 'stone'},level:0,stats:{gpu:true,calls:0,ms:8,scale:1}}}"}))
  }
  await p.goto(url)
  await p.waitForFunction(()=>window.ready)
  if(english)await p.click('#lang')
  await p.evaluate(async rows=>(await import('/world.mjs')).loot.push(...rows),loot.slice(base))
  const press=code=>p.keyboard.press(code)
  const left=()=>p.mouse.click(651,377)
  const check=async (armor,small,big)=>p.waitForFunction(([hp,s,b])=>{
   const text=document.querySelector('.plateReserves')?.textContent||''
   return document.getElementById('plate')?.textContent===String(hp)&&text.includes(s+'/4')&&text.includes(b+'/2')
  },[armor,small,big])
  const wait=async q=>p.waitForSelector(q)
  const task=async title=>p.waitForFunction(t=>document.querySelector('#pickup .task')?.textContent.includes(t),title)
  const canceled=async()=>p.waitForFunction(()=>!document.querySelector('#pickup .task'))
  await p.click('#create')
  // Keep the other seats still. A bot on the adjacent firing lane
  // can otherwise shoot the player before the second UI transaction.
  await wait('#copy:enabled')
  const code=(await p.innerText('#copy')).trim()
  await Promise.all(Array.from({length:spawns.length-1},async(_,i)=>{
   const ws=new WebSocket(url.replace('http:','ws:'))
   peers.push(ws)
   await once(ws,'open')
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Seat timeout '+i)),5000)
    ws.onmessage=e=>{
     const m=JSON.parse(e.data)
     if(m.event==='probe')ws.send(JSON.stringify({type:'echo',n:m.n}))
     if(m.event==='joined'){clearTimeout(timer);resolve()}
     if(m.event==='error'){clearTimeout(timer);reject(Error(m.reason))}
    }
    ws.send(JSON.stringify({type:'join',name:'Observer'+i,code}))
   })
  }))
  await p.click('#start:enabled')
  await check(50,0,0)
  await wait('#pickup .offer')
  if(!await p.evaluate(()=>!!document.pointerLockElement))await left()
  await p.waitForFunction(()=>!!document.pointerLockElement)
  const stance=async label=>p.waitForFunction(label=>label?document.querySelector('#stance')?.textContent.includes(label):document.querySelector('#stance')?.textContent==='',label,{timeout:3000})
  if(gpu)await p.evaluate(()=>{
   // Check actual renderer wiring, including the receiver name in its closure.
   const surface=r.footing({x:-22,y:18,z:-40})
   if(surface!=='grate')throw Error('Skybridge surface: '+surface)
  })
  await p.keyboard.down('ControlLeft')
  await stance(english?'CROUCH':'蹲伏')
  await p.keyboard.down('KeyQ')
  await stance(english?'LEAN L':'左探')
  await stance(english?'CROUCH':'蹲伏')
  await shot('ctrl')
  await p.keyboard.up('KeyQ')
  await p.keyboard.up('ControlLeft');await stance('')
  await p.keyboard.down('ShiftLeft')
  await p.keyboard.down('ControlRight')
  await p.keyboard.down('KeyE')
  await stance(english?'LEAN R':'右探')
  await stance(english?'CROUCH':'蹲伏')
  await p.keyboard.up('KeyE')
  await p.keyboard.up('ControlRight')
  await p.keyboard.up('ShiftLeft');await stance('')
  console.log('PASS left Ctrl + Q, Shift + right Ctrl + E, release to neutral')
  await press('KeyB')
  await wait('#backpack[open]')
  const take=async id=>{await p.click('.offerRow[data-loot="'+id+'"]');await p.waitForSelector('.offerRow[data-loot="'+id+'"]',{state:'detached'})}
  await take(light)
  await p.waitForTimeout(190)
  const heavyTitle=english?'Heavy plate':'大护甲板',lightTitle=english?'Light plate':'小护甲板'
  const heavy=p.locator('.offerRow').filter({hasText:heavyTitle})
  await heavy.click()
  await wait('#backpack [data-act="useheavyPlate"]:enabled')
  await wait('#backpack [data-act="useplate"]:enabled')
  await shot('bag')
  await p.waitForTimeout(220)
  await p.click('#backpack [data-act="useplate"]')
  await task(lightTitle);await left();await canceled()
  await check(50,1,1)
  await press('Digit6');await task(heavyTitle)
  await press('Digit6');await canceled();await check(50,1,1)
  const audio=async()=>gpu?p.evaluate(async()=>{
   const {useCues}= (await import('/sound.mjs')).diagnostics()
   return {useCues,fps:window.r.stats.fps,stalls:window.plateFrames.stalls}
  }):null
  if(gpu)await p.evaluate(()=>{
   window.plateFrames={stalls:0,previous:performance.now()}
   requestAnimationFrame(function frame(now){
    const s=window.plateFrames
    if(!s)return
    if(now-s.previous>=170)s.stalls++
    s.previous=now;requestAnimationFrame(frame)
   })
  })
  const before=await audio()
  await p.keyboard.down('KeyV')
  await press('ArrowRight')
  assert((await p.innerText('#wheel .chosen')).includes(heavyTitle))
  await press('Digit3')
  assert((await p.innerText('#wheel .chosen')).includes(lightTitle))
  await p.waitForTimeout(180)
  await shot('wheel')
  await p.keyboard.up('KeyV')
  await task(lightTitle)
  await p.waitForTimeout(680);await shot('light')
  await check(75,0,1)
  const mid=await audio()
  await press('Digit6');await task(heavyTitle)
  await p.waitForTimeout(1300);await shot('heavy')
  await check(100,0,0)
  if(gpu){
   const after=await audio()
   await p.evaluate(()=>delete window.plateFrames)
   for(const [a,b,n] of [[before,mid,4],[mid,after,5]]){
    const played=b.useCues-a.useCues
    // A client suspended for >170 ms may intentionally skip a stale cue.
    const loss=b.stalls>a.stalls||b.fps>0&&b.fps<15?1:0
    assert(played>=n-loss&&played<=n,JSON.stringify({a,b,n,played}))
   }
   console.log('PASS manual plate cues',mid.useCues-before.useCues,after.useCues-mid.useCues,'of 4 + 5',JSON.stringify({before,mid,after}))
  }
  await shot('full')
  assert.deepEqual(errors,[])
  console.log('PASS live manual armor, backpack, radial wheel, keyboard, LMB / repeat cancel, partial heavy, HUD')
 }catch(e){
  if(p&&!p.isClosed())await shot('error').catch(()=>{})
  console.error(errors.slice(0,5));throw e
 }finally{
  for(const ws of peers)ws.close()
  await browser?.close()
  proc.kill()
 }
}
