// Offscreen WebGPU regression capture. No player data, production hosts or real mouse.
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {tmp} from './devcache.cjs'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const tag=process.argv[2]||'test'
assert(/^[a-z0-9_-]+$/.test(tag))
const dir=join(tmp,'factory-qa'),host=await testHost(false,!process.argv.includes('--cloud'))
mkdirSync(dir,{recursive:true})
let browser
try{
 browser=await open(true)
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 const issues=[]
 p.on('pageerror',e=>{issues.push(e.message);console.log(e.message.slice(0,150))})
 p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,130))})
 await p.addInitScript(gl=>{
  if(gl)Object.defineProperty(navigator,'gpu',{value:undefined})
  localStorage.f07level='2';localStorage.f07auto='0'
  let captured
  Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
  Element.prototype.requestPointerLock=async function(){captured=this;document.dispatchEvent(new Event('pointerlockchange'))}
  document.exitPointerLock=()=>{captured=null;document.dispatchEvent(new Event('pointerlockchange'))}
 },process.argv.includes('--gl'))
 const shot=async name=>{await p.waitForTimeout(420);await p.screenshot({path:join(dir,tag+'-'+name+'.jpg'),quality:93})}
 if(process.argv.includes('--bow')){
  await p.goto(host.url)
  await p.waitForFunction(()=>window.ready&&window.r?.stats.base,null,{timeout:60000})
  await p.locator('#operations [data-page=arsenal]').click()
  await p.locator('.armList [data-item]').filter({hasText:'复合弓'}).click()
  await shot('bow-armory')
  assert.equal(await p.locator('#exhibit').getAttribute('aria-busy'),null)
  assert.equal(await p.locator('.gunTitle').textContent(),'复合弓')
 }
 for(const mode of process.argv.includes('--hall')?['hall']:process.argv.includes('--range')?['range']:['hall','range']){
  await p.goto(host.url+(mode==='hall'?'/?clean=1':'/?range=1'))
  await p.waitForFunction(()=>window.ready,null,{timeout:60000})
  await p.evaluate(mode=>{
   const draw=r.draw
   window.what={x:-8,y:0,z:-6.7,yaw:0,pitch:-.37,weapon:2}
   window.samples=[]
   let last=0
   r.draw=(s,dt,t)=>{
    const begin=performance.now()
    if(mode==='hall'){
     const loc={hp:100,id:0,vx:0,vz:0,vy:0,travel:0,pace:0,yaw:0,pitch:0,crouch:0,peek:0,bits:0,...what}
     const {yaw,pitch,weapon,drop}=loc
     const players=[loc]
     if(drop)for(let j=1;j<12;j++)players.push({...loc,id:j,x:loc.x+7*(j-6),y:loc.y-9+Math.abs(j-6)*.6,z:loc.z-20,drop:{stage:drop.stage}})
     s={play:true,loc,id:0,players,items:'',drops:[],yaw,pitch,ads:0,weapon,bits:0,melee:3,loading:0,pace:0,kick:0,sway:0,zone:{x:0,z:0,r:185}}
    }
    draw(s,dt,t)
    if(last)window.samples.push([s.loc?.drop?.stage??(s.reload?'reload':'idle'),begin-last,performance.now()-begin,s.weapon])
    last=begin
   }
  },mode)
  console.log(tag,mode,await p.evaluate(()=>r.stats.gpu?'WebGPU':'WebGL2'))
  if(mode==='hall'){
   await shot('hall')
   await p.evaluate(()=>Object.assign(what,{x:3.8,z:.4}))
   await shot('floor')
   if(process.argv.includes('--sweep')){
    // Near-identical angles must not swap between overlapping floor layers.
    for(let i=0;i<8;i++){
     await p.evaluate(i=>{what.yaw=(i-4)*.00019},i)
     await shot('floor'+i)
    }
    await p.evaluate(()=>{what.yaw=0})
   }
   await p.evaluate(()=>Object.assign(what,{weapon:3,pitch:-.12}))
   await shot('hammer')
   await p.evaluate(()=>{samples.length=0;Object.assign(what,{x:-30,y:43,z:85,pitch:-.69,drop:{stage:1,vx:0,vz:-2}})})
   await p.waitForTimeout(1200)
   for(const stage of [2,3]){await p.evaluate(s=>{what.drop.stage=s;what.y-=12},stage);await p.waitForTimeout(1400)}
   await shot('chute')
  }else{
   await p.waitForTimeout(800)
   await p.evaluate(()=>document.querySelector('canvas').requestPointerLock())
   if(process.argv.includes('--bow')){
    await p.keyboard.press(']')
    await shot('bow')
    assert.equal(await p.evaluate(()=>samples.at(-1)[3]),12)
    await p.mouse.down({button:'right'})
    await shot('bow-ads')
    await p.mouse.click(620,370,{delay:55})
    assert.equal(await p.locator('.rangeAmmo b').textContent(),'40')
    await p.mouse.down()
    await p.waitForSelector('#bowMeter[data-phase=ready]:not([hidden])')
    await shot('bow-draw')
    await p.keyboard.press('r')
    await p.mouse.up()
    await p.waitForTimeout(200)
    assert.equal(await p.locator('.rangeAmmo b').textContent(),'40')
    await p.mouse.down()
    await p.waitForSelector('#bowMeter[data-phase=ready]:not([hidden])')
    await p.mouse.up()
    await p.waitForFunction(()=>document.querySelector('.rangeReport dd')?.textContent==='1 / 1',null,{timeout:2500})
    assert.equal(await p.locator('.rangeAmmo b').textContent(),'39')
    assert.equal(await p.locator('.rangeReport dd').first().textContent(),'1 / 1')
    await p.mouse.up({button:'right'})
    await p.waitForTimeout(830)
    await p.locator('[data-mod="9"]').evaluate(el=>el.click())
    await p.mouse.down({button:'right'})
    await p.mouse.down()
    await p.waitForSelector('#bowMeter[data-phase=ready]:not([hidden])')
    await shot('bow-scope')
    await p.keyboard.press('r')
    await p.mouse.up()
    assert.equal(await p.locator('.rangeAmmo b').textContent(),'39')
    assert.equal(await p.locator('[data-mod="9"]').getAttribute('aria-pressed'),'true')
    await p.mouse.up({button:'right'})
   }
   const trials=process.argv.includes('--bow')?[]:process.argv.includes('--rack')?['1','2','3','4','5','6','7','8','9','0','=']:['1']
   for(const key of trials){
    await p.keyboard.press(key)
    await p.waitForTimeout(360)
    await p.mouse.click(620,370,{delay:100})
    await p.waitForTimeout(500)
    await p.evaluate(()=>samples.length=0)
    await p.keyboard.press('r')
    await p.waitForFunction(()=>window.samples.some(s=>s[0]==='reload')&&window.samples.at(-1)[0]==='idle',null,{timeout:6500}).catch(async e=>{await shot('failed');console.log(await p.evaluate(()=>[!!document.pointerLockElement,window.samples.at(-1),new Set(window.samples.map(s=>s[0])).size]));throw e})
    const result=await p.evaluate(()=>{
     const a=samples.filter(s=>s[0]==='reload'),ms=a.map(s=>s[1]).sort((x,y)=>x-y)
     return [a[0]?.[3],a.length,+ms[Math.floor(ms.length*.95)].toFixed(2),+ms.at(-1).toFixed(2)]
    })
    assert.equal(result[0],[4,9,0,1,8,7,5,10,6,2,11][trials.indexOf(key)])
    console.log('rack',key,result)
   }
   await shot('range')
  }
  console.log(await p.evaluate(()=>{
   const result={}
   for(const k of new Set(samples.map(s=>s[0]))){
    const data=samples.filter(s=>s[0]===k)
    const ms=j=>{const a=data.map(s=>s[j]).sort((x,y)=>x-y);return [.5,.95,1].map(f=>+a[Math.ceil(f*a.length)-1].toFixed(2))}
    result[k]=[data.length,ms(1),ms(2),data[0][3]]
   }
   return result
  }))
 }
 assert.deepEqual(issues.slice(0,4),[])
}finally{await browser?.close();await host.stop()}
