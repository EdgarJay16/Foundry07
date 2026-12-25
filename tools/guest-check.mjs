// Dev.cmd node tools/guest-check.mjs <extracted ZIP directory> [--pair] [--edge] [--gl]
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile,mkdtemp} from 'node:fs/promises'
import {join,resolve,extname} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {open} from './online-guard.cjs'

const root=resolve(process.argv[2]),out=await mkdtemp(join(tmpdir(),'guest-'))
const flag=name=>process.argv.includes('--'+name)
const mount='/preview/apps/07/',pair=flag('pair'),problems=[]
console.log('Captures',out)
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 try{
  assert.equal(req.method,'GET')
  assert(path.startsWith(mount))
  const file=path.slice(mount.length)||'index.html'
  assert(/^[\w./-]+$/.test(file)&&!file.includes('..')&&types[extname(file)])
  const data=await readFile(join(root,file))
  res.writeHead(200,{'Content-Type':types[extname(file)],'X-Content-Type-Options':'nosniff'})
  res.end(data)
 }catch{problems.push(path);res.writeHead(404).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let b,clients=[]
const shot=(p,name)=>p.screenshot({path:join(out,name+'.jpg'),quality:89})
async function client(guest=false){
 const p=await b.newPage({viewport:{width:1366,height:768}})
 clients.push(p)
 p.setDefaultTimeout(16000)
 p.on('pageerror',e=>{console.log('ERROR',e.message.slice(0,120));problems.push(e.message.slice(0,140))})
 p.on('websocket',()=>problems.push('Unexpected WebSocket'))
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&!m.text().includes('powerPreference'))console.log(m.type(),m.text().slice(0,160))
  if(m.type()==='error')problems.push(m.text().slice(0,100))})
 await p.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(['blob:','data:'].includes(u.protocol)||u.origin===origin&&u.pathname.startsWith(mount))return route.continue()
  problems.push('Blocked out-of-scope request '+u.pathname);return route.abort()
 })
 await p.addInitScript(({guest,pair})=>{
  localStorage.setItem('foundry.lan.f07level',pair?'0':'2')
  localStorage.f07name='UNRELATED'
  sessionStorage.f07='UNRELATED'
  if(guest)Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable','SecurityError')}})
  let locked
  const set=v=>{locked=v;queueMicrotask(()=>document.dispatchEvent(new Event('pointerlockchange')))}
  Object.defineProperty(document,'pointerLockElement',{get:()=>locked})
  Element.prototype.requestPointerLock=async function(){set(this)}
  document.exitPointerLock=()=>set(null)
 },{guest,pair})
 await p.goto(origin+mount+(guest?'index.html':'')+(flag('gl')?'?gl':''),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.ready||!document.getElementById('recover').hidden,null,{timeout:52000})
 assert(await p.evaluate(()=>!!window.ready))
 assert.equal(await p.locator('#careerOpen,#socialOpen,#careerWallet,input[type=password]').count(),0)
 assert.doesNotMatch(await p.innerText('body'),/体验版|公司内网|注册|登录|UNRELATED/)
 await p.fill('#name',guest?'Sable':'Amber')
 await p.waitForTimeout(700)
 return p
}
async function arena(p,map){
 await p.click('[data-map="'+map+'"]')
 await p.click('#create')
 await p.waitForSelector('#start:enabled')
 assert.equal(await p.locator('.slot').count(),{train:2,foundry:12,school:4}[map])
 if(map==='foundry')await p.click('[data-entry=ground]')
}
async function enter(p,name){
 await p.waitForSelector('#hud:visible',{timeout:95000})
 await p.waitForTimeout(4450)
 if(!await p.evaluate(()=>!!document.pointerLockElement))await p.mouse.click(640,350)
 await p.waitForFunction(()=>!!document.pointerLockElement)
 await p.keyboard.down('ControlLeft')
 await p.waitForSelector('#stance:not(:empty)',{timeout:5000})
 await p.keyboard.up('ControlLeft')
 await shot(p,name)
 const audio=await p.evaluate(async()=>{const a=await import('./sound.js');return [a.audioCount,a.diagnostics()]})
 // One new ambient layer per additional arena, other clips stay in the bank.
 assert.equal(audio[1].loads,audio[0]+(pair?0:['foundry','school','train'].indexOf(name)));assert.equal(audio[1].state,'running')
 assert.equal(audio[1].interruptions,0);assert.deepEqual(audio[1].failed,[])
 console.log('PASS',name,await p.evaluate(()=>[r.stats.gpu?'WebGPU':'WebGL',r.stats.calls]),'audio',audio[1].loads)
}
async function exit(p){
 await p.keyboard.press('F1');await p.click('#leaveMatch')
 await p.waitForSelector('#create')
 assert.equal(await p.evaluate(()=>sessionStorage.f07),'UNRELATED')
}
try{
 b=await open(true,{channel:flag('edge')?'msedge':'chrome'})
 const host=await client()
 await shot(host,'base')
 await host.click('#name')
 await host.waitForFunction(async()=>{
  const m=(await import('./sound.js')).musicStatus()
  return m.playing&&m.position>.08
 })
 console.log('PASS lobby music playing before deployment')
 if(pair){
  const guest=await client(true)
  await arena(host,'train')
  await host.click('#copy');await guest.click('#join')
  await guest.fill('#pairIn','bad');await guest.click('#pairGo')
  await guest.waitForFunction(()=>document.querySelector('#pairStatus').textContent.includes('无效'))
  for(const [from,to] of [[host,guest],[guest,host]]){
   await from.waitForFunction(()=>document.querySelector('#pairOut')?.value.startsWith('F07-'))
   await to.fill('#pairIn',await from.inputValue('#pairOut'));await to.click('#pairGo')
  }
  for(const p of clients)await p.waitForSelector('.slot.live')
  console.log('PASS separate clients joined via direct invitation')
  await shot(host,'pair')
  await host.click('#start:enabled')
  await Promise.all([enter(host,'host'),enter(guest,'guest')])
  await exit(guest)
  await host.waitForSelector('.matchBanner',{timeout:46000})
  await host.waitForTimeout(1350);await shot(host,'win')
  await host.click('#again:enabled');await host.waitForSelector('#start')
  console.log('PASS guest exit, local settlement and rematch')
 }else{
  for(const map of ['foundry','school','train']){
   await arena(host,map)
   if(map==='foundry'){
    await host.click('#copy');await host.waitForTimeout(800)
    await host.click('#pairClose')
   }
   await host.click('#start')
   await enter(host,map)
   await exit(host)
  }
  await host.click('#enterRange')
  await host.waitForSelector('#hud:visible',{timeout:52000})
  await host.waitForTimeout(900);await shot(host,'range');await exit(host)
  console.log('PASS solo, all maps and range')
 }
 assert.deepEqual(problems,[])
 console.log('PASS nested static mount, no account UI, no outside requests, no console errors')
} catch(error){
 for(const [i,p] of clients.entries()){
  console.log(await p.evaluate(()=>[document.body.dataset.page,document.getElementById('toast')?.textContent,document.getElementById('pairStatus')?.textContent,document.getElementById('recover')?.innerText?.slice(0,70)]).catch(()=>[]))
  if(!await p.locator('#pairLink[open]').count().catch(()=>true))await shot(p,'failure'+i).catch(()=>{})
 }
 console.log('Errors',problems.slice(0,6));throw error
} finally{await b?.close();server.close()}
