// Local launcher parity. Never open a visible browser or use the system clipboard.
import {output} from './output.mjs'
import {testHost} from './test-host.mjs'
import {open} from '../tools/online-guard.cjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const channel=process.argv.includes('--edge')?'msedge':'chrome'
const b=await open(true,{channel})
let host
try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[],http=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 p.on('request',r=>{if(/^https?:/.test(r.url()))http.push(r.url())})
 await p.goto(new URL('../tools/显卡与帧率自检.html',import.meta.url).href)
 await p.waitForSelector('#copy:enabled')
 assert.deepEqual(http,[])
 assert(await p.evaluate(()=>Number(document.getElementById('rate').textContent)>0))
 await p.screenshot({path:join(output,channel+'-offline.jpg')})
 console.log('PASS offline check',channel,await p.textContent('#gl'),await p.textContent('#gpu'))
 await p.close()
 if(!process.argv.includes('--only')){
  host=await testHost(false,true)
  const game=await b.newPage({viewport:{width:1440,height:900}})
  game.on('pageerror',e=>errors.push(e.message))
  game.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await game.addInitScript(()=>{
   localStorage.f07stats='1';localStorage.f07entry='ground'
   let locked
   Object.defineProperty(document,'pointerLockElement',{get:()=>locked})
   const lock=v=>{locked=v;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){lock(this)}
   document.exitPointerLock=()=>lock(null)
  })
  await game.goto(host.url)
  await game.waitForFunction(()=>window.ready,null,{timeout:90000})
  assert.equal(await game.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/assets/stream/')).length),20)
  await game.fill('#name','LOCAL')
  await game.click('#create')
  await game.click('#start')
  await game.waitForSelector('#hud:visible')
  await game.waitForTimeout(5050)
  await game.keyboard.down('KeyW');await game.waitForTimeout(680);await game.keyboard.up('KeyW')
  await game.keyboard.press('F1')
  await game.waitForSelector('#settings[open] #bob')
  assert.equal(await game.locator('.renderPath').count(),3)
  await game.waitForTimeout(400)
  await game.screenshot({path:join(output,channel+'-desktop.jpg')})
  console.log('PASS local game',await game.textContent('#perf'))
 }
 assert.deepEqual(errors,[])
}finally{await b.close();host?.stop()}
