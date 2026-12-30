import {output} from '../cloud/output.mjs'
// Tap the real game UI against a local, synthetic network and renderer.
// No sockets, audio output or background tabs belonging to the player.
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
import {open} from './online-guard.cjs'
import {projection} from '../public/fitting-sheet.mjs'
import {guns} from '../public/world.mjs'
import {attachments} from '../public/loadout.mjs'
for(const [i,row] of projection.frames.entries()){
 assert(row[0],guns[i].name)
 for(const [j,a] of attachments.entries())if(a.allow.includes(i))assert(row[j+2],guns[i].name+' '+a.key)
 for(const frame of row.filter(Boolean)){
  const [x,y,w,h,sx,sy]=frame
  assert(x>=0&&y>=0&&x+w<=480&&y+h<=160&&sx>=0&&sy>=0&&sx+w<=projection.width&&sy+h<=projection.height)
 }
}
const out=resolve('review/polish')
mkdirSync(out,{recursive:true})
const b=await open(false)
const problems=[]
try{
 const p=await b.newPage({viewport:{width:1366,height:768}})
 p.setDefaultTimeout(3200)
 p.on('pageerror',e=>{problems.push(String(e));console.error(String(e.stack).slice(0,450))})
 p.on('console',m=>{if(['error','warning'].includes(m.type()))console.warn(m.text().slice(0,900))})
 const root='https://interface.test'
 const source=file=>readFileSync(file,'utf8')
 const background=resolve(output+'/high-local-view-0.jpg')
 const harness=`
window.qaBag=bag
window.qaDrops=[]
window.qaInventorySocket=on=>{
 sessionReady=on
 socket=on?{readyState:1,send:data=>qaDrops.push(JSON.parse(data))}:null
}
window.qaCtrl=()=>{
 const old={playing,snapshot,me,self,socket,focused,sessionReady}
 playing=true;focused=sessionReady=true;socket={readyState:1,send(){}};snapshot={};self=me={hp:100,weapon:3}
 Object.defineProperty(document,'pointerLockElement',{configurable:true,get:()=>world})
 try{
  const event=(code,down=true,ctrlKey=true)=>!document.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true,ctrlKey}))
  const capture=[event('ControlLeft'),event('KeyW'),event('KeyQ')]
  const sample=()=>({...stance(keys,config,toggleRun,false),forward:!!keys.KeyW})
  const left=sample()
  event('KeyQ',false);event('KeyE')
  const right=sample()
  event('KeyE',false);event('ControlLeft',false,false);event('KeyW',false,false)
  return {capture,left,right,after:sample(),guard:guard.enabled()}
 }finally{
  delete document.pointerLockElement
  resetInput();({playing,snapshot,me,self,socket,focused,sessionReady}=old)
 }
}
`
 const html=source('public/index.html')
  .replace('console.warn(String(error))','console.warn(error.stack||String(error))')
  .replace('<html lang','<html data-dedicated data-foundry-web lang')
  .replace('</head>',(existsSync(background)?'<style>#world{background:url("/qa-view.jpg") center/cover}</style>':'')+'<link rel="stylesheet" href="/diagnostics.css"></head>')
  .replace("await import('/game.mjs')","(await import('/diagnostics.mjs')).install();await import('/game.mjs')")
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==root)return r.abort()
  const path=url.pathname
  const reply=(body,contentType='application/javascript')=>r.fulfill({contentType,body})
  if(path==='/')return reply(html,'text/html')
  if(path==='/api/career')return reply('{"ok":true,"profile":null}','application/json')
  if(path==='/qa-view.jpg')return r.fulfill({path:background})
  if(path==='/cloud-info.mjs')return reply("export const region='TEST'")
  if(path==='/render.mjs'||path==='/base-stage.mjs'){
   const base=path==='/base-stage.mjs'
   return reply("import {arenaName} from './arena.mjs';export async function "+(base?'createBaseStage':'createRenderer')+"(){const base="+base+"; (window.qaScenes??=[]).push(base?'base':arenaName);return {auto:true,activate(){},draw(v){window.view=v},muzzle(){},shot(){},footing(){return 'stone'},level:2,stats:{base,gpu:true,scale:1,calls:501,ms:8}}}")
  }
  if(path==='/sound.mjs')return reply("const n=()=>{};export {n as baseAudio,n as musicVolume,n as confirmedHit,n as receivedHit,n as step,n as play,n as listen,n as volume,n as balance,n as nearMiss,n as postureSound};export async function unlock(){};export async function primeField(){window.qaFieldAudio=true}")
  if(path==='/game.mjs')return reply(source('public/game.mjs')+'\n'+harness)
  const file=(['/schema.mjs','/diagnostics.mjs','/diagnostics.css'].includes(path)?'cloud':'public')+path
  if(!existsSync(file)){problems.push('Missing '+path);return r.fulfill({status:404})}
  if(path.endsWith('.mjs'))return reply(source(file))
  return r.fulfill({path:resolve(file)})
 })
 await p.addInitScript(()=>{
  let full=null
  const change=el=>{full=el;document.dispatchEvent(new Event('fullscreenchange'))}
  Object.defineProperties(document,{fullscreenEnabled:{value:true},fullscreenElement:{get:()=>full}})
  Element.prototype.requestFullscreen=async()=>change(document.documentElement)
  document.exitFullscreen=async()=>change(null)
  Object.defineProperty(navigator,'keyboard',{value:{
   lock:async keys=>{window.protectedKeys=keys},unlock(){window.protectedKeys=[]}
  }})
  window.WebSocket=class{
   constructor(url){this.url=url;this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen?.()},10)}
   send(s){window.sent={...JSON.parse(s),url:this.url}}
   close(){this.readyState=3}
  }
 })
 const shot=async name=>{
  await p.waitForTimeout(370)
  await p.screenshot({path:join(out,'interface-'+name+'.jpg'),quality:89})
 }
 const click=s=>p.locator(s).first().click()
 const ready=()=>p.waitForFunction(()=>window.ready&&window.qaBag)
 const load=async path=>{await p.goto(root+path);await ready()}
 const onlyBase=async()=>assert.deepEqual(await p.evaluate(()=>[qaScenes,r.stats.base,document.querySelector('#loading').hidden,!!window.qaFieldAudio]),[['base'],true,true,false])
 await load('/')
 await onlyBase()
 assert.equal(await p.locator('[data-map]').count(),5)
 await p.fill('#name','ECHO')
 const ms=await p.evaluate(()=>{
  const before=performance.now()
  for(let i=0;i<8;i++)for(const b of document.querySelectorAll('[data-map]'))b.click()
  return performance.now()-before
 })
 assert.equal(p.url(),root+'/')
 await onlyBase()
 await click('[data-target="10"]')
 assert.equal(await p.locator('[data-target="10"]').getAttribute('aria-pressed'),'true')
 await shot('maps')
 await click('#options')
 assert.equal(await p.locator('#settings [role=tabpanel]:visible').count(),1)
 await shot('display')
 await click('[data-setting-page="sound"]')
 await p.locator('#volume').press('End')
 assert.equal(await p.locator('#volume+output').textContent(),'100%')
 await click('[data-setting-page="controls"]')
 await p.waitForSelector('#safeScreen')
 await p.fill('#sensExact','0.01')
 await p.locator('#sensExact').press('Enter')
 assert.equal(await p.inputValue('#sens'),'0.01')
 assert.equal(await p.evaluate(()=>localStorage.f07sens),'0.01')
 await shot('controls')
 assert.equal(await p.inputValue('#quickCtrl'),'on')
 await p.selectOption('#quickCtrl','off')
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.f07controls).ctrl),false)
 await p.selectOption('#quickCtrl','on')
 assert(await p.evaluate(()=>JSON.parse(localStorage.f07controls).ctrl))
 await p.locator('#tab-controls').press('ArrowDown')
 await p.waitForSelector('#pane-guide')
 await click('[data-setting-page="diagnostics"]')
 await p.locator('#settings [data-allow-diag]').check()
 await p.waitForSelector('#settings [data-report] button')
 await shot('diagnostics')
 await p.locator('#settings [data-allow-diag]').uncheck()
 await click('#done')
 const off=await p.evaluate(()=>window.qaCtrl())
 assert.equal(off.guard,false);assert(off.capture.every(Boolean))
 assert.deepEqual(off.left,{crouch:true,peek:-1,run:false,forward:true})
 assert.deepEqual(off.right,{crouch:true,peek:1,run:false,forward:true})
 assert.equal(off.after.crouch,false)
 await click('#quickShield')
 await p.waitForFunction(()=>document.querySelector('#quickShield').dataset.state==='on')
 const on=await p.evaluate(()=>window.qaCtrl())
 assert(on.guard&&on.capture.every(Boolean))
 assert.deepEqual(on.left,{crouch:true,peek:-1,run:false,forward:true})
 assert.deepEqual(on.right,{crouch:true,peek:1,run:false,forward:true})
 assert.deepEqual(on.after,{crouch:false,peek:0,run:false,forward:false})
 assert(await p.evaluate(()=>['KeyW','KeyQ','KeyE','Escape'].every(c=>window.protectedKeys.includes(c))))
 await click('#quickShield')
 await p.evaluate(async()=>{
  document.querySelectorAll('#bar,#menu,#foot,#shade').forEach(n=>n.hidden=true)
  const {freshLoadout,newPack}=await import('/loadout.mjs')
  const {lootFor}=await import('/distribution.mjs')
  const point=lootFor(61)[0]
  const player={...point,yaw:0,pitch:0,crouch:0,hp:66,armor:27,weapon:9}
  const drop=newPack(point)
  drop.contents.gun=5;drop.contents.rounds[5]=19;drop.contents.parts=[8,12,11];drop.contents.med=2
  const inv={...freshLoadout(),items:'0'.repeat(lootFor(61).length)+'11',drops:[drop,{...point,t:6,kit:1|8|16|32}],seed:61,round:1}
  inv.owned[9]=inv.owned[1]=inv.owned[2]=true
  inv.rack=[9,1];inv.mods[9]=2|32|128|8;inv.bag=[8,10,12,13,21,22,23]
  inv.mags[9]=19;inv.ammo[9]=61;inv.mags[1]=24;inv.ammo[1]=104;inv.mags[2]=12;inv.ammo[2]=49
  inv.med=1;inv.wraps=2
  window.qaBag.open(inv,player)
  window.update=(s=inv,p=player)=>window.qaBag.draw(s,p)
 })
 assert.equal(await p.locator('.weaponView i').count(),5)
 await p.hover('#bagTitle')
 await shot('gear')
 assert.ok(await p.locator('.offerRow.matched').count()>0)
 const fitted=await p.locator('.offerRow.weapon').filter({hasText:'满配'}).textContent()
 assert(fitted.includes('突击步枪')&&fitted.includes('40 发'))
 await p.hover('[data-part="8"]')
 assert.equal(await p.locator('.assembly').getAttribute('data-kit'),'169')
 await shot('preview')
 await p.hover('#bagTitle')
 assert.equal(await p.locator('.assembly').getAttribute('data-kit'),'170')
 await p.hover('[data-act="remove"][data-index="9"]')
 assert.equal(await p.locator('.weaponView [data-piece="iron"]').count(),1)
 await p.hover('#bagTitle')
 await p.keyboard.press('2')
 assert.equal(await p.locator('.bagRack button.selected').getAttribute('data-index'),'1')
 await p.keyboard.press('1')
 assert.equal(await p.locator('.bagRack button.selected').getAttribute('data-index'),'9')
 for(const [width,height] of [[1920,1080],[1280,720],[1440,900],[1366,768]]){
  await p.setViewportSize({width,height})
  const layout=await p.evaluate(()=>[...document.querySelectorAll('#backpack,.bagBody,.bagBody section')].map(n=>[n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight]))
  console.log(width,height,JSON.stringify(layout))
  assert(layout.every(([x])=>x<=1))
  assert(layout[0][1]<=1)
 }
 await p.evaluate(()=>qaInventorySocket(true))
 const card=await p.locator('.bagRack button[data-index="9"]').boundingBox()
 const startDrag=async()=>{
  await p.mouse.move(card.x+20,card.y+18);await p.mouse.down()
  await p.mouse.move(card.x+46,card.y+22,{steps:4})
  await p.waitForSelector('.dropGunHint')
 }
 await startDrag();await p.mouse.up()
 assert.equal(await p.evaluate(()=>qaDrops.length),0)
 await startDrag()
 await p.evaluate(()=>{update();window.dispatchEvent(new Event('blur'))})
 await p.mouse.move(2,100);await p.mouse.up()
 assert.equal(await p.evaluate(()=>qaDrops.length),0)
 await startDrag();await p.mouse.move(5,220,{steps:5})
 assert(await p.locator('#backpack.gun-out').count())
 await p.mouse.up()
 assert.deepEqual(await p.evaluate(()=>qaDrops),[{type:'discard',kind:'weapon',round:1,i:9,expected:[170,19,61]}])
 const vicinity=await p.locator('.vicinity').boundingBox()
 await startDrag();await p.mouse.move(vicinity.x+50,vicinity.y+40,{steps:6});await p.mouse.up()
 assert.equal(await p.evaluate(()=>qaDrops.length),2)
 await p.evaluate(()=>{qaInventorySocket(false);qaBag.close();document.querySelectorAll('#bar,#menu,#foot,#shade').forEach(n=>n.hidden=false)})
 await click('#create')
 await p.waitForURL('**/?map=train&target=10')
 await ready()
 await p.waitForFunction(()=>window.sent?.type==='create')
 assert.deepEqual(await p.evaluate(()=>[sent.url,sent.target,sent.name]),['wss://interface.test/train',10,'ECHO'])
 await onlyBase()
 await load('/?map=train&target=30')
 await click('#quickShield')
 await p.waitForFunction(()=>document.querySelector('#quickShield').dataset.state==='on')
 await p.evaluate(()=>window.sameDocument=true)
 await click('[data-map=school]')
 await onlyBase()
 await click('#operations [data-page=field]')
 await p.waitForURL('**/?map=school')
 await ready()
 assert.equal(await p.locator('body').getAttribute('data-page'),'field')
 assert.deepEqual(await p.evaluate(()=>qaScenes),['base','school'])
 await click('#operations [data-page=home]')
 await click('[data-map=train]')
 assert.deepEqual(await p.evaluate(()=>[qaScenes,r.stats.base]),[['base','school'],true])
 await click('#operations [data-page=field]')
 await p.waitForURL('**/?map=train&target=30')
 await ready()
 assert.equal(await p.locator('[data-location]').count(),4)
 assert.deepEqual(await p.evaluate(()=>qaScenes),['base','school','train'])
 assert(await p.evaluate(()=>window.sameDocument&&document.querySelector('#quickShield').dataset.state==='on'&&window.protectedKeys.includes('Escape')))
 await click('#operations [data-page=home]')
 await click('#lang')
 await shot('english')
 await click('#options')
 await click('#tab-controls')
 assert.equal(await p.inputValue('#quickCtrl'),'on')
 await shot('controls-en')
 await click('#done')
 await load('/')
 await click('#join')
 await p.fill('#code','B00123')
 await click('#submit')
 await p.waitForFunction(()=>window.sent?.type==='join')
 assert.deepEqual(await p.evaluate(()=>[sent.code,sent.url]),['B00123','wss://interface.test/train'])
 await onlyBase()
 await load('/#join=B023EF')
 assert.equal(await p.locator('#code').inputValue(),'B023EF')
 assert.equal(await p.evaluate(()=>window.sent),undefined)
 await click('#submit')
 await p.waitForFunction(()=>window.sent?.type==='join')
 assert.deepEqual(await p.evaluate(()=>[sent.code,sent.url]),['B023EF','wss://interface.test/train'])
 await onlyBase()
 assert.deepEqual(problems,[])
 console.log('PASS 40 map selections in '+ms.toFixed(1)+' ms with zero reloads. Settings, simulated protected Ctrl+W/Q/E, projection layers, pack, train target, Recon, manual cross-map join and direct invitation verified.')
}finally{await b.close()}
