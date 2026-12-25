// A twelve-seat room with eleven scripted guests. Only replace render inputs, never
// local prediction, network commands, game state, or the server's tick clock.
import assert from 'node:assert/strict'
export async function hallTest(p,breakdown,shot){
 const results=await p.evaluate(async breakdown=>{
  const r=window.r,renderer=r.renderer,original=r.draw
  const next=()=>new Promise(requestAnimationFrame)
  const {lootFor}=await import('/distribution.mjs')
  const layout=lootFor(741),items=layout.map(x=>x.inactive?'0':'1').join('')
  const spawn=[[-22,12],[-8,-5],[39,3],[46,10],[-45,24],[-90,64],[-30,15],[6,-16],[12,19],[-41,-4],[25,-22]]
  const rows=[],pass={},backend=renderer.backend,draw=backend.draw
  let start,prev,row,forced
  const allocations={},restore=[]
  if(breakdown)for(const k of ['createRenderPipeline','createProgram','createBindings','createAttribute','createIndexAttribute','createTexture']){
   const f=backend[k]
   if(!f)continue
   restore.push(()=>backend[k]=f)
   backend[k]=function(...a){
    const bin=Math.floor(row?.elapsed||0)
    const v=allocations[bin]??={}
    v[k]=(v[k]||0)+1
    if(k==='createRenderPipeline'){
     const {object,material}=a[0]
     const n=(object?.name||object?.type)+'-'+material?.type
     v[n]=(v[n]||0)+1
    }
    return f.apply(this,a)
   }
  }
  const cameras=[
   [-32.91,0,23.39,-.75,-.019],[-35,.45,21,.39,.115],[-30,1.67,11,-.34,.09],
   [44.8,0,.25,4.0841,-.195],[-14,14.22,-29,-1.14,.23],[-94.614,0,67.573,-1.73,.019]]
  r.draw=(s,dt,t)=>{
   if(!s.play||s.results)return original(s,dt,t)
   start??=t
   const elapsed=t-start,idx=forced??Math.floor(elapsed/2)%cameras.length
   const [x,y,z,a,pitch]=cameras[idx]
   const phase=forced==null?(elapsed%2)*Math.PI:0
   const loc={...s.loc,x:x+Math.sin(phase)*.45,y,z,peek:0}
   const now=performance.now()
   if(prev)row.ms=now-prev
   row={idx,elapsed};prev=now
   const players=s.players.map((p,i)=>{
    if(!i)return p
    const [x,z]=spawn[(i-1)%spawn.length]
    return {...p,x,z,y:0,yaw:i*1.1,weapon:1,bits:0}
   })
   original({...s,loc,players,layout,items,yaw:a+phase,pitch,weapon:1,bits:0,ads:Math.max(0,Math.sin(phase*2))**4},dt,t)
   row.cpu=performance.now()-now
   row.calls=renderer.info.render.drawCalls;row.tris=renderer.info.render.triangles
   row.scale=r.stats.scale;row.gpu=r.stats.ms
   rows.push(row)
  }
  try{
   const until=performance.now()+31000
   while((row?.elapsed??0)<24&&performance.now()<until)await next()
   if(!row||row.elapsed<24)throw Error('Expected 2 laps, got '+row?.elapsed)
   const stats=data=>{
    const q=(key,p)=>data.map(x=>x[key]).sort((a,b)=>a-b)[Math.ceil(data.length*p)-1]
    const sum=data.reduce((n,x)=>n+x.ms,0),n=Math.ceil(data.length*.01)
    const tail=data.map(x=>x.ms).sort((a,b)=>b-a).slice(0,n).reduce((a,b)=>a+b,0)
    return Object.fromEntries(Object.entries({frames:data.length,fps:1000*data.length/sum,low:1000*n/tail,
     p95:q('ms',.95),p99:q('ms',.99),max:q('ms',1),over16:data.filter(x=>x.ms>1000/60).length,
     over50:data.filter(x=>x.ms>50).length,cpu95:q('cpu',.95),calls:q('calls',.5),calls95:q('calls',.95),
     tri50:q('tris',.5),tri95:q('tris',.95),gpu50:q('gpu',.5),minScale:q('scale',.001)}).map(([k,v])=>[k,+v.toFixed(2)]))
   }
   const all=rows.filter(x=>x.elapsed<24)
   const report={size:[innerWidth,innerHeight],webgpu:r.stats.gpu,level:r.level,all:stats(all),
    worst:[...all].sort((a,b)=>b.ms-a.ms).slice(0,5).map(x=>[+x.elapsed.toFixed(3),+x.ms.toFixed(2),+x.cpu.toFixed(2),x.calls]),
    cold:stats(all.filter(x=>x.elapsed<12)),warm:stats(all.filter(x=>x.elapsed>=12))}
   if(breakdown){
    report.allocations=allocations
    for(const f of restore)f()
    forced=1
    for(let i=0;i<12;i++)await next()
    const before=rows.length
    backend.draw=function(o,info){
     const key=o.camera===r.cam?'main':o.camera.isOrthographicCamera?'csm'+o.camera.id:
      o.camera.far===440?'mirror':o.camera.far===16?'lamp':'other'
     const v=pass[key]??={calls:0,tris:0,skinned:0,sprites:0,frames:0,frame:null}
     const t=info.render.triangles
     const out=draw.call(this,o,info)
     if(v.frame!==row){v.frames++;v.frame=row}
     v.calls++;v.tris+=info.render.triangles-t
     if(o.object.isSkinnedMesh)v.skinned++
     if(o.object.isSprite)v.sprites++
     return out
    }
    const end=performance.now()+14000
    while(rows.length-before<65&&performance.now()<end)await next()
    if(rows.length===before)throw Error('Camera stopped during pass inspection')
    backend.draw=draw
    for(const v of Object.values(pass)){
     delete v.frame
     for(const k of ['calls','tris','skinned','sprites'])v[k]=Math.round(v[k]/v.frames)
    }
    report.pass=pass
   }
   window.hallPose=i=>{forced=i}
   window.leaveHall=()=>{r.draw=original}
   return report
  }finally{backend.draw=draw;for(const f of restore)f()}
 },breakdown)
 console.log('HALL',JSON.stringify(results))
 assert(results.all.tri50>10000&&results.all.calls>10)
 for(const i of [1,3]){
  await p.evaluate(i=>window.hallPose(i),i)
  await p.waitForTimeout(540)
  await shot('hall-'+results.level+'-'+i)
 }
 await p.evaluate(()=>{window.leaveHall();delete window.hallPose;delete window.leaveHall})
}
