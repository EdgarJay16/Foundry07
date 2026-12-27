import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {tmp} from './devcache.cjs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const host=await testHost(false,true)
let browser
try{
 browser=await open(true)
 const p=await browser.newPage({viewport:{width:1440,height:810}}),errors=[]
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,500));errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,100))})
 p.on('response',r=>{if(r.status()>=400)console.error(r.url(),r.status())})
 await p.addInitScript(()=>{window.firstLaunch=performance.timeOrigin})
 async function capture(name){
  await p.waitForTimeout(550)
  await p.screenshot({path:join(tmp,'dispatch-'+name+'.jpg'),quality:92})
 }
 for(const lang of ['zh','en']){
  if(lang==='en')await p.addInitScript(()=>localStorage.f07lang='en')
  await p.goto(host.url+'/')
  await p.waitForFunction(()=>window.ready||document.querySelector('.zoneHero'),null,{timeout:40000})
  const identity=await p.evaluate(()=>window.firstLaunch)
  await p.waitForSelector('#loading',{state:'hidden',timeout:30000})
  const click=selector=>p.click(selector)
  await capture(lang+'-home')
  const hero=p.locator('.zoneHero')
  await hero.click()
  await capture(lang+'-atlas')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('Enter')
  assert.equal(await p.getAttribute('[data-map=school]','aria-pressed'),'true')
  await click('[data-map=tide]')
  assert.equal(await p.locator('.mapBrief').textContent(),'')
  await click('.zoneInfo')
  await capture(lang+'-rules')
  assert.match(await p.textContent('.zoneRules'),/强化|Augment/)
  await p.keyboard.press('Escape')
  await p.waitForSelector('.zoneRules',{state:'hidden'})
  for(const [w,h,zone] of [[1920,1080,'tide'],[1280,720,'relay'],[1024,600,'train'],[900,620,'school'],[1440,810,'foundry']]){
   await p.setViewportSize({width:w,height:h})
   await click('[data-map="'+zone+'"]')
   await capture(lang+'-'+zone)
   const issues=await p.evaluate(()=>[...document.querySelectorAll('.zoneBoard button,.zoneName,.zoneMode,.zoneName b')].filter(el=>el.offsetWidth&&((el.scrollWidth>el.offsetWidth+3&&!el.classList.contains('zoneHero'))||el.getBoundingClientRect().top<0||el.getBoundingClientRect().bottom>innerHeight)).map(el=>el.textContent))
   assert.deepEqual(issues,[])
   if(zone==='train')await click('[data-target="10"]')
  }
  await hero.click();await p.keyboard.press('Escape')
  assert.equal(await p.locator('.zoneAtlas').isVisible(),false)
  assert.equal(await p.evaluate(()=>window.firstLaunch),identity)
  assert.equal(await p.evaluate(()=>r.stats.base),true)
  assert.equal(p.url(),host.url+'/')
  console.log('base only',lang)
 }
 assert.deepEqual(errors,[])
}finally{await browser?.close();await host.stop()}
