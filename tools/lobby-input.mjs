// Exercise the surfaces that do not own pointer lock, including dialog backdrops.
import assert from 'node:assert/strict'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
const host=await testHost(false,!process.argv.includes('--cloud'))
let browser
try{
 browser=await open(true,{channel:process.argv.includes('--edge')?'msedge':'chrome'})
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(15000)
 await p.addInitScript(()=>{
  window.rights=[]
  window.addEventListener('contextmenu',e=>{
   const el=e.target
   setTimeout(()=>rights.push({target:el.id||el.tagName,blocked:e.defaultPrevented}),0)
  },true)
 })
 await p.goto(host.url)
 await p.waitForFunction(()=>window.ready,null,{timeout:50000})
 await p.evaluate(async()=>{window.mix=await import('/sound.mjs')})
 const right=async(x,y,blocked=true)=>{
  const n=await p.evaluate(()=>rights.length)
  if(typeof x==='string')await p.locator(x).first().click({button:'right'})
  else await p.mouse.click(x,y,{button:'right'})
  await p.waitForFunction(n=>rights.length>n,n)
  const state=await p.evaluate(()=>rights.at(-1))
  assert.equal(state.blocked,blocked,JSON.stringify(state))
 }
 const clicks=()=>p.evaluate(()=>mix.diagnostics().uiClicks)
 await right(722,415)
 await right(810,631)
 await right('#create')
 if(await p.isVisible('#name'))await right('#name',null,false)
 assert.equal(await clicks(),0)
 await p.click('#operations [data-page=customize]')
 await p.waitForFunction(()=>mix.diagnostics().uiClicks===1)
 await p.click('#meleeOpen')
 await p.waitForSelector('#career .cr-inspect')
 await right('#career .cr-inspect')
 await right(954,478)
 await right(1328,145)
 await right('#career [data-act=meleePose]')
 assert.equal(await clicks(),2)
 await p.click('#career [data-act=meleePose]')
 await right(900,533)
 assert.equal(await clicks(),3)
 const blocked=await p.evaluate(()=>{
  const menu=el=>!el.dispatchEvent(new MouseEvent('contextmenu',{button:2,cancelable:true,bubbles:true}))
  const answer=['#career','#world','body','html'].map(sel=>menu(document.querySelector(sel)))
  for(const type of ['text','password','range','checkbox']){
   const el=document.createElement('input')
   el.type=type;document.body.append(el);answer.push(menu(el));el.remove()
  }
  return answer
 })
 assert.deepEqual(blocked,[true,true,true,true,false,false,true,true])
 assert.deepEqual(errors,[])
 console.log('PASS one UI cue per click, no cue on RMB, canvas, dialog, backdrop, input exceptions',await p.evaluate(()=>rights))
}finally{await browser?.close();host.stop()}
