// Run via panel.cjs. Use the single-file HTML bootstrap, layout, game, controls,
// inventory and local authority. No signaling library, GPU or audio graph.
// Read in chunks to avoid duplicating the entire game archive in memory.
const budget=require('./budget.cjs')
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const tag=process.argv[2],shield=process.argv.includes('--shield'),simulate=process.argv.includes('--mock-lock')
assert(/^[\w-]+$/.test(tag))
const base='review/polish/'+tag
const log=data=>{console.log(JSON.stringify(data));fs.appendFileSync(base+'.jsonl',JSON.stringify({...data,at:new Date().toISOString()})+'\n')}
function extract(){
 const file=process.argv.find(v=>v.startsWith('--html='))?.slice(7)||process.cwd()+'.html'
 const fd=fs.openSync(file,'r')
 try{
  const read=(at,n)=>{const buf=Buffer.alloc(n);assert.equal(fs.readSync(fd,buf,0,n,at),n);return buf}
  const size=fs.fstatSync(fd).size,prefix=read(0,512000).toString('utf8').split('<script type="application/octet-stream"')[0]
  const head=prefix.slice(0,prefix.lastIndexOf('<script>'))
  const last=read(size-4200000,4200000).toString('utf8')
  const rack=['rack.png','sectors.jpg','fittings.png'].map(name=>{
   const target='<script type="application/octet-stream" data-asset="'+name+'"'
   for(let i=0;i<size;i+=1000000){
    const buf=read(i,Math.min(1000100,size-i)),pos=buf.indexOf(target)
    if(pos<0)continue
    const asset=read(i+pos,Math.min(8000000,size-i-pos)).toString('utf8')
    assert(asset.includes('</script>'),name)
    return asset.slice(0,asset.indexOf('</script>')+9)
   }
   throw Error('Missing '+name)
  }).join('')
  assert(head.includes('id="menu"'))
  const start='<script type="application/json" id="source">'
  const tail=last.split(start)[1]
  const modules=JSON.parse(tail.slice(0,tail.indexOf('</script>')))
  assert(modules['controls.mjs']&&modules['portable-core.mjs'])
  modules['base-stage.mjs']="export async function createBaseStage(){return {activate(){},suspend(){},draw(state){window.view=state},level:1,stats:{base:true}}}"
  modules['render.mjs']="export async function createRenderer(){return {draw(state){window.view=state},muzzle(){},shot(){},footing(){return 'stone'},level:1,stats:{}}}"
  modules['sound.mjs']="export const unlock=async()=>{},play=()=>{},baseAudio=play,musicVolume=play,primeField=unlock,balance=play,volume=play,listen=play,step=play,nearMiss=play,confirmedHit=play,postureSound=play"
  for(const name in modules)if(name.startsWith('vendor/'))delete modules[name]
  return head+rack+start+JSON.stringify(modules).replaceAll('<','\\u003c')+tail.slice(tail.indexOf('</script>'))
 }finally{fs.closeSync(fd)}
}
async function run(){
 let b
 try{
  await budget.startMonitor()
  const shell=path.resolve(require('./devcache.cjs').tmp,tag+'-input.html')
  fs.writeFileSync(shell,'<!doctype html><meta charset="utf-8">')
  b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--disable-gpu-shader-disk-cache','--disable-extensions','--no-first-run',...(shield?['--disable-background-networking','--disable-software-rasterizer','--renderer-process-limit=1','--js-flags=--max-old-space-size=96']:[])]}))
  // Use an explicit context. A convenience page owns its context, so
  // page.close would tear it down even when the user cancelled the prompt.
  const context=await b.newContext({viewport:{width:1280,height:720}})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,200))})
  await page.route(/^https?:/,route=>route.abort())
  await page.goto(pathToFileURL(shell).href)
  await page.evaluate(()=>{
   let captured=null
   const signal=el=>{captured=el;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
   Element.prototype.requestPointerLock=async function(){signal(this)}
   document.exitPointerLock=()=>signal(null)
  })
  if(simulate)await page.evaluate(()=>{
   let full=null
   const change=el=>{full=el;document.dispatchEvent(new Event('fullscreenchange'))}
   Object.defineProperties(document,{fullscreenEnabled:{value:true},fullscreenElement:{get:()=>full}})
   Element.prototype.requestFullscreen=async function(){change(this)}
   document.exitFullscreen=async()=>change(null)
   Object.defineProperty(navigator,'keyboard',{value:{
    lock:async list=>{if(!list.includes('Escape'))throw Error('missing Escape')},unlock(){}
   }})
  })
  await page.setContent(extract())
  const wait=fn=>page.waitForFunction(fn,null,{timeout:15000})
  await wait(()=>window.ready||!document.getElementById('recover').hidden)
  assert(await page.evaluate(()=>!!window.ready),JSON.stringify(errors))
  const on=()=>page.evaluate(()=>!!document.fullscreenElement&&document.getElementById('quickShield').dataset.state==='on')
  async function protect(selector){
   await page.click(selector,{timeout:3500})
   await page.waitForTimeout(280)
   const info=await page.evaluate(()=>({fullscreen:!!document.fullscreenElement,keyboard:document.getElementById('quickShield').dataset.state,hint:document.getElementById('quickShield').title}))
   log({test:'opt in',simulate,...info})
   assert(await on(),JSON.stringify(info))
  }
  if(shield){
   await protect('#quickShield')
   await page.keyboard.press('F1')
   await wait(()=>document.getElementById('settings').open)
   await page.keyboard.press('Escape')
   assert(!await page.locator('#settings').evaluate(el=>el.open))
   assert(await on())
  }
  await page.click('#create')
  await page.click('[data-entry=ground]')
  await page.click('#start')
  await wait(()=>window.view?.play&&document.pointerLockElement&&view.players[view.id]?.hp>0&&!view.spectating)
  await page.waitForTimeout(3900)
  const room=await page.evaluate(()=>JSON.parse(sessionStorage.f07).code)
  if(shield){
   await require('./shield-check.cjs')(page,wait,on,protect,log,base)
   assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.f07).code),room)
  }
  await page.keyboard.down('w');await page.keyboard.down('Shift');await page.keyboard.down('c');await page.keyboard.down('q')
  await wait(()=>view.loc.crouch>.75&&view.loc.peek<-.75)
  assert(!await page.evaluate(()=>view.run))
  log({test:'packed ground deployment, W + Shift + C + Q',pass:true})
  const [prompt]=await Promise.all([page.waitForEvent('dialog',{timeout:6000}),page.close({runBeforeUnload:true})])
  assert.equal(prompt.type(),'beforeunload')
  await prompt.dismiss()
  await wait(()=>view.play&&view.players[view.id]?.hp>0&&!view.spectating&&Math.abs(view.loc.peek)<.01&&view.loc.crouch<.01&&Math.hypot(view.loc.vx,view.loc.vz)<.01)
  assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.f07).code),room)
  for(const code of ['q','c','Shift','w'])await page.keyboard.up(code)
  log({test:'dismiss close request on isolated headless tab, neutral input, same local room',pass:true})
  await page.keyboard.press('F1');await page.click('#leaveMatch')
  await wait(()=>document.body.dataset.page==='home')
  assert(await page.evaluate(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true}))))
  if(shield){
   assert(await on(),'keyboard protection should survive the return to base')
   await page.click('#quickShield',{timeout:3500})
   await wait(()=>!document.fullscreenElement&&document.getElementById('quickShield').dataset.state!=='on')
   log({test:'kept keyboard lock in base, released on explicit opt-out',pass:true})
  }
  assert.deepEqual(errors,[])
  log({test:'packed inputs and leave, no renderer/audio/signaling',pass:true,errors:0})
 }finally{await b?.close();budget.stopMonitor()}
}
module.exports={extract}
if(process.argv.includes('--file-controls'))run().catch(err=>{console.error(err);process.exitCode=1})
