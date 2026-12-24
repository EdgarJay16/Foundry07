module.exports=async (t,shot)=>{
 await t.click('#create');await t.waitForSelector('#start');await shot('lobby')
 await t.click('#start');await t.waitForSelector('#hud',{state:'visible'})
 await t.waitForTimeout(4650);await shot('spawn')
 await t.keyboard.down('w');await t.waitForTimeout(760);await t.keyboard.up('w')
 await t.keyboard.press('f');await t.waitForTimeout(580);await shot('gun')
 await t.mouse.down({button:'right'});await t.waitForTimeout(470);await shot('ads')
 await t.mouse.down();await t.waitForTimeout(840);await t.mouse.up();await t.mouse.up({button:'right'})
 await t.keyboard.press('r');await t.waitForTimeout(900);await shot('reload')
 await t.waitForTimeout(1600);await t.keyboard.press('4');await t.waitForTimeout(500);await shot('blade')
 console.log(await t.locator('body').innerText())
}
