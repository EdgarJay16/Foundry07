// Exercise the shipped range HUD with real mouse actions in a private browser.
import {testHost} from '../cloud/test-host.mjs'
import {open} from './online-guard.cjs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const gl=process.argv.includes('--gl')
const tag=process.argv.find(x=>x.startsWith('--tag='))?.slice(6)??(gl?'gl':'gpu')
assert(/^[a-zA-Z0-9_-]+$/.test(tag))
const path=join(tmpdir(),'base-qa','sights-'+tag)
mkdirSync(path,{recursive:true})
const host=await testHost(false,!process.argv.includes('--release'))
let browser
try{
 browser=await open(true,{channel:gl?'msedge':'chrome'})
 const p=await browser.newPage({viewport:{width:1920,height:1080}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message.slice(0,146)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,146))})
 p.setDefaultTimeout(25000)
 await p.goto(host.url+'/?range=1'+(gl?'&gl=1':''))
 await p.waitForFunction(()=>window.ready&&document.querySelector('#practice'))
 const click=selector=>p.locator('#practice '+selector).first().click()
 const shot=name=>p.screenshot({path:join(path,name+'.jpg'),quality:94})
 for(const [id,mod,mag] of [[4,9,3],[4,21,2],[4,8,1.7],[2,8,1.7],[10,21,2],[9,9,3],[6,9,3]]){
  const label=id+'-'+mod
  await click('[data-gun="'+id+'"]')
  const sel='[data-mod="'+mod+'"]'
  if(await p.getAttribute(sel,'aria-pressed')!=='true')await click(sel)
  await click('[data-cmd=start]')
  await p.waitForFunction(()=>document.pointerLockElement)
  await p.waitForTimeout(460)
  await shot(label+'-hip')
  await p.mouse.down({button:'right'})
  await p.waitForFunction(mag=>Math.abs(window.r.cam.fov-68/mag)<.02,mag)
  await p.waitForTimeout(130)
  const {fov,x,y,glass}=await p.evaluate(()=>{
   const box=document.querySelector('#cross').getBoundingClientRect()
   const glass=document.querySelector('#cross .glass').getBoundingClientRect().width
   return {fov:r.cam.fov,x:box.x+box.width/2-innerWidth/2,y:box.y+box.height/2-innerHeight/2,glass}
  })
  assert(Math.abs(x)<1&&Math.abs(y)<1,'misaligned sight')
  assert(mag===3?glass>=400:mag===2?glass>=180:!glass)
  console.log(label,{fov,x,y,glass})
  await shot(label+'-aim')
  const motion=process.argv.includes('--motion')&&id===4
  if(motion){
   for(const key of ['q','e']){
    await p.keyboard.down(key)
    await p.waitForTimeout(425)
    await shot(label+'-'+key)
    await p.keyboard.up(key)
    await p.waitForTimeout(350)
   }
  }
  await p.mouse.down();await p.waitForTimeout(105)
  if(motion){
   await shot(label+'-burst')
   await p.waitForTimeout(495)
   await shot(label+'-climb')
  }
  await p.mouse.up()
  await shot(label+'-fire')
  await p.mouse.up({button:'right'})
  await p.waitForFunction(()=>Math.abs(window.r.cam.fov-68)<.04)
  if(motion){
   await p.waitForTimeout(550)
   await p.keyboard.down('x')
   await p.waitForFunction(mag=>Math.abs(window.r.cam.fov-68/mag)<.05,mag)
   await shot(label+'-x')
   await p.keyboard.up('x')
   await p.waitForFunction(()=>Math.abs(window.r.cam.fov-68)<.05)
  }
  await p.keyboard.press('Tab')
  await p.waitForFunction(()=>!document.pointerLockElement)
 }
 assert.deepEqual(errors,[])
 console.log('PASS hip, aim, shot, release',tag)
}finally{await browser?.close();host.stop()}
