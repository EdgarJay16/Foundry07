// Verify real map hand-offs, bilingual recon, cameras and keyboard navigation.
// No rooms are created. Use --live with the deployed HTTPS address to test online.
import {strict as assert} from 'node:assert'
import {isIPv4} from 'node:net'
import {join} from 'node:path'
import {output} from './output.mjs'
import {open} from '../tools/online-guard.cjs'
import {testHost} from './test-host.mjs'
const ip=process.argv[2]
if(ip)assert(isIPv4(ip))
const local=ip?null:await testHost()
let browser
try{
 browser=await open(true)
 const errors=[],p=await browser.newPage({viewport:{width:1366,height:768}})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))})
 p.on('response',res=>{if(res.status()>=400)errors.push([res.status(),res.url()])})
 await p.addInitScript(()=>{
  localStorage.f07level='2'
  const raf=requestAnimationFrame.bind(window)
  window.requestAnimationFrame=f=>setTimeout(()=>raf(f),28)
 })
 p.setDefaultTimeout(16000)
 const shot=async tag=>{
  await p.waitForTimeout(450)
  await p.screenshot({path:join(output,(ip?'online':'local')+'-recon-'+tag+'.jpg'),quality:92})
 }
 const ready=()=>p.waitForFunction(()=>window.ready,null,{timeout:120000})
 await p.goto(local?.url||'https://'+ip+'/',{waitUntil:'commit'})
 await ready()
 const title=await p.title()
 console.log('Client',title)
 await shot('home')
 await p.fill('#name','RECON')
 for(const [map,count,cn,en] of [['foundry',8,'铸造厂 07','Foundry 07'],['school',8,'白桦教学楼','Birch Academy'],['train',4,'海峡特快','Strait Express']]){
  const before=p.url()
  await p.click('[data-map="'+map+'"]')
  if(map==='train')await p.click('[data-target="30"]')
  assert.equal(p.url(),before,'Selector reloaded scene before entering recon')
  await p.click(map==='school'?'#operations [data-page=field]':'.readBrief')
  if(map!=='foundry')await p.waitForURL(u=>u.searchParams.get('map')===map)
  await ready()
  await p.waitForSelector('.reconPanel')
  assert.equal(await p.textContent('.placeTitle'),cn)
  assert.equal(await p.locator('[data-location]').count(),count)
  if(map==='train')assert.match(await p.textContent('.reconPanel dl'),/30/)
  if(map==='school')assert.match(await p.textContent('.reconPanel dl'),/36/)
  const fit=async name=>{
   const m=await p.evaluate(()=>{
    const menu=document.querySelector('#menu')
    return {extra:menu.scrollHeight-menu.clientHeight,h:menu.scrollWidth-menu.clientWidth,overlap:menu.getBoundingClientRect().top-document.querySelector('#bar').getBoundingClientRect().bottom}
   })
   if(m.extra>2||m.h>1||m.overlap<0)console.log('layout',map,name,m)
   assert(m.h<=1&&m.overlap>=-1,'Clipped '+name)
  }
  await fit('overview')
  await shot(map)
  await p.keyboard.press('ArrowLeft')
  assert.equal(await p.locator('[data-location][aria-pressed=true]').getAttribute('data-location'),String(count-1))
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.getAttribute('[data-overview]','aria-pressed'),'true')
  const visited=new Set()
  for(let i=0;i<count;i++){
   await p.click('[data-location="'+i+'"]')
   const name=await p.textContent('.placeTitle')
   await fit(name)
   assert.equal(name,await p.locator('[data-location][aria-pressed=true]').evaluate(n=>n.lastChild.textContent))
   await p.waitForTimeout(380)
   visited.add(await p.evaluate(()=>r.cam.position.toArray().join(',')))
   if(!ip&&(i>=6||map==='foundry'&&(i===2||i===3)))await shot(map+i)
  }
  assert.equal(visited.size,count)
  await p.click('[data-overview]')
  await p.click('#lang')
  assert.equal(await p.textContent('.placeTitle'),en)
  await fit('en');await shot(map+'-en')
  await p.setViewportSize({width:1280,height:720})
  await p.waitForTimeout(320)
  await fit('en-720')
  await p.click('#lang')
  await p.setViewportSize({width:1366,height:768})
  await p.click('#home')
  assert.equal(await p.inputValue('#name'),'RECON')
  if(map==='train')assert.equal(await p.getAttribute('[data-target="30"]','aria-pressed'),'true')
  console.log('PASS',map,count,'distinct cameras, bilingual overview, keyboard, return and selection')
 }
 assert.deepEqual(errors,[])
 console.log('PASS no client or HTTP errors')
}finally{await browser?.close();local?.stop()}
