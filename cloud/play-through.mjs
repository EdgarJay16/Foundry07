// Browser endurance in a real-time, local room against AI. No state overrides.
import assert from 'node:assert/strict'
export async function playThrough(page,n,map,shot,errors){
 const keyboard=page.keyboard
 const run=async index=>{
  assert.equal(await page.locator('#tape span').count(),15,'Stale compass ticks after switching scenes')
  const start=Date.now()
  let control=0,follow=0,segment=0,clip=false
  const maxTime={school:272000,foundry:452000,train:158000}[map]
  async function summary(){
   const data=await page.evaluate(()=>{
    const a=audioTest.diagnostics()
    return {samples:signal.count,active:signal.active,maxQuiet:signal.maxQuiet,interruptions:a.interruptions,
     restarts:a.restarts,resumes:a.resumes,sources:a.active,paths:a.paths,cues:a.remoteCues,voices:a.peakVoices,
     audioTime:Math.round(a.time),meshes:r.renderer.info.memory.geometries,textures:r.renderer.info.memory.textures}
   })
   console.log('SOAK',JSON.stringify({map,index,elapsed:Math.round((Date.now()-start)/1000),clip,follow,control,...data}))
   assert.equal(data.interruptions,0)
   assert(data.maxQuiet<8,'~1s or more without output at the 120ms audio meter')
   assert.deepEqual(errors,[])
  }
  for(;;){
   const time=Date.now()-start
   assert(time<maxTime,'match did not end on time')
   const ui=await page.evaluate(()=>({
    screen:document.body.dataset.page,cut:document.body.dataset.shot,observer:!!document.querySelector('#spectate b'),
    armed:!!document.querySelector('#ammo b'),offer:!!document.querySelector('#pickup .offer:first-child[data-gun] kbd'),
    locked:!!document.pointerLockElement,settings:!!document.querySelector('#settings[open]')
   }))
   if(ui.cut==='replay'&&!clip){clip=true;await shot('soak-'+index+'-replay')}
   if(ui.screen==='end'&&ui.cut!=='replay')break
   assert.equal(ui.screen==='play'||ui.screen==='end',true)
   if(ui.screen==='play'&&!ui.cut){
    if(ui.observer){
     if(time>follow*8600){await keyboard.press('Tab');follow++}
    }else if(!ui.settings){
     if(!ui.locked)await page.mouse.click(690,400)
     if(ui.offer&&!ui.armed)await keyboard.press('KeyF')
     if(time>control*2700){
      const n=control++
      if(n%4===1&&ui.armed)await page.mouse.click(695,405,{delay:160})
      if(n%4===3&&ui.armed)await keyboard.press('KeyR')
      if(n%4===2)await keyboard.press('Space')
      const key=['KeyW','KeyA','KeyD','KeyW','KeyS','KeyD'][n%6]
      await keyboard.down(key);await page.waitForTimeout(map==='train'?155:410);await keyboard.up(key)
     }
    }
   }
   if(time>segment*30000){await summary();segment++}
   await page.waitForTimeout(235)
  }
  await page.waitForSelector('#again:enabled')
  await page.waitForTimeout(550)
  await shot('soak-'+index+'-end')
  await summary()
  await page.click('#again')
  await page.waitForSelector('#start:enabled')
  console.log('REMATCH',map,index)
 }
 for(let i=1;i<=n;i++){
  if(i>1){
   await page.click('#start')
   await page.waitForSelector('#hud:visible')
   await page.waitForTimeout(3250)
  }
  await run(i)
 }
}
