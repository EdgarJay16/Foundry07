import {output} from '../cloud/output.mjs'
// Isolated camera review. Nothing in this script modifies the game server,
// simulates desktop input or touches the user's active browser context.
import {open} from './online-guard.cjs'
import {readFile} from 'node:fs/promises'
import {resolve,extname,sep} from 'node:path'
import {once} from 'node:events'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
const root=resolve('public')
const src=await readFile('public/index.html','utf8')
const page=src.slice(0,src.indexOf('<script type="module">'))+'<style>body>*:not(#world){display:none!important}</style>'
const mime={'.mjs':'application/javascript','.js':'application/javascript','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.glb':'model/gltf-binary'}
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 if(path==='/')return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(page)
 const file=resolve(root,'.'+path),type=mime[extname(file)]
 if(!file.startsWith(root+sep)||!type)return res.writeHead(404).end()
 try{const data=await readFile(file);res.writeHead(200,{'Content-Type':type}).end(data)}
 catch{res.writeHead(404).end()}
})
const gl=process.argv.includes('--gl'),stage=process.argv.includes('--first')?'study':'review',quality=gl?'lite':'high'
server.listen(0,'127.0.0.1')
let browser
try{
 await once(server,'listening')
 browser=await open(true)
 const tab=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 tab.on('pageerror',e=>errors.push(String(e)))
 tab.on('console',m=>{if(m.type()==='error'||/Destroyed texture|Validation Error/.test(m.text()))errors.push(m.text().slice(0,500))})
 await tab.goto('http://127.0.0.1:'+server.address().port+'/?map=train&clean=1'+(gl?'&gl=1':''))
 const info=await tab.evaluate(async gl=>{
  localStorage.f07level=gl?'0':'2'
  const mod=await import('/render.mjs')
  const r=window.r=await mod.createRenderer(document.getElementById('world'),()=>{})
  const state=window.state={play:false,id:0,loc:{},weapon:0,players:[],ads:0,bits:0,loading:0,pace:0,kick:0,sway:0}
  window.tick=()=>r.draw(state,1/60,performance.now()*.001)
  return {gpu:r.stats.gpu,views:mod.views.length}
 },gl)
 console.log(info)
 const action=process.argv.includes('--action')
 for(let n=0;!action&&n<info.views;n++){
  const stats=await tab.evaluate(async n=>{
   setView(n)
   for(let t=0;t<9;t++){await new Promise(requestAnimationFrame);tick()}
   return [r.stats.calls,r.stats.triangles]
  },n)
  console.log('view',n,stats)
  await tab.screenshot({path:resolve(output+'/train-'+stage+'-'+quality+'-'+n+'.jpg'),quality:93})
 }
 if(action){
  const stats=[]
  for(const view of ['spawn','stairs','roof']){
   const current=await tab.evaluate(async view=>{
    const {trainSpawn}=await import('/train.mjs')
    const {move}=await import('/world.mjs')
    const p=state.loc
    if(view==='spawn'){
     Object.assign(p,trainSpawn(0,false),{id:0,hp:100,weapon:3})
     const q={...trainSpawn(1,true),id:1,hp:100,z:24.4,x:0,weapon:1}
     const {lootFor}=await import('/distribution.mjs')
     const layout=lootFor(1414)
     const items=layout.map(l=>l.inactive?'0':'1').join('')
     Object.assign(state,{play:true,weapon:3,pitch:p.pitch,yaw:p.yaw,layout,items,drops:[],players:[p,q],zone:{x:0,z:0,r:450}})
    }else if(view==='stairs'){
     Object.assign(p,{x:1.51,z:35,yaw:0,pitch:.29,weapon:1})
     Object.assign(state,{pitch:.29,weapon:1})
    }else{
     state.pitch=-.12
    }
    const readings=[]
    for(let i=0;i<61;i++){
     await new Promise(requestAnimationFrame)
     if(view!=='spawn')move(p,{x:view==='roof'&&i>30?-.28:0,z:-1},1/60)
     tick()
     if(i>8)readings.push(performance.now())
    }
    return {view,x:p.x,y:p.y,z:p.z,calls:r.stats.calls,tris:r.stats.triangles,gpuMs:r.stats.ms,frameMs:(readings.at(-1)-readings[0])/(readings.length-1)}
   },view)
   console.log(current);stats.push(current)
   await tab.screenshot({path:resolve(output+'/train-action-'+quality+'-'+view+'.jpg'),quality:92})
  }
  assert(stats[1].y>0&&stats[1].y<3.2,'Player did not reach the stairs')
  assert(Math.abs(stats[2].y-3.2)<.04,'Player did not reach the roof')
 }
 assert.deepEqual(errors,[])
}finally{
 await browser?.close()
 server.close()
}
