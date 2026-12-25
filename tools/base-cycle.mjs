// Loopback only. One page, actual renderer, real rooms. Inject one missing mesh during the first gate.
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
const repeats=Number(process.argv.find(x=>x.startsWith('--cycles='))?.slice(9)||2)
assert(Number.isSafeInteger(repeats)&&repeats>=1&&repeats<=12)
const gl=process.argv.includes('--gl'),desktop=process.argv.includes('--desktop')
const href=gl?'/?gl=1':'/'
const path=join(tmpdir(),'base-qa',gl?'cycles-gl':'cycles')
mkdirSync(path,{recursive:true})
const local=await testHost(false,desktop)
let b
try{
 b=await open(true,{channel:gl?'msedge':'chrome'})
 const p=await b.newPage({viewport:{width:1440,height:810}})
 p.setDefaultTimeout(60000)
 const errors=[],events=[],counts=new Map()
 let deny=true,blocked=0
 p.on('crash',()=>errors.push('page crash'))
 p.on('pageerror',e=>{console.error(e.stack?.slice(0,460));errors.push(e.message.slice(0,160))})
 p.on('console',m=>{
  if(m.type()==='error'&&!m.text().match(/net::ERR_FAILED|QA_503|503 \(Service Unavailable\)/))errors.push(m.text().slice(0,176))
 })
 p.on('response',res=>{
  const path=new URL(res.url()).pathname
  if(res.status()>=400&&!path.endsWith('/w11.glb'))errors.push([res.status(),path])
  if(res.status()<300&&path.startsWith('/assets/'))counts.set(path,(counts.get(path)||0)+1)
 })
 await p.route('**/assets/w11.glb*',async route=>{
  if(deny){blocked++;await route.abort('failed')}
  else await route.continue()
 })
 await p.addInitScript(gl=>{
  localStorage.f07level=gl?'1':'2'
  localStorage.f07auto='0'
  window.runs=(Number(sessionStorage.runs)||0)+1;sessionStorage.runs=runs
  const NativeSocket=WebSocket
  window.WebSocket=class extends NativeSocket{
   constructor(...a){
    super(...a)
    this.addEventListener('message',e=>{
     if(typeof e.data!=='string')return
     const packet=JSON.parse(e.data)
     if(packet.event==='joined'){window.joins=(window.joins||0)+1;window.testSocket=this}
    })
   }
  }
 },gl)
 const shot=async tag=>p.screenshot({path:join(path,tag+'.jpg'),quality:90})
 const click=selector=>p.locator(selector).first().click()
 const inspect=async tag=>{
  const result=await p.evaluate(async tag=>{
   const sound=await import('/sound.mjs')
   const {textures,geometries}=r.renderer.info.memory,{base,gpu,resident,fps,scale,calls,ms}=r.stats
   const {loops,failed,interruptions,active,rate}=sound.diagnostics()
   return {tag,page:document.body.dataset.page,dialog:document.querySelector('dialog[open]')?.id, focus:document.activeElement.id,runs,device:window.original===r.renderer,gpu,base:!!base,resident,textures,geometries,
    fps,scale,calls,ms:Math.round(ms*10)/10,loops,failed:failed.length,interruptions,active,rate,
    music:sound.musicStatus().playing,ticks:document.querySelectorAll('#tape span').length}
  },tag)
  console.log('SAMPLE',JSON.stringify(result))
  assert.equal(result.runs,1,'navigation replaced document')
  assert.equal(result.device,true,'renderer replaced')
  assert.equal(result.interruptions,0)
  assert.equal(result.failed,0)
  assert.equal(result.rate,48000)
  events.push(result)
  return result
 }
 async function home(tag){
  await p.waitForFunction(()=>{
   if(document.body.dataset.page!=='home'||!window.r.stats.base||!document.querySelector('#loading').hidden)return false
   return window.soundTest.musicStatus().playing
  })
  const sample=await inspect(tag)
  assert.equal(sample.ticks,0)
  assert.equal(await p.inputValue('#name'),'QA7')
 }
 async function active(){
  await p.waitForFunction(()=>document.body.dataset.page==='play'&&!window.r.stats.base&&
    document.querySelector('#loading').hidden&&document.querySelector('#plate')?.textContent==='50'&&
    window.soundTest.diagnostics().loops===6)
  await p.waitForTimeout(745)
  assert.equal(await p.getAttribute('body','data-page'),'play')
 }
 await p.goto(local.url+href)
 await p.waitForFunction(()=>window.ready&&window.r?.stats.base)
 await p.evaluate(async()=>{window.original=r.renderer;window.soundTest=await import('/sound.mjs')})
 await p.fill('#name','QA7')
 await click('[data-map=train]')
 await home('boot')
 for(let cycle=0;cycle<repeats;cycle++){
  for(const map of ['train','school','foundry']){
   const tag=cycle+'-'+map
   await click('[data-map='+map+']')
   await home(tag+'-selected')
   await click('#create')
   await p.waitForSelector('#start:enabled')
   await click('#start')
   if(deny){
    await p.waitForSelector('#recover:not([hidden]) #retry')
    assert.equal(blocked,2,'first request and one retry')
    await shot('retry')
    deny=false
    await click('#retry')
   }
   try{await active()}
   catch(e){await inspect('start-error');await shot('start-error');throw e}
   assert.deepEqual(errors,[])
   const q=await inspect(tag)
   assert.equal(q.ticks,15)
   assert(!q.base&&!q.music)
   if(cycle===0)await shot(map)
   if(cycle===0&&map==='school'){
    const joins=await p.evaluate(()=>{testSocket.close(1000,'simulated disconnect');return window.joins})
    await p.waitForFunction(count=>window.joins>count,joins)
    await p.waitForTimeout(350)
    assert.equal((await inspect('restore')).ticks,15)
   }
   await p.keyboard.press('F1')
   try{await p.waitForSelector('#settings[open]',{timeout:3500})}
   catch(e){await inspect('menu-error');await shot('menu-error');throw e}
   await click('#leaveMatch')
   await home(tag+'-return')
  }
  await click('#enterRange')
  await p.waitForSelector('#practice')
  await p.waitForTimeout(510)
  const q=await inspect(cycle+'-practice')
  assert.equal(q.ticks,15)
  if(cycle===0)await shot('range')
  await p.evaluate(()=>{if(document.pointerLockElement)document.exitPointerLock()})
  await click('#practice [data-cmd=leave]')
  await home(cycle+'-retire')
 }
 assert.deepEqual(errors,[])
 console.log('PASS',repeats,'cycles across 3 real maps and range, recovery, audio, single device. Assets:',counts.size)
}finally{
 await b?.close();local.stop()
}
