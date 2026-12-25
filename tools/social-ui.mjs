// Two real browser contexts, never an existing user profile. Run with --gpu
// to include original shaders/GLBs. Without it, only rendering is replaced.
import assert from 'node:assert/strict'
import {openStore} from '../ws/career-store.mjs'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {watchStage} from './stage-assets.mjs'
import {mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const gpu=process.argv.includes('--gpu')
const menus=process.argv.includes('--menus')
const cloud=process.argv.includes('--cloud'),stages=new WeakMap()
const host=await testHost(false,!cloud)
const output=join(tmpdir(),'foundry-career-qa')
mkdirSync(output,{recursive:true})
const pass=randomBytes(15).toString('hex'),errors=[]
const loginNames=['login_alpha','login_bravo']
const store=openStore(join(host.data,'accounts'))
for(const [i,name] of loginNames.entries()){
 const {uid}=store.api({op:'register',input:{name,pass}})
 store.api({op:'rename',id:uid,input:{nickname:i?'白桦林':'山海',before:0}})
 if(i===0)for(let n=0;n<26;n++)store.settle({
  series:'synth'+n,arena:'foundry',human:true,at:Date.now()-(28-n)*63000,
  entries:[{id:uid,valid:true,kills:2,deaths:0,pvpKills:2,pvpDeaths:0,aiDeaths:0,win:true}]
 })
}
store.close()
let browser
const click=(p,s)=>p.locator(s).first().click()
const button=(p,act)=>click(p,'#career [data-act="'+act+'"]')
const tab=(p,id)=>click(p,'#career [data-act=tab][data-id="'+id+'"]')
const wait=(p,s)=>p.waitForSelector(s)
const balance=async(p,total,source='account')=>{
 await p.waitForFunction(([value,kind])=>{
  const wallet=document.getElementById('careerWallet')
  return wallet?.dataset.source===kind&&wallet.querySelector('b').textContent===value
 },[total.toLocaleString('en-US'),source])
}
const shot=async(p,file)=>{
 await p.waitForTimeout(330)
 await p.screenshot({path:join(output,(gpu?'real-':'ui-')+file+'.png')})
}
async function prepare(p){
 if(gpu)stages.set(p,watchStage(p,{cloud}))
 p.setDefaultTimeout(gpu?75000:10000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
 await p.addInitScript(()=>{
  performance.setResourceTimingBufferSize(700)
  localStorage.f07practice=JSON.stringify({xp:35,coins:14,recent:[]})
  localStorage.f07level='0'
  let captured
  Object.defineProperty(document,'pointerLockElement',{get:()=>captured})
  function pointer(v){captured=v;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
  Element.prototype.requestPointerLock=async function(){pointer(this)}
  document.exitPointerLock=()=>pointer(null)
 })
 if(!gpu)for(const [file,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
  await p.route('**/'+file+'.mjs',r=>r.fulfill({contentType:'application/javascript',
   body:"export async function "+entry+"(){return {activate(){},draw(v){window.fields={melee:v.melee,weapon:v.weapon,preview:v.previewMelee,held:v.frontend}},muzzle(){},shot(){},footing(){return 'stone'},level:0,stats:{gpu:true,calls:0,ms:8,scale:1}}}"}))
 }
 await p.goto(host.url)
 await p.waitForFunction(()=>window.ready)
 if(gpu){await stages.get(p).scene();await stages.get(p).standby()}
 return p
}
async function client(i){
 const context=await browser.newContext({viewport:{width:1366,height:768}})
 const p=await prepare(await context.newPage())
 await balance(p,14,'practice')
 if(!i)await shot(p,'wallet-guest')
 await click(p,i?'#careerOpen':'#careerWallet')
 await p.fill('#career [name=name]',loginNames[i])
 await p.fill('#career [name=pass]',pass)
 await click(p,'#career [type=submit]')
 await wait(p,'#career table')
 await p.waitForFunction(()=>document.querySelector('#name').readOnly)
 assert.equal(await p.inputValue('#name'),i?'白桦林':'山海')
 await balance(p,i?0:1248)
 return p
}
try{
 browser=await open(gpu)
 const a=await client(0)
 const sibling=!gpu&&await prepare(await a.context().newPage())
 if(sibling){
  await sibling.waitForFunction(()=>document.getElementById('name')?.value==='山海')
  await click(sibling,'#name')
  await sibling.fill('#career [name=nickname]','松石')
 }
 await button(a,'naming')
 await a.fill('#career [name=nickname]','海风')
 await shot(a,'rename')
 await click(a,'#career [type=submit]')
 await wait(a,'#career table')
 assert.equal(await a.inputValue('#name'),'海风')
 assert.equal((await a.innerText('#career .cr-cash')).trim(),'1148')
 await balance(a,1148)
 if(sibling){
  await sibling.waitForFunction(()=>document.querySelector('form[data-form=rename]')?.dataset.revision==='2')
  assert.equal(await sibling.inputValue('#career [name=nickname]'),'')
  assert.equal(await sibling.inputValue('#name'),'海风')
  await balance(sibling,1148)
 }
 await tab(a,'melee')
 for(const [i,id] of ['katana','pan','hammer'].entries()){
  await click(a,'#career [data-act=selectMelee][data-id="'+(i+1)+'"]')
  await button(a,'buy');await button(a,'buy')
  await wait(a,'#career [data-act=equip][data-id="'+id+'"]:enabled')
  await balance(a,[768,588,328][i])
  if(sibling&&!i){await balance(sibling,768);await sibling.close()}
  await button(a,'equip')
  await wait(a,'#career [data-act=equip][data-id="'+id+'"]:disabled')
  await shot(a,'skin-'+id)
  if(!gpu)assert.deepEqual(await a.evaluate(()=>window.fields),{melee:i+1,weapon:3,preview:i+1,held:false})
  await button(a,'meleePose')
  await shot(a,'worn-'+id)
  if(!gpu)assert.deepEqual(await a.evaluate(()=>window.fields),{melee:i+1,weapon:3,preview:i+1,held:true})
  await button(a,'meleePose')
 }
 assert.equal((await a.innerText('#career .cr-cost>.cr-cash')).trim(),'328')
 await button(a,'close')
 if(gpu)stages.set(a,watchStage(a,{cloud}))
 await a.reload()
 await a.waitForFunction(()=>window.ready&&document.getElementById('name')?.value==='海风')
 await balance(a,328)
 await click(a,'#careerWallet')
 await wait(a,'#career[data-tab=history] .cr-ledger')
 assert.match(await a.innerText('#career .cr-ledger'),/-100/)
 await shot(a,'wallet-ledger')
 await button(a,'close')
 await click(a,'#lang')
 assert.match(await a.getAttribute('#careerWallet','aria-label'),/Credits 328/)
 for(const [width,height] of [[1366,768],[940,540],[680,410],[390,844]]){
  await a.setViewportSize({width,height})
  await shot(a,'wallet-en-'+width)
  assert(await a.evaluate(()=>{
   const root=document.querySelector('#bar'),wallet=document.querySelector('#careerWallet')
   const rect=wallet.getBoundingClientRect(),ops=document.getElementById('operations').getBoundingClientRect()
   return rect.width>0&&rect.right<=innerWidth&&root.scrollWidth<=innerWidth+1&&(rect.left>=ops.right-1||rect.bottom<=ops.top+1)
  }),'Wallet overlaps the navigation at '+width)
 }
 await a.setViewportSize({width:1366,height:768})
 await click(a,'#lang')
 if(!gpu)await a.waitForFunction(()=>window.fields?.melee===3)
 const b=await client(1)
 await button(b,'close')
 await click(a,'#socialOpen')
 await a.fill('#career [name=target]','白桦林')
 await click(a,'#career [type=submit]')
 await wait(a,'#career [data-act=friendCancel]')
 await wait(b,'#socialOpen .cr-counter')
 await click(b,'#socialOpen')
 await click(b,'#career [data-act=socialTab][data-id=requests]')
 await wait(b,'#career [data-act=friendAccept]')
 await shot(b,'request')
 await button(b,'friendAccept')
 await click(a,'#career [data-act=socialTab][data-id=contacts]')
 await wait(a,'#career [data-act=partyInvite]')
 await button(b,'close')
 await button(a,'partyInvite')
 await wait(b,'#partyNotice [data-act=partyAccept]')
 await shot(b,'invite')
 await click(b,'#partyNotice [data-act=partyAccept]')
 await wait(a,'#career [data-act=partyPromote]')
 await shot(a,'party')
 assert(!(await a.innerText('#career')).includes('login_bravo'))
 await a.setViewportSize({width:940,height:540})
 await shot(a,'party-compact')
 assert.equal(await a.evaluate(()=>document.getElementById('career').scrollWidth<=document.getElementById('career').clientWidth+1),true)
 await a.setViewportSize({width:1366,height:768})
 await button(a,'partyPromote');await button(a,'partyPromote')
 await click(b,'#socialOpen')
 await wait(b,'#career [data-act=partyPromote]')
 await button(b,'partyPromote');await button(b,'partyPromote')
 await wait(a,'#career [data-act=partyPromote]')
 await button(b,'close')
 await button(a,'close')
 await shot(a,'party-home')
 console.log('PASS two isolated contexts, nicknames, 100 credits, collection purchase, friends and party invitation')
 if(!menus){
  await wait(a,'#partyRoster .cr-compact')
  await wait(b,'#partyRoster .cr-compact')
  if(gpu){await stages.get(a).scene();await stages.get(a).standby(true)}
  await click(a,'[data-map=train]')
  if(gpu){await stages.get(a).scene();await stages.get(a).standby(true)}
  await click(a,'#create')
  await wait(a,'#copy:enabled')
  await wait(b,'#copy:enabled')
  const left=(await a.innerText('#copy')).trim()
  assert.match(left,/^B[0-9A-F]{5}$/)
  assert.equal((await b.innerText('#copy')).trim(),left)
  await a.waitForFunction(()=>document.querySelector('#menu').textContent.includes('白桦林'))
  if(gpu)for(const page of [a,b]){
   await stages.get(page).primed('train')
   await stages.get(page).scene()
  }
  await click(b,'#socialOpen')
  await wait(b,'#career[open][data-tab=social]')
  await click(a,'#start')
  await wait(a,'#hud:visible')
  await wait(b,'#hud:visible')
  assert.equal(await b.locator('#career[open]').count(),0,'Guest party panel must not block gameplay')
  assert.equal(await b.locator('#partyNotice:visible').count(),0)
  if(gpu)for(const page of [a,b])await stages.get(page).scene('train')
  await a.waitForTimeout(1200)
  await a.waitForFunction(()=>document.querySelector('#ammo')?.textContent.includes('玩具充气锤'))
  await shot(a,'duel-owner')
  await shot(b,'duel-guest')
  console.log('PASS leader room, automatic cross-map travel and guest social panel dismissal at launch')
  if(process.argv.includes('--wallet-match')){
   // Both players have to be active for a full payout. Move back and forth
   // on the starting platform, then concede through the in-game interface.
   await Promise.all([a,b].map(async page=>{
    if(!await page.evaluate(()=>!!document.pointerLockElement))await page.mouse.click(665,377)
    await page.waitForFunction(()=>!!document.pointerLockElement)
    for(let n=0;n<16;n++){
     const key=n%2?'KeyS':'KeyW'
     await page.keyboard.down(key);await page.waitForTimeout(565);await page.keyboard.up(key)
    }
   }))
   await b.keyboard.press('F1')
   await click(b,'#leaveMatch')
   await wait(a,'.champion')
   await a.waitForFunction(()=>document.querySelector('#careerReceipt')?.textContent.includes('+48'))
   await a.waitForTimeout(1300)
   await shot(a,'wallet-payout')
   await click(a,'#back')
   await wait(a,'#careerWallet:visible')
   await balance(a,376)
   await shot(a,'wallet-return')
   await click(a,'#careerWallet')
   await wait(a,'.cr-ledger')
   const latest='.cr-ledger > div:first-child'
   assert.match(await a.innerText(latest+' b'),/海峡特快.*多人/)
   assert.equal(await a.innerText(latest+' span:last-child'),'+48')
   await shot(a,'wallet-award-ledger')
   console.log('PASS real match settlement, lobby wallet and ledger')
  }
 }
 assert.deepEqual(errors,[])
}finally{
 if(errors.length)console.error(errors.slice(0,5))
 await browser?.close()
 host.stop()
}
