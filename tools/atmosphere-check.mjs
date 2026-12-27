// Reproducible field photography and moving-camera timings. Only the local
// build is served, with an isolated browser and all evidence off the system disk.
import {open} from './online-guard.cjs'
import {root} from './devcache.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [label='review',...args]=process.argv.slice(2)
assert(/^[a-z0-9_-]+$/.test(label))
const folder=join(root,'atmosphere',label)
mkdirSync(folder,{recursive:true})
const gl=args.includes('--gl'),full=args.includes('--1080'),test=args.includes('--profile')
const seconds=Number(args.find(a=>a.startsWith('--seconds='))?.split('=')[1]||8)
assert(Number.isFinite(seconds)&&seconds>=1&&seconds<=1800)
const maps={
 relay:{
  wheel:0,core:1,carousel:2,candy:3,
  theatre:[26,2,-21,1.23,.14],arcade:[-7,1.66,34,-.31,.125],
  spawn:[-60,1.64,42,.96,.035],alley:[13,1.64,-35,.65,.04],
  ground:[-8,1.65,-3,1.5,-.26],gates:[18,3.4,32,-.61,.054],
  pits:[-28,2.1,21,-1.97,.109],sweets:[27,2,20,1.96,.112],
  gatehouse:[-29,1.68,-22,-1.147,.102],deco:[31,1.68,-28,1.42,.08],
  arcadeWalk:[42.2,1.65,28,1.53,.06],velvet:[48.5,1.61,-28,-1.45,.05],
  canopy:[-41.58,1.6,-28,-1.73,.065],start:[-41,1.7,28,-1.57,.024],
  runway:[-11,1.75,32,0,-.136],court:[28,1.74,35,1.19,-.133],
  exits:[59,1.7,-42,.65,-.09],grid:[-60.4,1.61,35,.19,-.339],tiles:[51,1.67,14,1.03,-.56]
 },
 tide:{
  yard:0,aisle:1,lock:2,crane:3,
  pump:[4,1.62,11,1.49,.15],gantry:[44,4.7,-18,-1.06,-.05],
  spawn:[0,1.63,48,0,.015],shore:[36,1.7,-9,.91,.081],
  ground:[-4,1.6,15,.23,-.27],valve:[-39,1.63,4,1.5,.04]
 }
}
const host=await testHost(false,true)
let browser
const issues=[],results={}
try{
 browser=await open(true,{channel:args.includes('--edge')?'msedge':'chrome'})
 for(const [id,places] of Object.entries(maps)){
  if((args.includes('tide')||args.includes('relay'))&&!args.includes(id))continue
  const p=await browser.newPage({viewport:full?{width:1920,height:1080}:{width:1152,height:648}})
  p.on('pageerror',e=>{console.log(e.stack?.slice(0,350));issues.push(e.message)})
  p.on('console',m=>{if(m.type()==='error'||/Destroyed texture|Validation Error/.test(m.text()))issues.push(m.text().slice(0,250))})
  p.on('response',r=>{if(r.status()>=400)issues.push([r.status(),r.url()])})
  await p.addInitScript(level=>{localStorage.f07level=level;localStorage.f07auto='0'},gl?'0':args.includes('--ultra')?'3':'2')
  await p.goto(host.url+'/?clean=1&map='+id+(gl?'&gl=1':''))
  await p.waitForFunction(()=>window.ready||!document.querySelector('#recover').hidden,null,{timeout:70000})
  assert(await p.evaluate(()=>window.ready),JSON.stringify(issues)+' '+await p.textContent('#recover'))
  await p.evaluate(async()=>{
   window.poses=(await import('/render.mjs')).views
   window.aim=pos=>{
    if(typeof pos==='number')setView(pos)
    else{poses[80]=pos;setView(80)}
   }
  })
  if(!args.includes('--skip-stills'))for(const [name,pos] of Object.entries(places)){
   if(args.includes('--overview')&&!['yard','wheel','pump','carousel'].includes(name))continue
   await p.evaluate(pos=>aim(pos),pos)
   await p.waitForTimeout(520)
   await p.screenshot({path:join(folder,id+'-'+name+'.jpg'),quality:92})
  }
  if(test)results[id]=await p.evaluate(async ({places,seconds})=>{
   // The original ten-camera circuit is the invariant benchmark.
   const posesList=Object.values(places).slice(0,10).map(pos=>Number.isInteger(pos)?poses[pos]:pos)
   const samples=[],draw=r.draw
   const begin=performance.now(),warm=1800
   let last
   r.draw=(s,dt,t)=>{
    const now=performance.now(),ms=now-begin-warm,idx=Math.floor(Math.max(0,ms)*.001)
    const pos=posesList[idx%posesList.length].slice()
    pos[3]+=.25*Math.sin(t*2)
    aim(pos)
    draw(s,dt,t)
    if(last&&ms>0)samples.push([now-last,performance.now()-now,r.stats.calls,r.stats.triangles,r.stats.ms])
    last=now
   }
   await new Promise(resolve=>setTimeout(resolve,seconds*1000+warm))
   r.draw=draw
   const med=(idx,p=.5)=>{
    const a=samples.map(row=>row[idx]).sort((x,y)=>x-y)
    return +(a[Math.floor(p*a.length)]||0).toFixed(2)
   }
   return {gpu:r.stats.gpu,scale:r.stats.scale,frames:samples.length,calls:med(2),triangles:med(3),cpu50:med(1),cpu95:med(1,.95),gpu50:med(4),gpu95:med(4,.95),frame50:med(0),frame95:med(0,.95),frame99:med(0,.99),long:samples.filter(a=>a[0]>50).length}
  },{places,seconds})
  console.log(id,results[id]||'captured')
  await p.close()
 }
 writeFileSync(join(folder,'render.json'),JSON.stringify({label,gl,full,seconds,results,issues:issues.slice(0,6)},null,2))
 assert.deepEqual(issues.slice(0,4),[])
}finally{await browser?.close();await host.stop()}
