// Opt-in headless test with two isolated pages, a real tunnel and no desktop inputs.
const {chromium}=require('playwright'),{once}=require('node:events')
const {extract}=require('./file-controls.cjs'),budget=require('./budget.cjs')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const fs=require('node:fs'),assert=require('node:assert/strict')
const tag=process.argv[2]
assert(process.argv.includes('--friends-public')&&/^[a-z0-9_-]+$/i.test(tag))
const base='review/polish/'+tag
function log(test,fields={}){
 const line=JSON.stringify({test,...fields})
 console.log(line);fs.appendFileSync(base+'.jsonl',line+'\n')
}
async function test(){
 await budget.startMonitor()
 process.env.F07_PRIVATE_HOST='1'
 const {server}=await import('../server.mjs')
 if(!server.listening)await once(server,'listening')
 let browser,errors=0
 try{
  browser=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-gpu-shader-disk-cache','--mute-audio','--disable-extensions','--disable-background-timer-throttling','--disable-renderer-backgrounding','--no-first-run']}))
  const make=async()=>{
   const page=await browser.newPage({viewport:{width:1280,height:720}})
   page.on('pageerror',e=>{errors++;console.error(e.name,e.message.split('://')[0].slice(0,90))})
   page.on('console',m=>{if(m.type()==='error')errors++})
   await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.testValue=value}})
    let capture=null
    Object.defineProperty(document,'pointerLockElement',{get:()=>capture})
    const signal=el=>{capture=el;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
    Element.prototype.requestPointerLock=async function(){signal(this)}
    document.exitPointerLock=()=>signal(null)
    const Native=window.WebSocket
    window.recv=0;window.joins=0
    if(window.RTCPeerConnection){
     const NativePC=window.RTCPeerConnection
     window.RTCPeerConnection=class extends NativePC{
      createDataChannel(...args){
       const channel=super.createDataChannel(...args)
       window.testChannel=channel
       channel.addEventListener('message',e=>{
        if(e.data==='ready')return
        const m=JSON.parse(e.data)
        if(m.event==='joined'){window.joins++;window.testId=m.id}
        if(m.event==='frame')window.recv++
       })
       return channel
      }
     }
    }
    window.WebSocket=class extends Native{
     constructor(...args){super(...args);window.testSocket=this
      this.addEventListener('message',e=>{const m=JSON.parse(e.data)
       if(m.event==='frame')window.recv++
       if(m.event==='joined'){window.testId=m.id;window.joins++}
      })
     }
    }
   })
   return page
  }
  const owner=await make(),guest=await make()
  await owner.route('**/render.mjs',r=>r.fulfill({contentType:'text/javascript',body:"export async function createRenderer(){return {draw(q){window.view=q},muzzle(){},shot(){},footing(){return 'stone'},level:1,stats:{}}}"}))
  await owner.route('**/sound.mjs',r=>r.fulfill({contentType:'text/javascript',body:"export const unlock=async()=>{},play=()=>{},balance=play,volume=play,listen=play,step=play,nearMiss=play,confirmedHit=play,postureSound=play"}))
  await owner.goto('http://127.0.0.1:'+server.address().port+'/?friends=1')
  await owner.click('#create')
  await owner.waitForFunction(()=>document.querySelector('#copy.friendsReady'),null,{timeout:59000})
  await owner.click('#copy')
  const invite=await owner.evaluate(()=>testValue)
  const {linkTarget}=await import('../public/friends.mjs')
  const invitation=linkTarget(invite)
  assert(/^F07Y1:/.test(invitation))
  const file=path.resolve(require('./devcache.cjs').tmp,tag+'.html')
  fs.writeFileSync(file,'<!doctype html><meta charset="utf-8">')
  await guest.goto(pathToFileURL(file).href)
  await guest.setContent(extract())
  await guest.click('#join')
  await guest.fill('#code','F07Y1:BAD:invalid.local:broken')
  assert(await guest.isDisabled('#submit'))
  await guest.fill('#code','ABCDEF')
  assert(!await guest.isDisabled('#submit'))
  await guest.evaluate(text=>{
   const data=new DataTransfer();data.setData('text/plain',text)
   document.getElementById('code').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,cancelable:true}))
  },invite)
  assert(!await guest.isDisabled('#submit'))
  assert.equal(await guest.inputValue('#code'),invitation.split(':')[1])
  await guest.click('#submit')
  await guest.waitForFunction(()=>window.testId===1&&document.body.dataset.page==='lobby')
  await owner.waitForFunction(()=>document.querySelectorAll('.slot.live').length===1)
  const direct=await guest.evaluate(()=>window.testChannel?.readyState==='open')
  log('local owner, valid invitation pasted in offline guest',{direct,pass:true})
  await owner.waitForTimeout(420)
  await owner.screenshot({path:base+'-lobby.jpg',quality:92})
  await owner.click('#start')
  await guest.waitForFunction(()=>window.recv>6&&view.play)
  const before=await guest.evaluate(()=>recv)
  await guest.evaluate(()=>window.testChannel?.readyState==='open'?testChannel.close():testSocket.close())
  await guest.waitForFunction(n=>window.testId===1&&window.joins===2&&recv>n+3&&sessionStorage.f07&&view.play,before,{timeout:31000})
  const relay=await guest.evaluate(()=>window.testSocket.readyState===1)
  assert(relay)
  log('guest automatic reconnect and resumed frames',{relay,pass:true,errors})
  assert.equal(errors,0)
 }finally{await browser?.close();budget.stopMonitor();server.close()}
}
test().then(()=>process.exit(0),e=>{console.error(e.message.split('://')[0].slice(0,245));process.exit(1)})
