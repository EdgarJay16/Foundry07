// Opt-in HTTPS smoke test. Use fresh in-memory browser contexts, no personal data.
require('./devcache.cjs')
const assert=require('node:assert/strict'),fs=require('node:fs')
const {once}=require('node:events')
const {execFileSync}=require('node:child_process')
const mode=process.argv[2],log=process.argv[3]
assert(['--hosted','--mirror'].includes(mode)&&/^[a-z0-9_-]+$/.test(log))
const output='review/polish/'+log
function record(obj){console.log(JSON.stringify(obj));fs.appendFileSync(output+'.jsonl',JSON.stringify(obj)+'\n')}
function reserve(){
 const r=JSON.parse(execFileSync(process.env.F07_PY||'python',['tools/reserve.py'],{windowsHide:true}))
 if(r.physical<1.1||r.commit<1.3||r.disk<1.7)throw Error('Low system reserve')
}
let browser,server
async function run(){
 reserve()
 const {website}=await import('../public/friends.mjs')
 let url=website,errors=0
 if(mode==='--mirror'){
  process.env.F07_PRIVATE_HOST='1';process.env.F07_SHARE_SITE='1'
  server=(await import('../server.mjs')).server
  if(!server.listening)await once(server,'listening')
  url='http://127.0.0.1:'+server.address().port+'/?friends=1'
 }
 browser=await require('./online-guard.cjs').open()
 async function enter(address,role){
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('pageerror',e=>{errors++;record({role,error:e.name})})
  page.on('response',r=>{if(r.status()>=400)record({role,path:new URL(r.url()).pathname.slice(0,65),status:r.status()})})
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>window.invitation=v}})
   let lock=null
   Object.defineProperty(document,'pointerLockElement',{get:()=>lock})
   const capture=el=>{lock=el;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
   Element.prototype.requestPointerLock=async function(){capture(this)}
   document.exitPointerLock=()=>capture(null)
  })
  await page.route(/\/render\.m?js$/,route=>route.fulfill({contentType:'text/javascript',body:"export async function createRenderer(){return {draw(v){window.view=v},muzzle(){},shot(){},footing(){return 'stone'},level:1,stats:{}}}"}))
  await page.route(/\/sound\.m?js$/,route=>route.fulfill({contentType:'text/javascript',body:"export const unlock=async()=>{},play=()=>{},balance=play,volume=play,listen=play,step=play,nearMiss=play,confirmedHit=play,postureSound=play"}))
  const res=await page.goto(address,{waitUntil:'commit',timeout:36000})
  record({role,status:res.status(),https:address.startsWith('https:')})
  assert.equal(res.status(),200)
  await page.waitForFunction(()=>window.ready,null,{timeout:60000})
  return page
 }
 const owner=await enter(url,'owner')
 await owner.click('#create')
 await owner.waitForFunction(()=>document.querySelector('#copy:enabled'),null,{timeout:60000})
 await owner.click('#copy')
 const link=await owner.evaluate(()=>window.invitation)
 assert(/^https:\/\/.+\/#join=/.test(link))
 reserve()
 const guest=await enter(link,'guest')
 assert.equal(await guest.locator('#code').inputValue(),await owner.locator('#copy').textContent())
 await guest.click('#submit')
 await guest.waitForFunction(()=>document.body.dataset.page==='lobby')
 await owner.waitForFunction(()=>document.querySelectorAll('.slot.live').length===1)
 record({test:'browser room and URL join',mode,pass:true})
 await owner.click('#start')
 await guest.waitForFunction(()=>window.view?.play&&view.players.length===6)
 record({test:'match running',mode,players:6,errors})
 if(process.argv.includes('--bag')){
  await owner.waitForFunction(()=>view.play&&document.pointerLockElement&&view.weapon===3)
  await owner.waitForTimeout(2850)
  await owner.keyboard.down('w')
  try{
   for(let i=0;i<27;i++){
    if(await owner.evaluate(()=>view.weapon!==3))break
    await owner.keyboard.press('f')
    await owner.waitForTimeout(125)
   }
  }finally{await owner.keyboard.up('w')}
  const weapon=await owner.evaluate(()=>view.weapon)
  assert.notEqual(weapon,3)
  record({weapon,knifeHint:await owner.evaluate(()=>document.querySelector('#message')?.textContent.includes('仅携带战术刀'))})
  const time=await owner.evaluate(()=>performance.now())
  await owner.keyboard.press('b')
  const thumb=owner.locator('#backpack .bagRack .preview').first()
  await thumb.waitFor({state:'visible',timeout:5500})
  const check=async label=>{
   const status=await thumb.evaluate((el,t)=>{
    const res=performance.getEntriesByType('resource').find(e=>e.name.endsWith('/rack.png'))
    return {atMs:Math.round(performance.now()-t),loaded:!!res,css:getComputedStyle(el).backgroundImage.includes('rack.png'),
     requestMs:Math.round(res?.duration||0),width:el.clientWidth,height:el.clientHeight}
   },time)
   record({label,...status})
   await owner.locator('#backpack').screenshot({path:output+'-'+label+'.jpg',quality:95})
   return status
  }
  await check('first')
  await owner.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/rack.png')),null,{timeout:14000})
  await owner.waitForTimeout(500)
  const done=await check('loaded')
  assert(done.css&&done.loaded&&done.width>0&&done.height>0)
 }
 assert.equal(errors,0)
}
run().then(()=>0,e=>{record({error:e.name,detail:e.message.split('://')[0].slice(0,100)});return 1}).then(async code=>{
 await browser?.close();server?.close();process.exit(code)
})
