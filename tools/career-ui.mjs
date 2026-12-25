import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {open} from './online-guard.cjs'
const port=24000+Math.floor(1000*Math.random()),origin='http://127.0.0.1:'+port
const data=mkdtempSync(join(tmpdir(),'f07-profile-ui-'))
const proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,F07_DATA:data,F07_ORIGIN:'',HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','inherit']})
const issues=[]
let browser
try{
 await once(proc.stdout,'data')
 const graphics=process.argv.includes('--gpu')
 browser=await open(graphics)
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.on('pageerror',e=>issues.push(e.message))
 page.on('console',e=>{if(e.type()==='error')issues.push(e.text())})
 page.setDefaultTimeout(graphics?45000:5000)
 // With --gpu observe the real draw calls, including the saved appearance after reloading.
 for(const [path,entry] of [['render','createRenderer'],['base-stage','createBaseStage']]){
  const url='**/'+path+'.mjs'
  if(graphics)await page.route(url,async r=>{
   const response=await r.fetch(),source=await response.text()
   const draw=/function draw\(state[^\n]*?\)\{\s*\n/
   assert(draw.test(source))
   await r.fulfill({response,body:source.replace(draw,'$&window.previewLook=state.look;')})
  })
  else await page.route(url,r=>r.fulfill({contentType:'application/javascript',body:"export async function "+entry+"(){return {auto:true,activate(){},draw(v){window.previewLook=v.look},muzzle(){},shot(){},footing(){return 'stone'},level:2,stats:{gpu:true,scale:1,calls:0,ms:8}}}"}))
 }
 const visit=async()=>{await page.goto(origin);await page.waitForFunction(()=>window.ready)}
 await visit()
 const click=selector=>page.locator(selector).first().click()
 const tab=id=>click('#career [data-act=tab][data-id='+id+']')
 const pass=randomBytes(16).toString('hex')
 await click('#careerOpen')
 await tab('register')
 await page.fill('#career [name=name]','Copper')
 await page.fill('#career [name=pass]',pass)
 await click('#career [type=submit]')
 await click('#career [data-act=saved]')
 await page.fill('#career [name=nickname]','青铜骑士')
 await click('#career [type=submit]')
 await page.waitForSelector('#career table')
 const shot=async title=>{
  const output=join(tmpdir(),'foundry-career-qa')
  mkdirSync(output,{recursive:true})
  await page.waitForTimeout(260)
  await page.screenshot({path:join(output,'career-'+title+'.png')})
 }
 await shot('overview')
 await click('#career [data-act=naming]')
 assert(await page.isDisabled('#career [type=submit]'))
 await click('#career [data-act=cancelName]')
 await tab('melee')
 assert.equal(await page.locator('#career [data-act=selectMelee]').count(),4)
 await click('#career [data-act=selectMelee][data-id="2"]')
 await shot('melee')
 await click('#career [data-act=close]')
 await click('#careerOpen')
 await tab('store')
 assert.equal(await page.locator('#career article').count(),12)
 await page.locator('#career [data-preview]').first().hover()
 await page.waitForFunction(()=>window.previewLook?.startsWith('36510'))
 await shot('store')
 await tab('badges')
 assert.equal(await page.locator('#career article').count(),6)
 await click('#career [data-act=close]')
 await click('#operations [data-page=customize]')
 await click('#meleeOpen')
 await page.waitForSelector('#career [data-act=selectMelee]')
 await click('#career [data-act=close]')
 await click('#fitPanel [data-kit="1"]')
 await click('#fitSave')
 await page.waitForSelector('#careerOpen')
 await page.waitForFunction(()=>window.previewLook==='3021111563')
 await visit()
 await page.waitForFunction(()=>document.getElementById('careerOpen').innerText.includes('Lv.1'))
 await page.waitForFunction(()=>document.getElementById('name').value==='青铜骑士'&&document.getElementById('name').readOnly)
 await page.waitForFunction(()=>window.previewLook==='3021111563')
 assert.equal(await page.evaluate(()=>localStorage.getItem('f07look')),null)
 await click('#careerOpen');await tab('password')
 await click('#career [data-act=logout]')
 await page.waitForSelector('#career [name=name]')
 await page.fill('#career [name=name]','Copper')
 await page.fill('#career [name=pass]',pass)
 await click('#career [type=submit]')
 await page.waitForSelector('#career table')
 await page.keyboard.press('Escape')
 await click('#lang')
 await click('#careerOpen')
 assert.equal(await page.locator('#careerTitle').innerText(),'Operator record')
 await page.setViewportSize({width:940,height:540})
 await shot('compact')
 assert.deepEqual(issues,[])
 console.log('Career browser OK: registration, try-on, appearance save and reload, session reload, logout, login, English layout')
}catch(e){console.error(issues);throw e}
finally{if(browser)await browser.close();proc.kill()}
