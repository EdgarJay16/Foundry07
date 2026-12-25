// Run with .\Dev.cmd node tools/melee-view.mjs. All input goes to an
// isolated local page. No account, production data or existing profile.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {watchStage} from './stage-assets.mjs'

const args=process.argv.slice(2)
const cloud=args.includes('--cloud'),quick=args.includes('--quick')
const label=args.find(a=>a.startsWith('--tag='))?.slice(6)||'melee'
assert(/^[a-zA-Z0-9_-]+$/.test(label))
const dir=join(tmpdir(),'foundry-career-qa',label)
mkdirSync(dir,{recursive:true})
const host=await testHost(false,!cloud)
let browser
const errors=[]
try{
 browser=await open(true)
 const page=await browser.newPage({viewport:{width:1440,height:810}})
 const stage=watchStage(page,{cloud})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160))})
 page.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
 await page.addInitScript(gl=>{
  if(gl)Object.defineProperty(navigator,'gpu',{value:undefined})
  localStorage.f07level='2'
  localStorage.f07auto='0'
 },args.includes('--gl'))
 await page.goto(host.url)
 await page.waitForFunction(()=>window.ready,null,{timeout:45000})
 await stage.scene()
 const backend=await page.evaluate(()=>r.stats.gpu?'WebGPU':'WebGL2')
 if(args.includes('--gl'))assert.equal(backend,'WebGL2')
 await page.evaluate(()=>{
  const draw=r.draw
  r.draw=(s,...args)=>{
   window.checkView={...s.previewInspect,skin:s.previewMelee,held:s.frontend}
   return draw(s,...args)
  }
 })
 const click=s=>page.locator(s).first().click({timeout:6000})
 const button=k=>click('#career [data-view='+k+']')
 const shot=async(name,delay=350)=>{
  await page.waitForTimeout(delay)
  await page.screenshot({path:join(dir,name+'.jpg'),quality:95})
 }
 const view=()=>page.evaluate(()=>window.checkView)
 const pose=()=>click('#career [data-act=meleePose]')
 const select=i=>click('#career [data-act=selectMelee][data-id="'+i+'"]')
 const target=page.locator('#career .cr-inspect')
 await click('#operations [data-page=customize]')
 await click('#meleeOpen')
 const state=async(i,h,z)=>page.waitForFunction(([i,h,z])=>{
  const s=window.checkView
  return s?.frame&&s.skin===i&&s.held===h&&s.zoom===z&&!s.drag
 },[i,h,z],{timeout:4000})
 for(let skin=0;skin<4;skin++){
  await select(skin)
  await state(skin,false,1)
  if(!quick)await shot(skin+'-weapon')
  await pose()
  await state(skin,true,1)
  await target.hover()
  await page.mouse.wheel(0,-850)
  for(let k=0;k<3;k++)await page.mouse.wheel(0,-190)
  await shot(skin+'-hands')
  assert((await view()).zoom>2)
  if(args.includes('--angles')){
   await target.focus()
   for(const [n,key] of [[6,'ArrowLeft'],[14,'ArrowRight']]){
    for(let j=0;j<n;j++)await page.keyboard.press(key)
    await shot(skin+'-'+key)
   }
  }
  if(!quick){
   await button('reset')
   await shot(skin+'-worn')
  }
  await pose()
 }
 if(!quick){
  await select(1)
  await state(1,false,1)
  const {x,y,width,height}=await target.boundingBox()
  await page.mouse.move(x+width/2,y+height/2)
  await page.mouse.down()
  await page.mouse.move(x+.85*width,y+.69*height,{steps:10})
  await shot('turn')
  const moving=await view()
  assert(moving.drag&&moving.az>.45&&moving.elev>.2)
  // Finish an inspection over another control. Pointer capture must never
  // activate that control or swap the selected item.
  const buy=await page.locator('#career .cr-armory .cr-primary').boundingBox()
  await page.mouse.move(buy.x+buy.width/2,buy.y+buy.height/2,{steps:5})
  await page.mouse.up()
  await state(1,false,1)
  await target.hover()
  await page.mouse.wheel(0,-120)
  await shot('zoom')
  assert((await view()).zoom>1)
  await button('reset')
  await state(1,false,1)
  assert.equal((await view()).az,0)
  await button('spin')
  await page.waitForFunction(()=>window.checkView.az>.28)
  await button('spin')
  await target.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(()=>window.checkView.az<0)
  await button('in')
  await state(1,false,1.15)
  await select(2)
  await state(2,false,1)
  for(const [width,height] of [[960,540],[844,390],[390,844]]){
   await page.setViewportSize({width,height})
   await shot('small-'+width)
   const hit=await target.boundingBox()
   assert(hit.height>200&&hit.width>250)
   await button('in')
   await state(2,false,1.15)
   await button('reset')
   await state(2,false,1)
  }
  await page.setViewportSize({width:1440,height:810})
  await click('#career [data-act=close]')
  await page.waitForFunction(()=>window.checkView.skin==null)
  await stage.scene()
 }
 assert.deepEqual(errors,[])
 console.log('PASS melee inspection and hand poses',backend,dir)
}finally{
 if(errors.length)console.error(errors)
 await browser?.close()
 host.stop()
}
