// Captures the real training range at each point of the draw. The isolated
// browser uses a synthetic pointer lock and never moves the desktop pointer.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmp} from './devcache.cjs'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {fullDraw} from '../public/archery.mjs'
const fallback=process.argv.includes('--gl'),tag=fallback?'CB40-GL':'CB40-GPU'
const dir=join(tmp,'factory-qa',tag)
await mkdir(dir,{recursive:true})
const host=await testHost(false,true)
let browser
try{
 browser=await open(true)
 const page=await browser.newPage({viewport:{width:1440,height:810}})
 const issues=[]
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,160))})
 await page.addInitScript(gl=>{
  if(gl)Object.defineProperty(navigator,'gpu',{value:undefined})
  localStorage.f07level='2';localStorage.f07auto='0'
  let lock
  Object.defineProperty(document,'pointerLockElement',{get:()=>lock})
  Element.prototype.requestPointerLock=async function(){lock=this;document.dispatchEvent(new Event('pointerlockchange'))}
  document.exitPointerLock=()=>{lock=null;document.dispatchEvent(new Event('pointerlockchange'))}
 },fallback)
 await page.goto(host.url+'/?range=1')
 await page.waitForFunction(()=>window.ready,null,{timeout:60000})
 await page.evaluate(()=>{
  document.querySelector('canvas').requestPointerLock()
  const render=r.draw
  r.draw=(s,dt,t)=>{
   window.frame={time:t,draw:s.drawTicks,ads:s.ads,roll:s.bowRoll,rounds:s.rounds,weapon:s.weapon,x:s.loc?.x}
   render(s,dt,t)
  }
 })
 await page.keyboard.press(']')
 await page.waitForFunction(()=>window.frame?.weapon===12)
 const shots=[]
 const frame=async(name,label)=>{
  const data=await page.screenshot({type:'jpeg',quality:95,path:join(dir,name+'.jpg')})
  console.log(name,await page.evaluate(()=>window.frame))
  if(label)shots.push('<figure><img src="data:image/jpeg;base64,'+data.toString('base64')+'"><figcaption>'+label+'</figcaption></figure>')
 }
 const charge=phase=>page.waitForSelector('#bowMeter[data-phase='+phase+']:not([hidden])',{timeout:5000})
 const ammo=async n=>assert.equal(await page.locator('.rangeAmmo b').textContent(),String(n))
 const settle=async time=>page.waitForTimeout(time)
 await settle(530)
 await frame('rest','01　搭箭')
 await page.mouse.down({button:'right'})
 await page.waitForFunction(()=>frame.ads>.96)
 assert.equal(await page.evaluate(()=>window.frame.draw),0)
 await page.waitForFunction(()=>frame.roll>.54)
 await page.mouse.down()
 await charge('draw')
 await page.mouse.up()
 for(let i=0;i<4;i++)await page.mouse.click(700,390)
 await page.mouse.up({button:'right'})
 await page.waitForFunction(()=>frame.ads===0&&!frame.draw)
 await ammo(40)
 await page.mouse.down()
 await page.waitForFunction(()=>window.frame.draw>9)
 await frame('draw','02　拉弦')
 await charge('ready')
 await frame('anchor','03　满弓')
 assert.equal(await page.evaluate(()=>window.frame.ads),0)
 assert.equal(await page.evaluate(()=>window.frame.roll),0)
 await ammo(40)
 await page.mouse.up()
 await page.waitForFunction(()=>frame.rounds===39)
 await frame('loose','04　松弦')
 await settle(101)
 await frame('fetch','05　取箭')
 await settle(331)
 await frame('nock','06　重新搭箭')
 await ammo(39)
 await page.mouse.down()
 await charge('draw')
 await page.keyboard.press('1')
 await settle(440)
 await page.mouse.up()
 await page.keyboard.press(']')
 await settle(300)
 await ammo(39)
 await page.mouse.down()
 await charge('ready')
 await page.evaluate(()=>document.exitPointerLock())
 await page.mouse.up()
 await settle(120)
 assert(await page.locator('#bowMeter').isHidden())
 await ammo(39)
 await page.evaluate(()=>document.querySelector('canvas').requestPointerLock())
 await page.mouse.down()
 await charge('draw')
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await page.mouse.up()
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await settle(130)
 await ammo(39)
 await page.locator('[data-mod="9"]').evaluate(el=>el.click())
 await page.mouse.down({button:'right'})
 await page.mouse.down()
 await charge('ready')
 await frame('scope')
 await page.mouse.up({button:'right'})
 await page.waitForFunction(()=>frame.ads===0)
 assert(await page.evaluate(ticks=>window.frame.draw>=ticks&&window.frame.roll===0,fullDraw))
 await ammo(39)
 await charge('tired')
 await frame('fatigue')
 await page.keyboard.press('r')
 await page.mouse.up()
 await settle(170)
 await ammo(39)
 const initial=await page.evaluate(()=>window.frame.x)
 await page.keyboard.down('d')
 await page.mouse.down()
 await charge('ready')
 await page.keyboard.up('d')
 assert((await page.evaluate(()=>window.frame.x))-initial>1)
 await page.mouse.up()
 await settle(320)
 await ammo(38)
 assert.deepEqual(issues,[])
 console.log('PASS',await page.evaluate(()=>r.stats.gpu?'WebGPU':'WebGL2'),'aim alone, rapid clicks, hip draw, cant, switch, pointer loss, blur, overdraw, exit ADS, cancellation, moving release')
 const board=await browser.newPage({viewport:{width:1460,height:1380}})
 const html='<!doctype html><meta charset="utf-8"><style>body{background:#10191f;padding:18px;color:#fff;margin:0;display:grid;grid-template-columns:1fr 1fr;gap:12px;font:600 19px system-ui}figure{margin:0;background:#1d2a33}img{display:block;width:100%}figcaption{padding:9px 14px;color:#ffd193}</style>'+shots.join('')
 await board.setContent(html)
 await board.screenshot({path:join(dir,'sequence.jpg'),type:'jpeg',quality:94,fullPage:true})
 console.log(dir)
}finally{
 await browser?.close()
 await host.stop()
}
