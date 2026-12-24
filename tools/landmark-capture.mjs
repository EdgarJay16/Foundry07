// Standalone, headless original rendering paths. Only the camera target
// list is set in this test. No game accounts, gameplay, public requests or UI.
import {open} from './online-guard.cjs'
import {mkdir,readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
const root=resolve('public'),out=resolve('review/polish')
await mkdir(out,{recursive:true})
const src=await readFile(resolve(root,'index.html'),'utf8')
const html=src.slice(0,src.indexOf('<script type="module">'))+'<style>body>*:not(#world){display:none!important}</style>'
const gl=process.argv.includes('--gl')
const cameras={
 foundry:{
  'bridge':[-22,1.64,21.16,-22,.13,18.81],
  'bridge-north':[-18,1.64,-61,-18,.12,-63.74],
  'tunnel':[38,1.64,60.34,38,.05,57.5],
  'tunnel-north':[38,1.64,-60.34,38,.05,-57.5],
  'heron':[-65,2.14,20,-74.5,3.46,16],
  'steel':[-2.5,1.64,37,-5,2.87,25],
  'lines':[-112,1.65,79,-155,13.7,95],
  'porcelain':[6.3,2.86,-39,21,5,-49],
 },
 school:{
  'classroom':[.55,5.62,6.27,5.71,6.01,5.32],
  'radio':[20.33,5.61,5.51,25.43,5.35,5.26],
  'trail':[-13,9.63,9.27,-6.46,9.94,5.36],
  'upper':[8.38,9.65,-1.03,-5,9.73,-.12],
 }
}
const errors=[]
const browser=await open(true)
try{
 for(const [map,places] of Object.entries(cameras)){
  const tab=await browser.newPage({viewport:{width:1152,height:648}})
  tab.on('pageerror',e=>errors.push(String(e)))
  tab.on('console',m=>{
   if(m.type()==='error'||/Destroyed texture|Validation Error/.test(m.text()))errors.push(m.text().slice(0,300))
  })
  await tab.route('**/*',async route=>{
   const {hostname,pathname}=new URL(route.request().url())
   if(hostname!=='art.invalid')return route.abort()
   if(pathname==='/')return route.fulfill({contentType:'text/html',body:html})
   const file=resolve(root,'.'+pathname)
   if(!file.startsWith(root+sep))return route.abort()
   return route.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'application/javascript'}:{})})
  })
  await tab.goto('https://art.invalid/?map='+map+'&clean=1'+(gl?'&gl=1':''))
  const gpu=await tab.evaluate(async gl=>{
   localStorage.f07level=gl?'0':'2'
   const mod=await import('/render.mjs')
   const r=window.r=await mod.createRenderer(document.getElementById('world'),()=>{})
   const state={play:false,id:0,loc:{},weapon:0,players:[],ads:0,bits:0,loading:0,pace:0,kick:0,sway:0}
   window.tick=()=>r.draw(state,1/60,performance.now()*.001)
   window.views=mod.views
   return r.stats.gpu
  },gl)
  for(const [name,p] of Object.entries(places)){
   const stats=await tab.evaluate(async ([x,y,z,u,h,v])=>{
    views[88]=[x,y,z,Math.atan2(u-x,z-v),Math.atan2(h-y,Math.hypot(x-u,z-v))]
    setView(88)
    for(let t=0;t<12;t++){await new Promise(requestAnimationFrame);tick()}
    return [r.stats.calls,r.stats.triangles]
   },p)
   console.log(map,name,gpu,stats)
   await tab.screenshot({path:resolve(out,name+(gl?'-gl':'')+'.jpg'),quality:92})
  }
  await tab.close()
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
