import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {tmp} from './devcache.cjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const options=process.argv.slice(2),finish=options.includes('--finish')
let host=await testHost(false,!options.includes('--cloud'))
if(options.includes('--cloud')&&options.includes('--play')&&!finish){
 // Keep the input test on real wall time, including the first perk choice.
 host.env.F07_TEST_SPEED='1';host=await host.restart()
}
if(finish){
 assert(!options.includes('--cloud'))
 host.env.F07_TEST_SPEED='30';host=await host.restart()
}
let browser
try{
 browser=await open(true)
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 const issues=[]
 p.on('pageerror',e=>{issues.push(e.message);console.error(e.stack?.slice(0,500))})
 p.on('console',m=>{if(m.type()==='error'&&issues.length<5){issues.push(m.text().slice(0,130));console.error(issues.at(-1))}})
 p.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
 await p.addInitScript(gl=>{
  if(gl)Object.defineProperty(navigator,'gpu',{value:undefined})
  let captured
  Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
  document.exitPointerLock=()=>{captured=null;document.dispatchEvent(new Event('pointerlockchange'))}
  Element.prototype.requestPointerLock=async function(){captured=this;document.dispatchEvent(new Event('pointerlockchange'))}
  localStorage.f07level=gl?'0':'2';localStorage.f07auto='0'
 },options.includes('--gl'))
 async function shot(name){
  await p.waitForTimeout(700)
  const path=join(tmp,name+(options.includes('--gl')?'-gl':'')+'.jpg')
  await p.screenshot({path,quality:90})
  console.log(path)
 }
 for(const map of options.includes('--school')?['tide','relay','school']:['tide','relay']){
  if(finish||options.includes('--play')){
   if(map==='tide')await p.goto(host.url+'/')
   await p.waitForFunction(()=>window.ready,null,{timeout:55000})
   await p.click('.maps [data-map="'+map+'"]',{timeout:6000})
   await shot(map+'-home')
   await p.click('#create')
   await p.waitForSelector('#copy:enabled',{timeout:12000})
   const code=await p.textContent('#copy')
   assert.equal(code[0],{tide:'C',relay:'D',school:'A'}[map])
   await p.click('#start')
   await p.waitForSelector('#hud:visible',{timeout:55000})
   console.log('renderer',await p.evaluate(()=>[r.stats.arenaName,r.stats.gpu,r.stats.calls]))
   if(finish){
    await p.keyboard.down('w');await p.waitForTimeout(850);await p.keyboard.up('w')
    await p.waitForSelector('#again:visible',{timeout:105000})
    await shot(map+'-finish')
    await p.click('#rank')
    assert.equal(await p.locator('#board tbody tr').count(),map==='tide'?12:8)
    await p.click('#dismiss')
    await p.click('#again')
    await p.waitForSelector('#start',{timeout:7000})
    assert.equal(await p.textContent('#copy'),code)
    await p.click('#back')
    console.log(map,'full match, scoreboard, same-code rematch passed')
    continue
   }
   if(map!=='school'){
    await p.waitForSelector('#expHUD .perk',{timeout:8000})
    await shot(map+'-live')
    console.log(await p.innerText('#expHUD'))
    const separated=()=>p.evaluate(()=>{
     const title=document.querySelector('#expStatus .objective')
     const message=document.querySelector('#message')
     return !message.offsetHeight||title.getBoundingClientRect().bottom<message.getBoundingClientRect().top
    })
    assert(await separated(),'Objective and deployment notice overlap')
    assert.equal(await p.locator('#expDraft .perk').count(),3)
    await p.keyboard.press('8')
    await p.waitForSelector('#expHUD .installed',{timeout:4500})
    await shot(map+'-picked')
    assert(await separated(),'HUD and prompt collide')
    await p.keyboard.down('m')
    await p.waitForSelector('#expHUD[hidden]',{state:'attached',timeout:3000})
    await shot(map+'-map')
    await p.keyboard.up('m')
    await p.waitForSelector('#expHUD .installed',{timeout:3000})
   }else await shot('school-live')
   if(map==='tide'){
    await p.waitForTimeout(3300)
    await p.keyboard.press('4')
    await p.mouse.down({button:'right'})
    await p.waitForFunction(()=>/静步|SILENT/.test(document.querySelector('#stance').textContent),null,{timeout:4000})
    await p.keyboard.down('w');await p.waitForTimeout(400);await p.keyboard.up('w')
    await shot('tide-silent')
    await p.mouse.up({button:'right'})
    await p.waitForFunction(()=>!/静步|SILENT/.test(document.querySelector('#stance').textContent),null,{timeout:4000})
   }
   await p.keyboard.press('F1')
   await p.click('#leaveMatch',{timeout:4500})
   await p.waitForSelector('#create',{timeout:20000})
   continue
  }
  await p.goto(host.url+'/?clean=1&map='+map+'&view='+(options[0]||0))
  await p.waitForFunction(()=>window.ready,null,{timeout:55000})
  await shot(map+'-'+(options[0]||0))
 }
 assert.deepEqual(issues.slice(0,4),[])
}finally{await browser?.close();await host.stop()}
