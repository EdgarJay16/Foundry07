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
 tide:{
  wheel:0,core:1,carousel:2,candy:3,
  theatre:[26,2,-21,1.23,.14],arcade:[-7,1.66,34,-.31,.125],
  spawn:[-4,1.64,51,-.39,.085],alley:[13,1.64,-35,.65,.04],
  ground:[-8,1.65,-3,1.5,-.26],gates:[18,3.4,32,-.61,.054],
  pits:[-28,2.1,21,-1.97,.109],sweets:[27,2,20,1.96,.112],
  gatehouse:[-29,1.68,-22,-1.147,.102],deco:[31,1.68,-28,1.42,.08],
  arcadeWalk:[42.2,1.65,28,1.53,.06],velvet:[48.5,1.61,-28,-1.45,.05],
  canopy:[-41.58,1.6,-28,-1.73,.065],start:[-41,1.7,28,-1.57,.024],
  runway:[-11,1.75,32,0,-.136],court:[28,1.74,35,1.19,-.133],
  exits:[59,1.7,-42,.65,-.09],grid:[-60.4,1.61,35,.19,-.339],tiles:[51,1.67,14,1.03,-.56]
 },
 relay:{
  hall:0,clock:1,train:2,bridge:3,dispatch:4,lounge:5,mail:6,
  west:[-58,1.65,5,.47,.152],stairs:[12,1.6,3,2.92,.175],
  spawn:[-75,1.67,51,1.18,.09],coach:[36,1.64,11,1.19,.05],mosaic:[4,1.77,2,-1.14,-.29]
 }
}
if(args.includes('--portraits')){
 maps.tide={
  wheel:0,bridge:[-13,7.4,37,.339,.246],stage:[7.8,6.45,43,-.213,.226],
  deck:[0,8.16,39,.011,.21],midway:[17,7.2,-41,-2.748,.2],north:[-3,7.34,-45,3.08,.168]
 }
 maps.relay={
  centre:[0,7.3,23,0,.031],diagonal:[9.6,7.4,20.4,-.435,.053],bridge:[-5,7.53,-22.89,2.93,.108],
  mile:[-6.8,4.1,17.3,.37,.178],east:[18,6.32,7,-1.177,.158],north:[7,5.9,-19,-2.788,.103],
  offset:[-12,6.7,-17,2.523,.141],track:[-26,8.1,4,1.421,.016]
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
  if(args.includes('--sockets')){
   const points=await p.evaluate(async id=>{
    const {points}= (await import('/district.mjs')).district(id==='tide')
    const draw=r.draw
    window.showSite=(site,offset)=>{
     const [x,z,,,y]=points[site]
     const loc={x:x+offset*.24,y:y+1.64,z:z+offset}
     const zone={next:{x,y,z,r:2.6},ex:{phase:1,site,progress:55,elite:-1,owner:-1}}
     r.draw=(s,dt,t)=>draw({...s,loc,zone,play:true,replay:true,id:0,players:[],items:'',drops:[],ads:0,
      yaw:-Math.atan(.24),pitch:-Math.atan2(1.59,offset),weapon:3},dt,t)
    }
    window.endSites=()=>{r.draw=draw}
    return points
   },id)
   for(const site of points.keys()){
    await p.evaluate(site=>showSite(site,1.95),site)
    await p.waitForTimeout(440)
    await p.screenshot({path:join(folder,id+'-socket-'+site+'.jpg'),quality:92})
   }
   await p.evaluate(()=>endSites())
  }
  if(!args.includes('--skip-stills'))for(const [name,pos] of Object.entries(places)){
   if(args.includes('--overview')&&!['hall','wheel','clock','carousel'].includes(name))continue
   if(args.includes('--covers')&&pos!==0)continue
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
