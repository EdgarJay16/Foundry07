const budget=require('./budget.cjs')
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events')
let prefix=process.argv[2]||'a',port=17100+Math.floor(Math.random()*300)
async function main(){
 let server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',F07_TEST_SPEED:process.env.SPEED||'1'},stdio:['ignore','pipe','inherit']})
 let b
 try{
 await once(server.stdout,'data')
 b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--enable-gpu','--disable-renderer-backgrounding']}))
 let t=await b.newPage({viewport:{width:+process.env.WIDTH||1280,height:+process.env.HEIGHT||720}})
 let errors=[],logs=0
 t.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(logs++<22)console.log(m.type(),m.text().slice(0,1400))})
 t.on('pageerror',e=>{errors.push(e.stack);if(logs++<30)console.log('ERR',e.stack)})
 await t.addInitScript(v=>{localStorage.f07level=v;localStorage.f07auto='0'},process.env.LEVEL||'2')
 if(process.env.LAG)await require('./latency.cjs').setup(t)
 if(process.env.EN)await t.addInitScript(()=>localStorage.f07lang='en')
 if(process.env.AUTO)await t.addInitScript(()=>localStorage.f07auto='1')
 await t.goto('http://127.0.0.1:'+port+'/?view='+Number(process.env.VIEW||0)+(process.env.GL?'&gl':'')+(process.env.LOCKER||process.env.LAG||process.env.KIT||process.env.BURST||process.env.GAME||process.env.FULL||process.env.PEERS?'&test':'&clean'))
 console.log("Adapter",await t.evaluate(async()=>{let g=await navigator.gpu?.requestAdapter();return [g?.info?.vendor,g?.info?.architecture,g?.info?.isFallbackAdapter]}))
 await t.waitForFunction(()=>window.ready,null,{timeout:40000})
 await t.waitForTimeout(4300)
 let shot=async suffix=>{await t.screenshot({path:'review/'+prefix+suffix+'.jpg',quality:93,timeout:15000});console.log(suffix,await t.evaluate(()=>window.r.stats))}
 await shot('00')
 if(process.env.SURFACES)await require('./surfaces.cjs')(t,shot)
 else if(process.env.TEMPORAL)await require('./temporal.cjs')(t,shot,prefix)
 else if(process.env.LAG)await require('./latency.cjs').play(t,shot)
 else if(process.env.LOCKER)await require('./locker.cjs')(t,shot)
 else if(process.env.KIT)await require('./kit.cjs')(t,shot)
 else if(process.env.POSES)await require('./poses.cjs')(t,shot)
 else if(process.env.BURST)await require('./burst.cjs')(t,shot)
 else if(process.env.PEERS)await require('./peers.cjs')(t,shot)
 else if(process.env.FULL)await require("./full.cjs")(t,shot)
 else if(process.env.GAME)await require('./play.cjs')(t,shot)
 else for(let i of (process.env.VIEWS||'').split('')){
  await t.evaluate(i=>window.setView(+i),i)
  await t.waitForTimeout(930);await shot('0'+i)
 }
 console.log('BROWSER ERRORS',errors.length)
 if(errors.length)process.exitCode=1
 }finally{if(b)await b.close();server.kill()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
