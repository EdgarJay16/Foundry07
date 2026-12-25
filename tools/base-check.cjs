// Standalone smoke test for the dispatch bay. Nothing outside public/ is served.
// Screenshots, test profiles and browser cache live in the private QA directory.
const {open}=require('./online-guard.cjs')
const {root}=require('./devcache.cjs')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {mkdirSync,createReadStream,statSync}=require('node:fs')
const {resolve,sep,extname}=require('node:path')
const assert=require('node:assert/strict')
const dir=resolve(root,'base-operator'),site=resolve(__dirname,'../public')
mkdirSync(dir,{recursive:true})
const minimal='<meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;overflow:hidden}canvas{width:100vw;height:100vh}</style><script type="importmap">{"imports":{"three":"/vendor/three.webgpu.min.js","three/webgpu":"/vendor/three.webgpu.min.js","three/tsl":"/vendor/three.tsl.min.js"}}</script><canvas id="scene"></canvas><div id="exhibit" hidden><div class="spin"><span>rotate</span></div></div><div id="hud" hidden><i id="cross"></i><i id="hit"></i></div>'
const mime={'.js':'text/javascript','.mjs':'text/javascript','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png'}
const gl=process.argv.includes('--gl'),small=process.argv.includes('--small'),stage=process.argv.includes('--stage'),all=process.argv.includes('--all')
const profile=process.argv.includes('--profile')
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost/').pathname
 if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(minimal)}
 const filename=resolve(site,path.slice(1))
 if(!filename.startsWith(site+sep)||!mime[extname(filename)]||!statSync(filename,{throwIfNoEntry:false})?.isFile()){
  res.writeHead(404);return res.end()
 }
 res.writeHead(200,{'Content-Type':mime[extname(filename)]})
 createReadStream(filename).on('error',()=>res.destroy()).pipe(res)
})
async function run(){
 let browser
 try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  browser=await open(true)
  const width=small?1280:1920,height=small?720:1080
  const page=await browser.newPage({viewport:{width,height}})
  const problems=[]
  let warnings=0
  page.on('pageerror',err=>{console.log('error',err.stack);problems.push(err.message)})
  page.on('console',m=>{
   const text=m.text()
   if(m.type()==='error'||/validation error|Destroyed texture|invalid.*(?:bind group|texture|command buffer)/i.test(text)){
    problems.push(text.slice(0,160))
    if(problems.length<6)console.log(text.slice(0,480))
   }else if(m.type()==='warning'&&warnings++<4)console.log(text.slice(0,350))
  })
  page.on('response',r=>{if(r.status()>=400)problems.push(new URL(r.url()).pathname)})
  await page.goto('http://127.0.0.1:'+server.address().port+'/'+(gl?'?gl':''))
  await page.evaluate(async()=>{
   localStorage.f07level=location.search?'0':'2'
   const {createBaseStage}=await import('/base-stage.mjs')
   const canvas=document.querySelector('#scene')
   const start=performance.now()
   const bay=window.bay=await createBaseStage(canvas)
   window.loadMs=Math.round(performance.now()-start)
   window.stalls=[]
   window.state={look:'0210100444'}
   let last=0
   function tick(now){
    if(!window.paused){
     const begin=performance.now()
     bay.draw(state,Math.min(.05,(now-last)*.001),now*.001)
     if(window.samples)window.samples.push([performance.now()-begin,now-last,bay.stats.ms])
     if(!window.firstMs)window.firstMs=Math.round(performance.now()-start)
     if(!window.samples&&last&&now-last>48&&window.stalls.length<6){
      window.stalls.push({t:Math.round(now-start),frame:Math.round(now-last),update:Math.round(performance.now()-begin)})
     }
    }
    last=now
    requestAnimationFrame(tick)
   }
   requestAnimationFrame(tick)
  })
  async function shot(id,ms=540){
   await page.waitForTimeout(ms)
   await page.screenshot({path:resolve(dir,'bay-'+(gl?'gl-':'')+id+'.jpg'),quality:95})
  }
  await shot('hero',1820)
  const init=await page.evaluate(()=>({loadMs,firstMs,stalls,stats:bay.stats,assets:performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname).filter(v=>v.startsWith('/assets/'))}))
  console.log('Startup',init)
  assert.equal(init.assets.filter(x=>x.endsWith('.glb')).length,3)
  assert(!init.assets.some(x=>/sky\.jpg|yard\.png|campus-day\.jpg|pane\.png/.test(x)))
  assert(init.stats.triangles>9000)
  if(profile){
   for(const fitting of [false,true]){
    await page.evaluate(active=>{
     state={look:'0210100444'}
     if(active)state.fitting=aspect=>({x:.218*aspect*2.3,y:-1.04,z:-2.3,pitch:-.038,yaw:-2.6,fitting:true})
    },fitting)
    await page.waitForTimeout(500)
    await page.evaluate(()=>{window.samples=[]})
    await page.waitForTimeout(3400)
    const metric=await page.evaluate(()=>{
     const pct=(index,f)=>{
      const s=samples.map(x=>x[index]).sort((a,b)=>a-b)
      return +s[Math.floor(s.length*f)].toFixed(3)
     }
     const out={presented:bay.stats.fps,rAF:samples.length,cpuP50:pct(0,.5),cpuP95:pct(0,.95),frameP95:pct(1,.95),gpuP95:pct(2,.95)}
     window.samples=null
     return out
    })
    console.log(fitting?'Dressing':'Lobby',metric)
   }
  }
  if(all){
   for(const [id,depth,y,yaw,look,melee] of [
    ['front',2.77,.876,0,'0210100444'],['rear',2.77,.876,3.17,'0210100444'],
    ['legs',1.18,.482,.38,'0210100444'],['boot',.79,.251,1.05,'0210100444'],['pack',1.25,1.24,3.46,'0210100444'],
    ['torso',1.52,1.302,.23,'0210100444'],['side',1.52,1.302,1.23,'4133222376'],
    ['head',.87,1.612,.09,'0210100444'],['optic',.87,1.612,-.42,'3021111563'],
    ['helmet',.87,1.612,1.72,'2354020454'],['knife',2.77,.876,.82,'0210100444',0],
    ['katana',2.77,.876,.82,'0210100444',1],['pan',2.77,.876,.82,'0210100444',2],['hammer',2.77,.876,.82,'0210100444',3]
   ]){
    await page.evaluate(({depth,y,yaw,look,melee})=>{
     state={look,melee:0,previewMelee:melee??null,fitting:aspect=>({x:.218*aspect*depth,y:-y,z:-depth,pitch:-.038,yaw:-Math.PI+Math.atan(.218*aspect)+yaw,fitting:true})}
    },{depth,y,yaw,look,melee})
    await shot(id,320)
   }
   for(const skin of [0,1,2,3]){
    await page.evaluate(n=>{state={previewMelee:n,inspect:{id:3,az:0,elev:.07,drag:false}}},skin)
    await shot('blade'+skin,340)
   }
   // Hold a real network request open until the gallery reports the
   // transition. The old avatar must not flash behind weapon statistics.
   let resume
   const waiting=new Promise(resolve=>{resume=resolve})
   await page.route('**/assets/w11.glb',async route=>{await waiting;await route.continue()},{times:1})
   try{
    await page.evaluate(()=>{state={inspect:{id:11,az:0,elev:.08,drag:false}}})
    await page.waitForFunction(()=>document.querySelector('#exhibit').ariaBusy==='true',null,{timeout:5000})
    const pending=await page.evaluate(()=>({triangles:bay.stats.triangles,label:document.querySelector('.spin span').textContent}))
    assert(pending.triangles<500&&pending.label!=='rotate',JSON.stringify(pending))
   }finally{resume()}
   await page.waitForFunction(()=>!document.querySelector('#exhibit').ariaBusy&&document.querySelector('.spin span').textContent==='rotate',null,{timeout:6000})
   for(const id of [0,3,11]){
    await page.evaluate(id=>{state={inspect:{id,az:0,elev:.08,drag:false}}},id)
    await shot('item'+id,820)
   }
   await page.setViewportSize({width:1440,height:810})
   await page.evaluate(()=>{state={look:'3021111563'}})
   await shot('resize')
  }
  if(stage){
   console.log('Checking round trip')
   const result=await page.evaluate(async()=>{
    window.paused=true
    const {createRenderer}=await import('/render.mjs')
    const canvas=document.querySelector('#scene')
    bay.suspend();bay.suspend()
    const level=await createRenderer(canvas,()=>{})
    window.cachedLevel=new WeakRef(level)
    const shared=level.renderer===bay.renderer
    const {createBaseStage}=await import('/base-stage.mjs')
    const reused=(await createBaseStage(canvas))===bay
    state={look:'6442321352'}
    window.paused=false
    return {shared,reused}
   })
   assert(result.shared&&result.reused)
   await shot('return',900)
   await page.evaluate(async()=>{
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    for(let i=0;i<3;i++){
     bay.suspend()
     await next()
     bay.activate()
     await next();await next()
    }
   })
   await shot('reused',300)
  }
  if(process.argv.includes('--range')){
   const {writeFileSync}=require('node:fs')
   const devtools=await page.context().newCDPSession(page)
   const history=[],cycles=process.argv.includes('--soak')?12:3
   const sample=async phase=>{
    await page.evaluate(async()=>{
     const queue=bay.renderer.backend.device?.queue
     if(queue?.onSubmittedWorkDone)await queue.onSubmittedWorkDone()
    })
    await devtools.send('HeapProfiler.collectGarbage')
    const heap=await devtools.send('Runtime.getHeapUsage')
    const status=await page.evaluate(async()=>{
     const {sharedDevice}=await import('/render.mjs')
     const pool=await sharedDevice(document.querySelector('#scene'))
     const {geometries,textures}=bay.renderer.info.memory
     const shaders=bay.renderer._nodes?.nodeBuilderCache?.size
     const loaded=await Promise.all([...pool.assets].filter(([key])=>/(?:^|\/)([cnm][012456]|pane|vapor|halo)\.(png|jpg)$/.test(key)).map(([,t])=>t))
     let hooks=0
     for(const map of new Set(loaded))hooks+=map._listeners?.dispose?.length||0
     return {stages:[...pool.stages.keys()],assets:pool.assets.size,geometries,textures,shaders,hooks}
    })
    const mb=n=>+(n/1048576).toFixed(2)
    const data={phase,...status,heap:mb(heap.usedSize),buffers:mb(heap.backingStorageSize)}
    history.push(data)
    console.log(data)
   }
   await page.evaluate(()=>{window.paused=true})
   await sample('base')
   if(process.argv.includes('--recover')&&!init.stats.software){
    const interrupted=await page.evaluate(async()=>{
     const {createRange}=await import('/range.mjs')
     const {createRenderer,sharedDevice}=await import('/render.mjs')
     const {switchWorld}=await import('/world.mjs')
     const canvas=document.querySelector('#scene')
     await switchWorld('foundry',true)
     const pool=await sharedDevice(canvas)
     bay.suspend()
     try{
      await createRenderer(canvas,p=>{if(p>=.88)throw Error('QA after first submission')},createRange())
     }catch(error){
      if(error.message!=='QA after first submission')throw error
      await switchWorld('foundry',true)
      bay.activate()
      bay.draw({look:'0210100444'},1/60,performance.now()*.001)
      return ![...pool.stages.keys()].some(k=>k.startsWith('range:'))
     }
     return false
    })
    assert(interrupted)
    await sample('recovered')
   }
   for(let i=0;i<cycles;i++){
    const metrics=await page.evaluate(async({i,profile})=>{
     const canvas=document.querySelector('#scene')
     const {createRange}=await import('/range.mjs')
     const {createRenderer}=await import('/render.mjs')
     const {switchWorld}=await import('/world.mjs')
     await switchWorld('foundry',true)
     const practice=createRange()
     bay.suspend()
     const field=await createRenderer(canvas,()=>{},practice)
     const loc=practice.player
     if(i===1)for(let tick=0;tick<9;tick++)practice.step({x:0,z:0,yaw:0,pitch:0,jump:tick===0,seq:tick})
     if(i===2)Object.assign(loc,{x:129.239,z:72,peek:1})
     for(let j=0;j<4;j++){
      const weapon=[0,3,11,10][j]
      practice.select(weapon)
      field.draw({play:true,loc,id:0,players:practice.players,items:'',drops:[],
       yaw:[0,-.58,.31][i],pitch:i===1?.19:0,ads:0,weapon,bits:0,loading:0,pace:0,kick:0,sway:0,zone:practice.zone},1/60,i+1+j/60)
      await new Promise(requestAnimationFrame)
     }
     if(!i&&profile){
      const weapon=4
      practice.select(weapon)
      const frames=[],update=[],start=performance.now()
      let last=start
      for(let j=0;j<144;j++){
       const stamp=await new Promise(requestAnimationFrame)
       const dt=Math.max(1/500,Math.min(.085,(stamp-last)/1000))
       if(j>12)frames.push(stamp-last)
       last=stamp
       const yaw=Math.sin(j*.044)*.442,pitch=.031*Math.sin(j*.069)
       if(j%2===0)practice.step({x:0,z:0,yaw,pitch,seq:j})
       const tick=performance.now()
       field.draw({play:true,loc,id:0,players:practice.players,items:'',drops:[],yaw,pitch,
        ads:0,weapon,bits:0,loading:0,pace:0,kick:0,sway:0,zone:practice.zone},dt,2+j/60)
       if(j>12)update.push(performance.now()-tick)
      }
      const p95=a=>+a.sort((a,b)=>a-b)[Math.floor(a.length*.95)].toFixed(2)
      return {rAFp95:p95(frames),cpuP95:p95(update),...field.stats}
     }
    },{i:i%3,profile:profile&&!i})
    if(metrics)console.log('Range movement',metrics)
    if(i<3)await shot(['range','range-jump','range-lean'][i],80)
    await sample('range'+i)
    if(i===2){
     // The third trip exits through a new range without an intervening
     // lobby. Replacing an identical key must also retire the old scene.
     await page.evaluate(async()=>{
      const {createRange}=await import('/range.mjs')
      const {createRenderer}=await import('/render.mjs')
      await createRenderer(document.querySelector('#scene'),()=>{},createRange())
     })
     await sample('replace')
    }
    await page.evaluate(async()=>{
     const {switchWorld}=await import('/world.mjs')
     await switchWorld('foundry',true)
     bay.activate()
     bay.draw({look:'0210100444'},1/60,performance.now()*.001)
     await new Promise(requestAnimationFrame)
     bay.draw({inspect:{id:3,az:0,elev:.02},previewMelee:1},1/60,performance.now()*.001)
     await new Promise(requestAnimationFrame)
     bay.draw({look:'0210100444'},1/60,performance.now()*.001)
    })
    await sample('return'+i)
   }
   await devtools.detach()
   const runName='range-'+(gl?'gl':'gpu')+(stage?'-resident':'')+(cycles>3?'-soak':'')+(process.argv.includes('--recover')?'-recovery':'')+'.json'
   writeFileSync(resolve(dir,runName),JSON.stringify(history,null,2))
   await shot('range-return',240)
   const exits=history.filter(m=>m.phase.startsWith('return'))
   for(const m of exits)assert(!m.stages.some(k=>k.startsWith('range:')),'Range retained in lobby')
   const first=exits[0],last=exits.at(-1)
   assert.equal(first.assets,last.assets)
   if(!init.stats.software)assert(last.hooks<=first.hooks+2,'Shared texture subscriptions kept growing')
   assert(last.geometries<=first.geometries+2,'Retained GPU geometry after range')
   assert(last.textures<=first.textures+1,'Retained GPU textures after range')
   assert(last.buffers<first.buffers+2,'Retained range vertex arrays')
   assert(last.heap<first.heap+cycles*2,'Retained range scene graphs')
   if(first.shaders!==undefined)assert(last.shaders<=first.shaders+2,'Range shader cache kept growing')
   if(!stage){
    const maps=await page.evaluate(()=>performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname))
    assert(!maps.some(p=>p.endsWith('/yard.png')),'Unseen wet-ground map requested by the firing range')
   }
   if(stage){
    const result=await page.evaluate(async()=>{
     const {createRenderer,sharedDevice}=await import('/render.mjs')
     const canvas=document.querySelector('#scene')
     const pool=await sharedDevice(canvas)
     const kept=pool.stages.has('foundry:'+bay.level)
     bay.suspend()
     const view=await createRenderer(canvas,()=>{})
     const loc={x:0,y:0,z:82,id:0,hp:100,weapon:0,yaw:0,pitch:0,pace:0,travel:0,crouch:0,vy:0,load:0,bits:0}
     const players=[loc,{...loc,id:1,z:77,weapon:10,yaw:2.4}]
     for(const [i,weapon] of [3,10,0].entries()){
      loc.weapon=weapon
      view.draw({play:true,loc,id:0,players,items:'',drops:[],yaw:0,pitch:0,ads:0,
       weapon,bits:0,loading:0,pace:0,kick:0,sway:0,zone:{x:0,z:0,r:185}},1/60,24+i/60)
      await new Promise(requestAnimationFrame)
     }
     return {kept,reused:window.cachedLevel.deref()===view}
    })
    assert(!result.kept||result.reused)
    console.log('Map after range',result)
    await shot('range-to-map',120)
    await page.evaluate(()=>{bay.activate();window.paused=false})
    await shot('restored',280)
   }
  }
  if(process.argv.includes('--tour')){
   await page.evaluate(()=>{window.paused=true})
   for(const [i,arena] of ['train','school','foundry','train'].entries()){
    const data=await page.evaluate(async arena=>{
     const {createRenderer,sharedDevice}=await import('/render.mjs')
     const world=await import('/world.mjs')
     const canvas=document.querySelector('#scene'),pool=await sharedDevice(canvas)
     bay.suspend()
     await world.switchWorld(arena)
     const start=performance.now()
     const view=await createRenderer(canvas,()=>{})
     const z=arena==='train'?40:arena==='school'?0:82
     const loc={id:0,x:0,y:0,z,hp:100,yaw:0,pitch:0,pace:0,travel:0,crouch:0,vy:0,weapon:0,load:0,bits:0}
     const players=[loc,{...loc,id:1,z:z-5,weapon:4,yaw:2.4}]
     for(let j=0;j<5;j++){
      view.draw({play:true,loc,id:0,players,items:'',drops:[],yaw:0,pitch:0,ads:0,
       weapon:0,bits:0,loading:0,pace:0,kick:0,sway:0,zone:{x:0,z:0,r:world.initialRadius||185}},1/60,24+j/60)
      await new Promise(requestAnimationFrame)
     }
     const memory=view.renderer.info.memory
     return {arena,elapsed:Math.round(performance.now()-start),keys:[...pool.stages.keys()],shared:view.renderer===bay.renderer,
      geometries:memory.geometries,textures:memory.textures,match:pool.current===view&&!!view.stats.train===(arena==='train')&&!!view.stats.school===(arena==='school')}
    },arena)
    console.log('Arena transfer',data)
    assert(data.match&&data.shared&&data.keys.length<=3)
    await shot('tour'+i+'-'+arena,80)
    await page.evaluate(async()=>{
     bay.activate()
     bay.draw({look:'0210100444'},1/60,performance.now()*.001)
     await new Promise(requestAnimationFrame)
    })
   }
   await shot('tour-home',150)
  }
  for(const heads of [false,true]){
   if(!process.argv.includes(heads?'--heads':'--roster'))continue
   if(heads)await page.setViewportSize({width:1880,height:640})
   // Use the same screen size at four different LODs to magnify seams, or
   // isolate the authored head and collar from four fixed viewing angles.
   const sheet=await page.evaluate(async heads=>{
    window.paused=true
    const T=await import('three/webgpu')
    const {actor,prepareMaterials}=await import('./rig.mjs')
    const {sharedDevice}=await import('./render.mjs')
    const canvas=document.querySelector('#scene'),pool=await sharedDevice(canvas)
    const {renderer}=pool
    const scene=new T.Scene()
    const crew=await pool.assets.get('crew.glb'),rifle=await pool.assets.get('0.glb')
    if(!pool.prepared&&!window.assetsStyled){
     const images=[]
     let k=13
     for(const i of [4,5,6])for(const channel of ['c','n','m'])images[k++]=await pool.assets.get('stream/'+channel+i+'.jpg')
     const spare={scene:new T.Group()}
     prepareMaterials([rifle,spare,spare,spare,crew],images)
     window.assetsStyled=true
    }
    scene.background=new T.Color(0x35414b)
    renderer.setSize(innerWidth,innerHeight,false)
    const span=heads?.74:2.15,half=span/innerWidth*innerHeight
    const ortho=new T.OrthographicCamera(-span,span,half,-half,.05,16)
    ortho.position.set(0,heads?0:.91,6)
    const key=new T.DirectionalLight(0xffead6,3.92)
    key.position.set(1.1,4.9,3.1)
    const edge=new T.DirectionalLight(0xffaf75,4.81)
    edge.position.set(3.1,1.32,-2.85)
    const rim=new T.DirectionalLight(0x81cbff,6.3)
    rim.position.set(-2,1.69,-3.12)
    scene.add(key,edge,rim,new T.HemisphereLight(0xdeeaff,0xa59387,.83))
    const operators=[]
    const ranges=[2,8,18,45].map(d=>d*innerHeight/1080)
    for(const [i,range] of ranges.entries()){
     const man=actor(scene,crew,[rifle.scene],i)
     const q={id:i,x:(i-1.5)*1.06+.15,y:0,z:0,weapon:0,hp:100,look:'0210100444',pitch:-.11,yaw:-2.515,pace:0,travel:0,load:0,bits:0}
     if(heads)Object.assign(q,{x:0,pitch:-.026,yaw:[1.78,2.71,-2.04,0][i],fitting:true})
     const state={loc:{...q,z:range},play:true,id:97,ads:0,weapon:0,bits:0,players:[q]}
     for(let j=0;j<12;j++)man.update(state,1/60,1+j/60)
     if(heads){
      man.root.updateMatrixWorld(true)
      const bounds=new T.Box3(),point=new T.Vector3()
      man.root.traverse(mesh=>{
       if(!mesh.isSkinnedMesh)return
       const g=mesh.geometry,index=g.index.array,keep=[]
       const {skinIndex:ids,skinWeight:weights}=g.attributes
       const head=mesh.skeleton.bones.map(b=>['Head','Neck'].includes(b.name))
       const hood=v=>{
        for(let k=0;k<4;k++)if(head[ids.array[v*4+k]]&&weights.getComponent(v,k)>.5)return true
        return false
       }
       for(let j=0;j<Math.min(g.drawRange.count,index.length);j+=3){
        const a=index[j],b=index[j+1],c=index[j+2]
        if(hood(a)&&hood(b)&&hood(c))keep.push(a,b,c)
       }
       g.setIndex(keep)
       for(const v of new Set(keep)){
        mesh.getVertexPosition(v,point)
        bounds.expandByPoint(point.applyMatrix4(mesh.matrixWorld))
       }
       mesh.visible=!!keep.length
      })
      man.root.position.add(new T.Vector3((i-1.5)*span*.5,0,0).sub(bounds.getCenter(point)))
     }
     let n=0
     man.root.traverse(obj=>{if(obj.isSkinnedMesh)n+=Math.min(obj.geometry.index.count,obj.geometry.drawRange.count)/3})
     operators.push(n)
    }
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.render(scene,ortho)
    return operators
   },heads)
   await shot(heads?'heads':'roster',280)
   if(heads)assert(sheet.every(n=>n>1000&&n===sheet[0]))
   else assert(sheet.every((n,i)=>n>10000&&(!i||n<sheet[i-1])))
   console.log(heads?'Head angles':'Wardrobe distance tiers',sheet)
  }
  await page.evaluate(()=>{window.paused=true;bay.dispose()})
  assert.deepEqual(problems,[])
  console.log('PASS',gl?'WebGL':'Default','bay test')
 }finally{
  await browser?.close()
  server.close()
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
