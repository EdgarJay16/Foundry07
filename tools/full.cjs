module.exports=async (t,shot)=>{
 let stages=new Set(),events=[],spectated=false,diagnostics=[],startTime=new Date().toISOString(),nextSample=0
 t.on('websocket',s=>s.on('framereceived',({payload})=>{
  let m=JSON.parse(payload)
  if(m.event==='state'){if(m.zone.stage)stages.add(m.zone.stage)}
  else if(['end','kill','joined'].includes(m.event))events.push([m.event,m.source,m.target,m.winner])
 }))
 await t.click('#create');await t.waitForSelector('#start')
 let room=await t.locator('#copy').innerText()
 await t.click('#start');await t.waitForSelector('#hud',{state:'visible'})
 let start=Date.now()
 await t.evaluate(()=>{
  window.samples=[];let last=performance.now()
  function sample(now){
   if(document.querySelector('#hud').hidden)return
   window.samples.push([now-last,r.stats.ms,r.stats.calls,r.stats.triangles,r.stats.scale]);last=now
   requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
 })
 await shot('start')
 if(process.env.INPUT){
  await t.waitForTimeout(4510)
  await t.keyboard.down('w');await t.waitForTimeout(757);await t.keyboard.up('w')
  await t.waitForTimeout(176)
  await t.keyboard.press('f')
  await t.waitForTimeout(420)
  await shot('equipment')
  if(!/K-39|SR-7/.test(await t.locator('#ammo').innerText()))throw Error('Spawn loot unavailable')
  await t.mouse.down({button:'right'});await t.waitForTimeout(390)
  await t.mouse.down();await t.waitForTimeout(1030);await shot('burst');await t.mouse.up()
  await t.mouse.up({button:'right'});await t.keyboard.press('r')
  await t.waitForTimeout(2360)
  await t.keyboard.down('m');await t.waitForTimeout(210);await shot('map');await t.keyboard.up('m')
  await t.keyboard.press('F1');await t.waitForTimeout(355);await shot('options')
  await t.click('#done')
 }
 while(!(await t.locator('#again').count())){
  if(Date.now()-start>455000)throw Error('match timeout')
  if(!spectated&&(await t.locator('#spectate').innerText())){spectated=true;await t.keyboard.press('Tab');await shot('spectate')}
  if(Date.now()>=nextSample){
   const record=await t.evaluate(async()=>{
    const snd=await import('/sound.mjs')
    return {t:performance.now(),memory:performance.memory?.usedJSHeapSize,stats:r.stats,render:r.renderer.info.memory,audio:snd.diagnostics()}
   })
   diagnostics.push(record);nextSample=Date.now()+16000
  }
  await t.waitForTimeout(450)
 }
 await shot('winner')
 const profile=await t.evaluate(()=>{
  let rows=window.samples.slice(5),d=rows.map(r=>r[0]).sort((a,b)=>a-b),get=(x,p)=>x[Math.floor(x.length*p)]
  return {width:innerWidth,height:innerHeight,backend:r.stats.gpu?'WebGPU':'WebGL2',level:r.level,frames:d.length,
   sec:d.reduce((a,b)=>a+b,0)/1000,meanFPS:1000*d.length/d.reduce((a,b)=>a+b,0),
   medianMs:get(d,.5),p95Ms:get(d,.95),p99Ms:get(d,.99),msOver33:d.filter(n=>n>33).length,
   medianGPUms:get(rows.map(q=>q[1]).sort((a,b)=>a-b),.5),maxCalls:rows.reduce((v,r)=>Math.max(v,r[2]),0),maxTriangles:rows.reduce((v,r)=>Math.max(v,r[3]),0),minScale:rows.reduce((v,r)=>Math.min(v,r[4]),1),maxScale:rows.reduce((v,r)=>Math.max(v,r[4]),0)}
 })
 console.log('profile',profile)
 require('node:fs').writeFileSync('review/'+process.argv[2]+'-profile.json',JSON.stringify({profile,speed:Number(process.env.SPEED||1),stages:Array.from(stages),events,spectated,startTime,endTime:new Date().toISOString(),diagnostics},null,2))
 console.log('match',await t.locator('#menu').innerText(),room,events,'stages',Array.from(stages),'spectate',spectated)
 await t.click('#rank');await t.waitForTimeout(470);await shot('standings')
 const places=await t.locator('#board tbody tr').evaluateAll(rows=>rows.map(r=>Number(r.querySelector('td').textContent)))
 if(places.join('')!=='123456'||await t.locator('#board .mine').count()!==1)throw Error('Inconsistent standings')
 await t.click('#dismiss')
 await t.click('#again');await t.waitForSelector('#start')
 if(await t.locator('#copy').innerText()!==room)throw Error('room changed')
 await t.click('#start');await t.waitForSelector('#hud',{state:'visible'});await t.waitForTimeout(1200)
 await shot('rematch')
 if(events.filter(e=>e[0]==='kill').length!==5||events.filter(e=>e[0]==='end').length!==1)throw Error('Invalid match result')
 if(diagnostics.some(d=>d.audio.loops!==6||d.audio.failed.length||d.audio.state!=='running'))throw Error('Audio failure')
}
