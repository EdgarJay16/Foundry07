// Visual and interaction regression. Run after cloud/build.py --stage.
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {join,resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
const args=new Set(process.argv.slice(2))
const out=resolve(tmpdir(),'base-qa',args.has('--gl')?'gl':'gpu')
mkdirSync(out,{recursive:true})
const host=await testHost(false,args.has('--desktop'))
const errors=[],warnings=[],models=new Set()
let b
try{
 b=await open(true,{channel:args.has('--edge')?'msedge':'chrome'})
 const p=await b.newPage({viewport:{width:1600,height:900}})
 p.setDefaultTimeout(46000)
 p.on('console',m=>{
  if(m.type()==='error')errors.push(m.text().slice(0,180))
  if(m.type()==='warning'&&warnings.length<5)warnings.push(m.text().slice(0,128))
 })
 p.on('pageerror',e=>errors.push(e.message.slice(0,130)))
 p.on('response',res=>{
  const path=new URL(res.url()).pathname
  if(path.endsWith('.glb'))models.add(path)
  if(res.status()>=400)errors.push([res.status(),path])
 })
 p.on('crash',()=>errors.push('page terminated'))
 const shot=async(name,ms=430)=>{
  if(ms)await p.waitForTimeout(ms)
  await p.screenshot({path:join(out,name+'.jpg'),quality:90})
 }
 const click=selector=>p.locator(selector).first().click()
 const sound=()=>p.evaluate(async()=>(await import('/sound.mjs')).musicStatus())
 const follow=async(id)=>{
  const el=p.locator('#'+id)
  await el.waitFor({state:'visible'})
  const rect=await el.boundingBox(),v=p.viewportSize()
  assert(rect.x>v.width*.52&&rect.y>v.height*.62&&rect.x+rect.width<=v.width+1&&rect.y+rect.height<=v.height+1,JSON.stringify(rect))
  assert(await el.evaluate(e=>{
   const r=e.getBoundingClientRect()
   return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),id+' blocked')
 }
 await p.addInitScript(()=>{localStorage.f07level='2'})
 // Hold just the first bay asset so even a warm machine captures the settled logo.
 let held=false
 await p.route('**/assets/*.glb*',async route=>{
  if(!held){held=true;await new Promise(resolve=>setTimeout(resolve,1030))}
  await route.continue()
 })
 await p.goto(host.url+(args.has('--gl')?'/?gl':'/'),{waitUntil:'domcontentloaded'})
 await shot('loading',800)
 assert(await p.evaluate(()=>{const e=document.querySelector('.loadPanel');return e.scrollWidth<=e.clientWidth+1}),'Logo overflows the loader')
 await p.waitForFunction(()=>window.ready&&window.r?.stats.base)
 await shot('home',700)
 await follow('create')
 const count=models.size
 for(const map of ['school','train','foundry']){
  await click('[data-map='+map+']')
  await p.waitForTimeout(320)
  assert(await p.evaluate(()=>!!window.r?.stats.base&&document.getElementById('loading').hidden))
  assert.equal(models.size,count)
 }
 await p.evaluate(async()=>{window.qaMusic=(await import('/sound.mjs')).musicStatus})
 await p.waitForFunction(()=>{const s=window.qaMusic();return s.playing&&s.position>.25})
 const first=await sound()
 console.log('first sound',first,'base models',count)
 await click('#options')
 await shot('display')
 await click('#tab-sound')
 await shot('sound')
 await click('#tab-controls')
 await shot('keys')
 await click('#done')
 await click('#lang')
 await click('[data-map=train]')
 await shot('trainEN')
 if(!args.has('--short')){
  for(const [width,height] of [[1280,720],[1024,640],[864,550],[1920,1080]]){
   await p.setViewportSize({width,height})
   await shot('en'+width,350)
   await follow('create')
  }
  await p.setViewportSize({width:1600,height:900})
 }
 await click('#lang')
 await click('#join')
 await shot('join')
 await click('#back')
 await click('#operations [data-page=customize]')
 await shot('operator')
 await click('#operations [data-page=arsenal]')
 await shot('armory',800)
 if(!args.has('--short')){
  for(const [width,height] of [[1280,720],[1024,640],[864,550]]){
   await p.setViewportSize({width,height})
   await shot('armory'+width,260)
   const rect=await p.locator('.armList [data-item]').last().boundingBox()
   assert.ok(rect.y+rect.height<height-28,JSON.stringify(rect))
  }
  await p.setViewportSize({width:1600,height:900})
 }
 await click('#operations [data-page=home]')
 await click('[data-map=foundry]')
 await click('#create')
 await p.waitForSelector('#start')
 await shot('lobby')
 await follow('start')
 assert((await sound()).position>first.position)
 await click('#back')
 await click('[data-map=train]')
 await click('#create')
 await p.waitForSelector('#start')
 await click('#start')
 await shot('deploy',165)
 await p.waitForFunction(()=>!document.querySelector('#hud').hidden&&!window.r.stats.base)
 await shot('action',1310)
 assert.equal((await sound()).playing,false)
 const ignored=await p.evaluate(()=>['contextmenu','auxclick','mousedown'].map((kind,i)=>!document.getElementById('world').dispatchEvent(new MouseEvent(kind,{button:i?4:2,bubbles:true,cancelable:true}))))
 assert(ignored.every(Boolean),'right click and side mouse button consumed')
 console.log('combat sound',await sound(),'loaded models',models.size,'guard',ignored)
 assert(models.size>count)
 console.log('result path',out,'warnings',warnings)
 assert.deepEqual(errors,[])
}finally{
 if(errors.length)console.error(errors.slice(0,8))
 await b?.close()
 host.stop()
}
