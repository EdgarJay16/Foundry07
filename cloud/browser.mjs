import {output} from './output.mjs'
// Full cloud client UI on loopback, separate from renderer and audio soak tests.
import {testHost} from './test-host.mjs'
import {open} from '../tools/online-guard.cjs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const host=await testHost()
const train=process.argv.includes('--train'),school=!train&&process.argv.includes('--school')
const fall=process.argv.includes('--fall'),single=fall&&process.argv.includes('--one')
const arena=train?'train':school?'school':'foundry'
const local=process.argv.includes('--private-output')
let b,db
try{
 b=await open()
 const errors=[],out=resolve(output)
 const photo=file=>local?resolve('review/polish','interface-'+arena+'-'+file):join(out,file)
 db=new DatabaseSync(join(host.data,'events.sqlite'),{readOnly:true})
 const events=()=>db.prepare('select body from events').all().map(r=>JSON.parse(r.body))
 const page=async url=>{
  const p=await b.newPage({viewport:{width:1366,height:768}})
  p.setDefaultTimeout(13500)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,110))})
  await p.addInitScript(()=>{
   // Observe only this isolated page's real loopback socket. Close once
   // during a match to exercise the ordinary reconnect path.
   window.WebSocket=class extends WebSocket{
    constructor(...args){
     super(...args)
     const observe=window.qaDecoder?.()
     window.qaSocket=this
     window.qaConnections=(window.qaConnections||0)+1
     this.addEventListener('message',e=>{
      const packet=JSON.parse(e.data)
      if(this.qaStall==='all'||this.qaStall==='world'&&['frame','state'].includes(packet.event)){
       e.stopImmediatePropagation()
       return
      }
      if(packet.event==='joined'){window.qaSeat=packet.id;window.qaJoinCount=window.qaConnections}
      if(packet.event==='frame'||packet.event==='state')window.qaHost=packet.host
      if(packet.event==='state')window.qaRoster=packet.players.map(q=>q.online)
      if(packet.event==='frame'){
       const row=observe?.(packet).players[window.qaSeat]
       if(row)window.qaPoint={x:row.x,y:row.y,z:row.z,hp:row.hp,round:packet.round}
      }
      if(packet.event==='frame'||packet.event==='state')window.qaTime=packet.time
     })
    }
   }
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.invite=value}})
   let lock=null
   Object.defineProperty(document,'pointerLockElement',{get:()=>lock})
   Element.prototype.requestPointerLock=async function(){lock=this;document.dispatchEvent(new Event('pointerlockchange'))}
   document.exitPointerLock=()=>{lock=null;document.dispatchEvent(new Event('pointerlockchange'))}
  })
  for(const [path,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
   // Keep the real wire, replay, GUI and launch gate. Browser draw tests run separately.
   await p.route('**/'+path+'.mjs',r=>r.fulfill({contentType:'application/javascript',body:
    "import {arenaName} from './arena.mjs';export async function "+entry+"(){return {activate(){},suspend(){},draw(v){window.view=v},muzzle(){},shot(){},footing(){return 'stone'},level:2,stats:{base:"+(path==='base-stage')+",gpu:true,train:arenaName==='train',school:arenaName==='school',scale:1,calls:501,ms:8}}}"}))
  }
  await p.route('**/sound.mjs',r=>r.fulfill({contentType:'application/javascript',body:"export const unlock=async()=>{},play=()=>{},balance=play,step=play,volume=play,listen=play,nearMiss=play,confirmedHit=play,postureSound=play,baseAudio=play,musicVolume=play,primeField=unlock"}))
  await p.goto(url)
  await p.evaluate(async()=>{window.qaDecoder=(await import('/wire.mjs')).decoder})
  await p.waitForFunction(()=>window.ready,null,{timeout:13000})
  return p
 }
 const owner=await page(host.url+(train?'/?map=train':school?'/?map=school':''))
 const allow=owner.locator('#menu [data-allow-diag]')
 assert.equal(await allow.count(),1)
 assert.equal(await allow.isChecked(),false)
 await owner.evaluate(()=>f07Diagnostics.fault('context-lost','render',98))
 await owner.waitForTimeout(300)
 assert.equal(events().length,0)
 await owner.click('#lang');await owner.click('#lang')
 assert.equal(await allow.count(),1)
 await allow.check()
 await owner.click('#options')
 await owner.click('[data-setting-page="diagnostics"]')
 await owner.locator('#settings [data-report] button').click()
 await owner.waitForFunction(()=>document.querySelector('#settings [data-report] button').textContent==='已收到')
 await owner.screenshot({path:photo('settings-test.jpg')})
 await owner.click('#done')
 await owner.evaluate(()=>window.dispatchEvent(new ErrorEvent('error',{error:new TypeError('private data'),filename:location.origin+'/game.mjs?secret',lineno:10})))
 if(train){
  assert.equal(await owner.getAttribute('.maps [aria-pressed=true]','data-map'),'train')
  await owner.click(single?'[data-target="1"]':'[data-target="10"]')
 }
 await owner.click('#create')
 await owner.waitForSelector('#copy:enabled')
 await owner.click('#copy')
 const link=await owner.evaluate(()=>window.invite)
 assert(link.startsWith(host.url+'/#join='))
 assert.equal(new URL(link).hash.startsWith('#join=B'),train)
 const guest=await page(school||train?host.url:link)
 if(school||train){
  await guest.click('#join')
  await guest.fill('#code',new URL(link).hash.slice(6))
 }
 await guest.click('#submit')
 await guest.waitForSelector('.slot.live')
 if(school||train)assert.equal(new URL(guest.url()).searchParams.get('map'),arena)
 await owner.waitForSelector('.slot.live')
 const stall=async kind=>{
  const initial=await guest.evaluate(mode=>{
   const s=window.qaSocket
   s.qaStall=mode
   // A half-open browser socket may linger in CLOSING well beyond seat expiry.
   window.qaFrozen=s
   s.close=()=>{window.qaRequestedClose=true}
   return {seat:window.qaSeat,n:window.qaConnections,t:window.qaTime}
  },kind)
  const t=Date.now()
  await guest.waitForFunction(i=>window.qaJoinCount>i.n&&window.qaSocket.readyState===1&&window.qaSeat===i.seat&&
   (window.qaFrozen.qaStall==='all'||window.qaTime>i.t),initial,{timeout:11800})
  await guest.waitForTimeout(250)
  assert.deepEqual(await guest.evaluate(()=>[window.qaConnections,!!window.qaRequestedClose,window.qaSeat]),[initial.n+1,true,initial.seat])
  console.log(arena,kind,'stall resumed in',Date.now()-t,'ms')
 }
 if(process.argv.includes('--stall'))await stall('all')
 const extra=[],capacity=train?2:school?4:12
 if(process.argv.includes('--crowd')){
  assert(!train)
  for(let n=2;n<capacity;n++){
   const seat=await page(link)
   await seat.fill('#name','QA '+n)
   await seat.click('#submit')
   await seat.waitForFunction(id=>window.qaSeat===id,n)
   extra.push(seat)
  }
  await owner.waitForFunction(n=>window.qaRoster.length===n&&qaRoster.every(Boolean),capacity)
  assert.deepEqual(await owner.locator('.slots .slot span').allTextContents(),Array.from({length:capacity},(_,i)=>String(i+1).padStart(2,'0')))
  assert(await owner.locator('.roomColumn').evaluate(col=>col.scrollHeight<=col.clientHeight+1),'Full roster clipped at 1366×768')
 }
 await owner.click('#start')
 await guest.waitForFunction(n=>window.view?.play&&view.players.length===n,capacity)
 await owner.waitForFunction(()=>window.view?.play&&view.players[1].online)
 if(train){
  for(const page of [owner,guest])assert.equal(await page.evaluate(()=>view.zone.duel.target),single?1:10)
  await owner.waitForFunction(()=>window.qaTime>.15&&document.pointerLockElement)
  await owner.keyboard.press('f')
  await owner.waitForFunction(()=>view.weapon!==3)
  const fixed=await owner.evaluate(()=>view.weapon===11)
  assert.equal(await owner.evaluate(()=>view.bits>0),!fixed)
  await owner.keyboard.press('b')
  await owner.waitForSelector('#backpack[open] .weaponView')
  await owner.waitForFunction(min=>document.querySelectorAll('.weaponView i').length>=min,fixed?1:2)
  await owner.waitForTimeout(450)
  await owner.screenshot({path:photo('train-pack.jpg')})
  await owner.keyboard.press('b')
 }
 if(extra.length){
  const clients=[owner,guest,...extra]
  await Promise.all(clients.map(p=>p.waitForFunction(n=>window.view?.play&&view.players.length===n&&view.players.every(v=>v.online&&!v.bot),capacity)))
  const reconnect=[owner,...extra]
  await Promise.all(reconnect.map(p=>p.evaluate(()=>window.qaSocket.close(1000,'shared transport outage'))))
  await guest.waitForFunction(()=>window.qaHost===1&&view.players.filter(p=>p.online).length===1)
  await Promise.all(reconnect.map(p=>p.waitForFunction(()=>window.qaConnections===2&&window.qaJoinCount===2)))
  await Promise.all(clients.map(p=>p.waitForFunction(n=>window.qaHost===1&&window.view?.play&&view.players?.length===n&&view.players.every(v=>v.online&&!v.bot),capacity)))
  const ids=await Promise.all(clients.map(p=>p.evaluate(()=>window.qaSeat)))
  assert.deepEqual(ids,Array.from({length:capacity},(_,i)=>i))
  console.log('PASS',capacity,'browser seats, owner +',extra.length,'simultaneous drops and returns, no bot takeover')
 }
 const seat=await guest.evaluate(()=>window.qaSeat)
 assert.equal(seat,1)
 if(process.argv.includes('--stall'))await stall('world')
 const connections=await guest.evaluate(()=>window.qaConnections)
 await guest.evaluate(()=>window.qaSocket.close(1000,'QA reconnect'))
 await owner.waitForFunction(()=>!view.players[1].online)
 await guest.waitForFunction(n=>window.qaConnections===n+1&&window.qaSocket.readyState===1,connections)
 await owner.waitForFunction(()=>view.players[1].online)
 await guest.waitForFunction(()=>window.view?.play&&view.players[1].online)
 assert.equal(await guest.evaluate(()=>window.qaSeat),seat)
 await owner.waitForTimeout(4600)
 await owner.keyboard.press('F1')
 await owner.waitForSelector('#settings[open]')
 await owner.waitForTimeout(500)
 const data=events()
 assert(data.some(r=>r.kind==='perf'&&r.frames>10&&r.map===arena&&r.loopMax>0&&r.rtt95>=r.rtt))
 assert(data.some(r=>r.code==='TypeError'&&r.line===10&&r.source==='game'))
 assert(data.some(r=>r.kind==='player'&&r.map===arena))
 assert(data.some(r=>r.kind==='fault'&&r.map===arena))
 assert(!/private data|secret|127\.0\.0\.1|#join=/.test(JSON.stringify(data)))
 await owner.click('[data-setting-page="diagnostics"]')
 await owner.locator('#settings [data-allow-diag]').uncheck()
 await owner.evaluate(()=>f07Diagnostics.fault('context-lost','render',10))
 await owner.waitForTimeout(350)
 assert.equal(events().length,data.length)
 if(fall){
  assert(train)
  // Steer the guest through a loading door or over the end of the roof.
  // Only normal public input messages are used. Do not alter the simulation.
  const track=await guest.evaluate(()=>{
   const q=window.qaPoint,s=Math.sign(q.z)
   const path=q.y>2?[[0,49]]:[[1,40],[1,36],[0,35],[0,25],[-.34,23],[-.34,20.45],[.9,20.25],[.9,18.4],[4,18.4]]
   let seq=60000
   const timer=setInterval(()=>{
    const p=window.qaPoint
    if(!p.hp||p.round!==q.round||!path.length){clearInterval(timer);return}
    const x=s*path[0][0]-p.x,z=s*path[0][1]-p.z,d=Math.hypot(x,z)
    if(d<.23)path.shift()
    const k=Math.max(.84,d)
    window.qaSocket.send(JSON.stringify({type:'input',round:q.round,seq:++seq,x:x/k,z:z/k,yaw:Math.atan2(x,-z)}))
   },34)
   return q.y>2?'roof':'coach'
  })
  await guest.waitForFunction(()=>document.body.dataset.shot==='replay')
  if(single){
   await owner.waitForSelector('#again:disabled')
   await guest.waitForSelector('.defeat:visible')
   assert.equal(await guest.textContent('.defeat'),'YOU LOSE')
   await owner.waitForSelector('#again:enabled')
   const previous=await guest.evaluate(()=>{
    // The winner can press rematch while the losing tab is reconnecting.
    window.qaSocket.close(1000,'rematch while offline')
    return window.qaConnections
   })
   await owner.waitForFunction(()=>window.qaRoster?.[1]===false)
   await owner.click('#again')
   await owner.waitForSelector('#start')
   await guest.waitForFunction(n=>window.qaJoinCount===n+1,previous)
   await guest.waitForSelector('.slot.live')
   await owner.waitForSelector('.slot.live')
   assert.equal(await guest.evaluate(()=>window.qaSeat),1)
   assert.equal(await owner.locator('.count b').textContent(),'2')
   console.log('PASS rematch preserved an offline seat')
  }else{
   await owner.waitForSelector('body[data-shot="pause"]')
   await owner.waitForSelector('#duelCard.pointWon .champion')
   assert.equal((await owner.textContent('#duelCard .splitScore b')).replace(/\s/g,''),'1–0')
   await owner.keyboard.press('b')
   assert.equal(await owner.locator('#backpack[open]').count(),0)
   await guest.waitForFunction(()=>document.querySelector('#duelCard').textContent.includes('YOU LOSE'))
   await guest.evaluate(()=>window.qaSocket.close(1000,'round break'))
   await owner.waitForFunction(()=>document.querySelector('#duelCard').textContent.includes('等待对手重连'))
   await owner.waitForFunction(()=>view.zone.duel.number===2&&view.players[1].online)
   await guest.waitForFunction(()=>view.zone.duel.number===2&&view.players[1].hp===100)
   assert.deepEqual(await guest.evaluate(()=>view.zone.duel.score),[1,0])
  }
  console.log('PASS',track,'actual fall in browser, death replay,',single?'protected final and rematch':'round pause, reconnect and new deal')
 }else{
  await owner.close()
  await guest.waitForFunction(()=>window.view?.play&&view.players[0].online===false)
 }
 const preview=await b.newPage({viewport:{width:1440,height:900}})
 await preview.goto(pathToFileURL(join(out,'diagnostics-DEMO.html')).href)
 await preview.screenshot({path:photo('report-DEMO.jpg'),quality:92,fullPage:true})
 assert.deepEqual(errors,[])
 console.log(arena,'PASS resume to original seat, default off, opt in, report, error sanitization, link, second page, foreground fps, opt out, host exit',data.map(d=>d.kind))
}finally{db?.close();await b?.close();host.stop()}
