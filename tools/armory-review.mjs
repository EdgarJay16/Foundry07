// Fixed cameras on the actual game renderer. No input, player accounts or online rooms.
// .\Dev.cmd node tools/armory-review.mjs --tag=review 0 0-ads 0-load40 2-fire32 3-s1-hit105 3-s2-hero
// --gl covers the real fallback. --hands=earlierTag pairs idle hand details
// with a saved run at the same resolution, equipment and camera direction.
import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
const args=process.argv.slice(2)
const tag=args.find(a=>a.startsWith('--tag='))?.slice(6)||'review'
const jobs=args.filter(a=>!a.startsWith('--'))
const sheet=+args.find(a=>a.startsWith('--sheet='))?.split('=')[1]||0
const hands=args.find(a=>a.startsWith('--hands='))?.slice(8)
if(hands)assert(/^[a-zA-Z\d_-]+$/.test(hands)&&hands!==tag)
assert(Number.isInteger(sheet)&&sheet>=0&&sheet<=5)
if(!jobs.length)for(let i=0;i<13;i++)jobs.push(String(i))
assert(/^[a-zA-Z\d_-]+$/.test(tag))
for(const job of jobs)assert(/^(?:\d|1[012])(?:-[a-z]+\d*)*$/.test(job))
const root=resolve('review','armory-tests',tag)
await mkdir(root,{recursive:true})
const local=await testHost(false,true)
let browser
try{
 browser=await open(true)
 const page=await browser.newPage({viewport:args.includes('--hd')?{width:1920,height:1080}:{width:1344,height:756}})
 if(args.includes('--gl'))await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}))
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname)})
 // Keep the shipping loader and renderer dependencies but isolate the art from HUD and match timing.
 await page.route(local.url+'/',async route=>{const html=await (await route.fetch()).text()
  const map=html.match(/<script type="importmap">[\s\S]*?<\/script>/)[0]
  await route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'+map+'<style>body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh}</style><canvas></canvas><div id="hud" hidden></div>'})
 })
 await page.goto(local.url)
 await page.evaluate(async level=>{
  localStorage.f07level=String(level);localStorage.f07auto='0'
  const {createRenderer}=await import('./render.mjs'),{WeaponRecoil}=await import('./recoil.mjs')
  const {reloadTime}=await import('./loadout.mjs'),{guns}=await import('./world.mjs')
  const r=await createRenderer(document.querySelector('canvas'),()=>{})
  r.renderer.info.autoReset=false
  window.r=r
  window.review=async spec=>{
   window.sample=spec
   const [id,...sub]=spec.split('-'),has=k=>sub.includes(k)
   const amount=(k,def=0)=>{const q=sub.find(v=>v.startsWith(k)&&!isNaN(+v.slice(k.length)));return q?+q.slice(k.length):def}
   const weapon=Number(id),melee=amount('s'),bits=amount('b'),ads=+has('ads')
   const load=amount('load')/100,age=amount('hit',amount('fire',-1))*.001,yaw=amount('yaw')*.01
   const hero=has('hero'),remote=has('remote'),run=has('run'),view=amount('view',-1),portrait=has('portrait')
   const q={id:1,x:-99,y:0,z:90.66,hp:100,yaw:2.49,pitch:-.1,peek:0,crouch:0,pace:0,travel:0,vy:0,speed:0,load:0,heal:0,shot:0,look:'0210100444',weapon,bits,melee}
   const loc={...q,id:0,z:92.5,yaw,pitch:-.091,vz:run?-7:0}
   const state={play:!hero&&!portrait,frontend:portrait,previewMelee:weapon===3?melee:null,
    inspect:hero?{id:weapon,az:amount('az')*.01,elev:.13,drag:true}:null,
    melee,id:0,loc,rounds:amount('rounds',has('empty')?0:1),players:remote?[q]:[],items:'',drops:[],zone:null,yaw,pitch:remote?-.202:-.091,
    weapon:remote?2:weapon,bits:remote?0:bits,ads,kick:0,pace:+run,sway:0,hurt:0,swap:0,bob:0,loading:Math.sin(load*Math.PI),reload:load,emptyReload:has('empty'),run}
   if(has('live'))state.loading=state.reload=0
   let t=12
   const tick=dt=>{t+=dt;r.draw(state,dt,t)}
   const raf=()=>new Promise(requestAnimationFrame)
   r.clearShots()
   r.draw({...state,play:false,inspect:null},.001,t-.01)
   for(let i=0;i<(run?13:3);i++){tick(1/60);await raf()}
   if(has('live')&&load>0){
    const duration=reloadTime(weapon,bits)
    while(state.reload<load){
     const step=Math.min(.041/duration,load-state.reload)
     state.reload+=step
     state.loading=Math.sin(state.reload*Math.PI)
     tick(step*duration);await raf()
    }
   }
   if(age>=0){
    const recoil=new WeaponRecoil(()=>.38)
    if(has('back'))r.muzzle(weapon,bits)
    recoil.fire(weapon,bits,ads);r.muzzle(weapon,bits)
    for(let dt=age;dt>0;){
     const step=Math.min(.015,dt);dt-=step
     recoil.advance(step)
     if(weapon!==3)state.impulse=recoil.pose(ads)
     tick(step);await raf()
    }
   }
   if(view>=0){state.inspectAt=t;for(let dt=view*.001;dt>0;){const step=Math.min(.061,dt);dt-=step;tick(step);await raf()}}
   r.renderer.info.reset()
   tick(.00001);await raf()
   if(weapon===3&&has('combo')){
    let hitAt=0
    window.comboFrame=async frame=>{
     if(frame/30>=hitAt&&hitAt<.9){r.muzzle(3);hitAt+=guns[3].delay}
     tick(1/30);await raf()
    }
   }
   const {gpu,scale}=r.stats
   const {drawCalls:calls,triangles}=r.renderer.info.render
   return {calls,triangles,gpu,scale}
  }
 },args.includes('--lite')?0:2)
 const files=[]
 for(const job of jobs){
  const stats=await page.evaluate(spec=>window.review(spec),job)
  if(args.includes('--gl'))assert.equal(stats.gpu,false)
  const combo=job.startsWith('3-')&&job.split('-').includes('combo')
  for(let j=0;j<(combo?30:1);j++){
   if(combo)await page.evaluate(i=>window.comboFrame(i),j)
   const name=combo?job+'-'+String(j).padStart(2,'0'):job
   const buffer=await page.screenshot({path:resolve(root,name+'.jpg'),type:'jpeg',quality:94})
   if(sheet||hands)files.push([name,buffer.toString('base64')])
  }
  console.log(job,JSON.stringify(stats))
 }
 if(sheet){
  await page.evaluate(async ({files,sheet})=>{
   const node=document.createElement('main')
   node.style.cssText='display:grid;grid-template-columns:repeat('+sheet+',448px);width:max-content;position:absolute;top:0'
   for(const [name,data] of files){
    const cell=document.createElement('div')
    cell.style.cssText='position:relative;width:448px;height:252px'
    const img=new Image(448,252);img.src='data:image/jpeg;base64,'+data
    const text=document.createElement('b');text.textContent=name
    text.style.cssText='position:absolute;left:4px;top:4px;padding:2px 5px;background:#06080b;color:#fff;font:13px monospace'
    cell.append(img,text);node.appendChild(cell)
   }
   document.body.appendChild(node)
   document.body.style.overflow='visible'
   await Promise.all([...node.querySelectorAll('img')].map(img=>img.decode()))
  },{files,sheet})
  await page.locator('main').screenshot({path:resolve(root,'sheet.jpg'),type:'jpeg',quality:94})
 }
 if(hands){
  const pairs=[]
  for(const [name,img] of files){
   if(!name.startsWith('3-')||/-(hit|combo|view|remote|run|hero)/.test(name))continue
   const prior=await readFile(resolve(root,'..',hands,name+'.jpg'))
   pairs.push([name,prior.toString('base64'),img])
  }
  assert(pairs.length,'Include an idle melee camera when comparing hands')
  await page.evaluate(async pairs=>{
   const wall=document.createElement('article')
   wall.style.cssText='display:grid;grid-template-columns:repeat(2,640px);position:absolute;top:0;font:15px monospace;color:white;background:#101517'
   for(const [name,...variants] of pairs)for(const [side,x] of [['L',.132],['R',.56]])for(const [index,data] of variants.entries()){
    const panel=document.createElement('div')
    const crop=document.createElement('div')
    crop.style.cssText='width:640px;height:365px;overflow:hidden'
    const image=new Image(2176,1224)
    image.src='data:image/jpeg;base64,'+data
    image.style.transform='translate('+Math.round(-2176*x)+'px,-859px)'
    crop.append(image)
    const label=document.createElement('div')
    label.style.padding='7px 10px'
    label.textContent=name+' / '+side+' / '+(index?'After':'Before')
    panel.append(crop,label);wall.append(panel)
   }
   document.body.append(wall)
   document.body.style.overflow='visible'
   await Promise.all([...wall.querySelectorAll('img')].map(img=>img.decode()))
  },pairs)
  await page.locator('article').screenshot({path:resolve(root,'hands.jpg'),type:'jpeg',quality:98})
 }
 assert.deepEqual(errors,[])
}finally{
 await browser?.close()
 local.stop()
}
