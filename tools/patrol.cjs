// Headless-only playback. Read public snapshots and drive the document's
// virtual controls. No server hooks, position edits, OS events or time scaling.
const fs=require('node:fs')
exports.preload=async function(page){
 const nav=fs.readFileSync('navigation.mjs','utf8').replace('./public/world.mjs','/world.mjs')
 await page.evaluate(async nav=>{
  const url=URL.createObjectURL(new Blob([nav.replace('/world.mjs',location.origin+'/world.mjs')],{type:'text/javascript'}))
  const {path,warmNavigation}=await import(url);URL.revokeObjectURL(url)
  warmNavigation()
  window.planPatrol=path
 },nav)
}
exports.play=async function(page,log,capture){
 if(process.argv.includes('--sample-only'))capture=async()=>{}
 await page.evaluate(async()=>{
  const {distance,visible,guns,eyeHeight}=await import('/world.mjs')
  const {lootFor}=await import('/distribution.mjs')
  const loot=lootFor(s.seed)
  const {gunFor}=await import('/loadout.mjs')
  const {options}=await import('/arsenal.mjs')
  const path=window.planPatrol
  const held=new Set(),buttons=new Set(),key=(code,on)=>{
   if(held.has(code)===on)return
   if(on)held.add(code);else held.delete(code)
   document.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code}))
  }
  const press=code=>{key(code,true);key(code,false)}
  const mouse=(button,on)=>{
   if(buttons.has(button)===on)return
   if(on)buttons.add(button);else buttons.delete(button)
   document.dispatchEvent(new MouseEvent(on?'mousedown':'mouseup',{button}))
  }
  const created=[]
  if(window.GPUDevice){
   for(const method of ['createRenderPipeline','createRenderPipelineAsync','createShaderModule','createTexture']){
    const native=GPUDevice.prototype[method]
    GPUDevice.prototype[method]=function(descriptor){
     const at=performance.now(),ret=native.apply(this,arguments)
     if(created.length<160)created.push([Math.round(at),method.slice(6),Math.round(performance.now()-at),descriptor.label?.slice(0,38)])
     return ret
    }
   }
  }
  const sample=window.samples={ms:[],gpu:[],peak:0,live:0,paused:0,stalls:[],busy:[],created}
  const frametype=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?'long-animation-frame':'longtask'
  const observe=new PerformanceObserver(list=>{
   for(const e of list.getEntries())if(sample.busy.length<24){
    const entry=e.scripts?.slice().sort((a,b)=>b.duration-a.duration)[0]
    sample.busy.push([Math.round(e.startTime),Math.round(e.duration),entry?.sourceFunctionName,entry?.sourceURL?.split('/').at(-1),Math.round(entry?.duration||0)])
   }
  })
  observe.observe({type:frametype})
  let last=0,way=[],next=0,choose=0,grab=-1,med=0,navTime=0,fit=0,target=null
  requestAnimationFrame(function frame(t){
   if(last&&t>last){
    sample.ms.push(t-last);sample.gpu.push(r.stats.ms)
    if(t-last>33.4&&sample.stalls.length<40)sample.stalls.push([Math.round(last),Math.round(t-last),+s.time.toFixed(1),p.weapon,p.shot,p.hp,r.stats.calls])
   }
   last=t
   if(s.phase==='play')requestAnimationFrame(frame);else observe.disconnect()
  })
  const timer=setInterval(()=>{
   if(s.phase!=='play'||!p.hp){
    for(const b of buttons)mouse(b,false)
    for(const c of held)key(c,false)
    clearInterval(timer);return
   }
   if(!document.pointerLockElement){
    sample.paused++
    if(document.querySelector('#backpack').open&&s.time>grab){
     press('KeyB');grab=s.time+.52
    }
    return
   }
   sample.live++
   const t=s.time
   const enemy=s.players.find(q=>q.id!==p.id&&q.hp&&distance(q,p)<Math.min(39,guns[p.weapon].range)&&visible(p,q))
   if(!enemy&&t>=med){
    if(p.hp<61&&s.med)press('KeyH')
    else if(p.armor<48&&s.plates)press('KeyJ')
    med=t+2.6
   }
   if(t>=next){
    const zone=s.zone.next,angle=t*.114
    const candidates=loot.flatMap((v,i)=>s.items[i]==='1'&&gunFor(v.t)>=0&&Math.abs(v.y-p.y)<2?[{v,i,d:distance(v,p)}]:[]).sort((a,b)=>a.d-b.d)
    target=p.weapon===3&&candidates.length?candidates[Math.floor(choose++/3)%Math.min(candidates.length,4)].v:{x:zone.x+zone.r*.52*Math.cos(angle),y:0,z:zone.z+zone.r*.52*Math.sin(angle)}
    const start=performance.now()
    way=path(p,target);navTime+=performance.now()-start;sample.navTime=Math.round(navTime)
    next=t+(p.weapon===3?1.89:3.5)
   }
   while(way.length&&distance(p,way[0])<1)way.shift()
   const n=way[0]||target
   const aim=enemy||n
   const yaw=Math.atan2(aim.x-p.x,p.z-aim.z),error=Math.atan2(Math.sin(yaw-p.yaw),Math.cos(yaw-p.yaw))
   const pitch=enemy?Math.atan2(aim.y+eyeHeight(aim)-p.y-eyeHeight(p)-.3,.01+Math.hypot(aim.x-p.x,aim.z-p.z)):p.weapon===3?-.19:-.07
   document.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.round(Math.max(-.355,Math.min(.355,error*.61))/.00208),movementY:Math.round((p.pitch-pitch)*.56/.00208)}))
   const found=options(p,s,s.items,s.drops).find(o=>o.add)
   if(!enemy&&found&&(p.weapon===3||found.add.gun<0)&&t>grab&&!p.heal){
    if(!document.querySelector('#backpack').open)press('KeyF');else press('KeyB');grab=t+.46
   }
   if(!enemy&&p.weapon!==3&&s.mags[p.weapon]<guns[p.weapon].mag*.34&&s.ammo[p.weapon]&&t>fit&&!p.load&&!p.heal){press('KeyR');fit=t+2}
   const walking=!enemy&&!p.heal&&Math.abs(error)<1.06
   key('KeyW',walking);key('ShiftLeft',walking&&t%11<6.7)
   key('KeyC',!!enemy&&t%6<1.88);key('KeyE',!!enemy&&t%8>6.32)
   mouse(2,!!enemy&&p.weapon!==3)
   mouse(0,!!enemy&&Math.abs(error)<.105&&t%1.74<.78)
  },76)
 })
 const end=Date.now()+466000
 let stage=0,seenWeapon=false,watch=false,mark=0
 while(Date.now()<end){
  const data=await page.evaluate(()=>({phase:s.phase,t:Math.floor(s.time),level:s.zone.stage,gun:p.weapon,hp:p.hp,alive:s.players.filter(v=>v.hp).length,items:s.report.items,shots:s.report.shots,hits:s.report.hits,heap:Math.round(performance.memory.usedJSHeapSize/1048576)}))
  if(data.phase!=='play')break
  if(data.t>=mark){log({test:'patrol',...data});mark=data.t+35}
  if(!seenWeapon&&data.gun!==3){seenWeapon=true;await capture('armed',140)}
  if(data.level!==stage){stage=data.level;await capture('ring'+stage,170)}
  if(!watch&&!data.hp){watch=true;await capture('follow',520)}
  await page.waitForTimeout(2750)
 }
 log(await page.evaluate(()=>({test:'pipelines',created:samples.created})))
 log(await page.evaluate(()=>({test:'long frames',busy:samples.busy,stalls:samples.stalls})))
 log(await page.evaluate(()=>{
  const {ms,gpu,live,paused,navTime}=samples
  if(r.stats.panelTest)return {test:'DOM match without rendering or audio',live,paused,navTime,seconds:Math.round(s.time),report:s.report,winner:s.winner,rank:p.place}
  const total=ms.reduce((a,b)=>a+b,0)
  const at=(arr,p)=>+arr.sort((a,b)=>a-b)[Math.floor(arr.length*p)].toFixed(2)
  return {test:'full match incl captures and spectating',size:[innerWidth,innerHeight],quality:r.level,gpu:r.stats.gpu,frames:ms.length,live,paused,navTime,p95:at(ms,.95),p99:at(ms,.99),avgFPS:+(1000*ms.length/total).toFixed(1),over33:ms.filter(x=>x>33.4).length,peak:at(ms,.99999),medianGPU:at(gpu,.5),seconds:Math.round(s.time),report:s.report,winner:s.winner,rank:p.place}
 }))
}
