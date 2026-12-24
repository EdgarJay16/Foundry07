// Only the isolated headless document receives events. Browser-close chords
// below are synthetic DOM events, never keystrokes in the desktop session.
const assert=require('node:assert/strict')
module.exports=async(page,wait,on,protect,log,base)=>{
 const key=page.keyboard
 const test=async()=>{
  const attempts=await page.evaluate(()=>{
   const blocked=(code,mods)=>!document.dispatchEvent(new KeyboardEvent('keydown',{code,...mods,cancelable:true,bubbles:true}))
   return [['KeyW',{ctrlKey:true}],['KeyW',{ctrlKey:true,shiftKey:true}],['KeyR',{ctrlKey:true}],['Tab',{ctrlKey:true}],['ArrowLeft',{altKey:true}],['F5',{}]].map(([c,m])=>blocked(c,m))
  })
  assert(attempts.every(Boolean))
  assert(await on())
 }
 const captured=()=>wait(()=>!!document.pointerLockElement&&!document.getElementById('settings').open&&!document.getElementById('backpack').open)
 const esc=async()=>{await key.press('Escape');await page.waitForTimeout(65);assert(await on())}
 await test()
 await key.down('v')
 await wait(()=>!document.getElementById('wheel').hidden)
 await esc();await key.up('v')
 assert(await page.locator('#wheel').isHidden())
 await captured()
 for(const entry of ['Tab','b']){
  await key.press(entry)
  await wait(()=>document.getElementById('backpack').open&&!document.pointerLockElement)
  await test();await esc();await captured()
 }
 await key.down('Escape')
 await wait(()=>document.getElementById('settings').open&&!document.pointerLockElement)
 await key.down('Escape');await key.up('Escape')
 assert(await page.locator('#settings').evaluate(el=>el.open))
 await test()
 const layout=await page.locator('#settings').evaluate(d=>({width:d.clientWidth,content:d.scrollWidth,tip:document.getElementById('shieldHint').textContent}))
 assert(layout.content<=layout.width+1)
 await page.waitForTimeout(360)
 await page.screenshot({path:base+'-shield.jpg',quality:91})
 await esc();await captured()
 await key.press('F1');await wait(()=>document.getElementById('settings').open)
 await test();await page.click('#done');await captured()
 log({test:'wheel, Tab, B, F1, Esc, repeat, 30 shortcut events in combat and dialogs',layout,pass:true})
 await key.down('Escape')
 await wait(()=>!document.fullscreenElement)
 await key.up('Escape')
 assert(!await on())
 await wait(()=>document.getElementById('settings').open)
 await page.click('[data-setting-page="controls"]')
 await protect('#safeScreen')
 await page.click('#done');await captured()
 log({test:'hold Escape to exit, enable again in settings, return to play',pass:true})
}
