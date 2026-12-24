// Intentional fault injection, isolated from clean match acceptance runs.
require('./devcache.cjs')
const {chromium}=require('playwright'),{once}=require('node:events'),{spawn}=require('node:child_process')
const assert=require('node:assert/strict')
async function main(){
 const port=22100+Math.floor(Math.random()*440),url='http://127.0.0.1:'+port
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','inherit'],windowsHide:true})
 let b
 try{
  await once(server.stdout,'data')
  const res=await fetch(url+'/assets/crew.glb',{method:'HEAD'})
  assert.equal(res.status,200)
  const etag=res.headers.get('etag')
  assert(etag&&Number(res.headers.get('content-length'))>0)
  assert.equal((await fetch(url+'/assets/crew.glb',{headers:{'If-None-Match':etag}})).status,304)
  b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  const page=await b.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  let faults=0
  await page.route('**/assets/sleeves.glb*',route=>{
   faults++
   return faults<=2?route.abort():route.continue()
  })
  await page.goto(url)
  await page.waitForSelector('#recover',{state:'visible',timeout:12000})
  assert.equal(faults,2)
  await page.waitForTimeout(380)
  await page.screenshot({path:'review/polish/recovery.jpg',quality:92})
  await page.click('#fallback');await page.waitForFunction(()=>window.ready,null,{timeout:35000})
  assert.equal(await page.evaluate(()=>r.stats.gpu),false)
  assert.equal(faults,3)
  await page.close()
  const restricted=await b.newPage()
  await restricted.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
  await restricted.goto(url)
  await restricted.waitForFunction(()=>window.ready,null,{timeout:35000})
  assert.equal(await restricted.evaluate(()=>r.stats.gpu),false)
  assert.deepEqual(errors,[])
  console.log('PASS ETag, automatic asset retry, visible recovery controls, WebGL2 selection and no-GPU fallback')
 }finally{if(b)await b.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
