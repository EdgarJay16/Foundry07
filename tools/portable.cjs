const budget=require('./budget.cjs')
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict')
const tag=process.argv[2]||'portable',root='review/polish/'+tag,log=(...xs)=>console.log(new Date().toISOString(),...xs)
const full=process.argv.includes('--full'),errors=[],pages=[]
async function start(){
 const b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding']}))
 try{
 async function open(i){
  const page=await b.newPage({viewport:{width:1280,height:720}})
  pages.push(page)
  page.on('pageerror',e=>{log(i,e.stack.slice(0,350));errors.push(e.message)})
  page.on('console',m=>{let c=m.text().slice(0,220);if(m.type()==='error'){log(i,c);errors.push(c)}else if(m.type()==='warning'&&!c.includes('timestamp')&&!c.includes('WebGPU'))log('warn',i,c)})
  await page.addInitScript(()=>{localStorage.f07level='1';localStorage.f07auto='1'})
  await page.goto(pathToFileURL(process.cwd()+'.html').href+(i?'?gl':''),{timeout:65000})
  await page.waitForFunction(()=>window.ready||!document.querySelector('#recover')?.hidden,null,{timeout:55000})
  if(!await page.evaluate(()=>window.ready))throw Error(await page.locator('#recover').innerText())
  log('ready',i,await page.evaluate(()=>window.r.stats.gpu))
  await page.fill('#name',i?'PILOT':'JUNO')
  return page
 }
 const [host,guest]=await Promise.all([open(0),open(1)])
 const snap=async(p,name)=>p.screenshot({path:root+name+'.jpg',quality:92})
 await snap(host,'home')
 await host.click('#create')
 await host.waitForSelector('#connection[data-state="open"]')
 const code=await host.locator('#copy').innerText()
 assert.match(code,/^[A-F0-9]{6}$/)
 await guest.click('#join');await guest.fill('#code',code);await guest.click('#submit')
 await host.waitForFunction(()=>document.querySelector('.slots')?.innerText.includes('PILOT'))
 await guest.waitForFunction(()=>document.querySelector('.slots')?.innerText.includes('JUNO'))
 log('peers connected');await host.waitForTimeout(1600);await snap(host,'lobby')
 await guest.reload()
 await guest.waitForFunction(()=>document.querySelector('.slots')?.innerText.includes('JUNO'),null,{timeout:50000})
 assert.equal(await guest.locator('#copy').innerText(),code)
 log('restored')
 await host.click('#start')
 await Promise.all(pages.map(p=>p.waitForSelector('#hud:not([hidden])')))
 await guest.waitForTimeout(5100)
 await host.mouse.click(680,300);await host.keyboard.down('w')
 await host.waitForTimeout(600)
 await host.keyboard.up('w');await host.mouse.click(640,350)
 await guest.mouse.click(680,340);await guest.mouse.click(600,300)
 await host.waitForTimeout(1200);await snap(host,'match');await snap(guest,'guest')
 for(const p of pages)log('game',await p.locator('#ammo').innerText(),await p.evaluate(()=>window.r.stats))
 if(full){
  await host.waitForSelector('#again',{timeout:510000});await guest.waitForSelector('#rank')
  await snap(host,'end');await host.click('#again')
  await guest.waitForSelector('#copy')
  assert.equal(await guest.locator('#copy').innerText(),code)
  log('rematch OK')
 }
 assert.equal(errors.length,0)
 log('PASS')
 }catch(e){for(const [i,p] of pages.entries())log(i,await p.evaluate(()=>document.body.innerText.slice(0,450)).catch(()=>''));throw e}
 finally{await b.close()}
}
start().catch(e=>{console.error(e);process.exitCode=1})
