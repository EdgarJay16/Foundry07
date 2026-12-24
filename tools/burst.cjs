// Real input regression. Sample the composite at the first confirmed flash and during sustained ADS.
module.exports=async (t,shot)=>{
 const assert=require('node:assert/strict')
 await t.click('#create');await t.waitForSelector('#start')
 await t.click('#start');await t.waitForTimeout(4500)
 await t.keyboard.down('w');await t.waitForTimeout(735);await t.keyboard.up('w')
 await t.keyboard.press('f');await t.waitForTimeout(450)
 assert.match(await t.locator('#ammo').innerText(),/K-39|SR-7/)
 await t.mouse.down({button:'right'});await t.waitForTimeout(660)
 await shot('steady')
 await t.evaluate(()=>{
  let original=r.muzzle,draw=r.draw,frames=-1
  window.flashes=[]
  r.muzzle=(...args)=>{if(frames<0)frames=0;return original(...args)}
  r.draw=(...args)=>{
   let a=draw(...args)
   if(frames>=0&&frames<18){
    if([0,1,3,6,12,17].includes(frames))window.flashes.push(document.querySelector('#world').toDataURL('image/jpeg',.94))
    frames++
   }
   return a
  }
 })
 await t.mouse.down();await t.waitForTimeout(1200)
 await shot('during')
 await t.mouse.up();await t.mouse.up({button:'right'})
 const frames=await t.evaluate(()=>window.flashes)
 for(let [i,f] of frames.entries())require('node:fs').writeFileSync('review/'+process.argv[2]+'flash'+i+'.jpg',Buffer.from(f.split(',')[1],'base64'))
 console.log('flash frames',frames.length,await t.locator('#ammo').innerText())
 await t.keyboard.press('r');await t.waitForTimeout(730);await shot('reload')
 await t.waitForTimeout(1700);await t.keyboard.press('f');await t.waitForTimeout(550)
 await t.mouse.down({button:'right'});await t.waitForTimeout(630)
 await shot('second')
 await t.mouse.down();await t.waitForTimeout(533)
 await shot('secondfire');await t.mouse.up()
}
