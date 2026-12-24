// Exercise just the shipping effects and real textures in one tiny back buffer.
// Counts should be stable after the first impact, even as the slots wrap around.
const budget=require('./budget.cjs')
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events')
const assert=require('node:assert/strict')
const fs=require('node:fs'),port=15400+Math.floor(Math.random()*900)
async function run(){
 let server,b
 try{
  await budget.startMonitor()
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
  await once(server.stdout,'data')
  b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--disable-gpu-shader-disk-cache','--mute-audio']}))
  for(const gl of [false,true]){
   const page=await b.newPage({viewport:{width:384,height:216}}),errors=[]
   page.on('pageerror',e=>errors.push(e.message.slice(0,220)))
   page.on('console',m=>{if(['warning','error'].includes(m.type())&&!m.text().includes('powerPreference')&&errors.length<5)errors.push(m.text().slice(0,280))})
   const map=fs.readFileSync('public/index.html','utf8').match(/<script type="importmap">.+?<\/script>/)[0]
   await page.route('**/fx.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">'+map}))
   await page.goto('http://127.0.0.1:'+port+'/fx.html')
   const info=await page.evaluate(async gl=>{
    const T=await import('three/webgpu'),{effects}=await import('/effects.mjs'),{uniform}=await import('three/tsl')
    const renderer=new T.WebGPURenderer({forceWebGL:gl})
    await renderer.init()
    renderer.setSize(384,216)
    let calls=0
    if(window.GPUDevice){
     const create=GPUDevice.prototype.createRenderPipeline
     GPUDevice.prototype.createRenderPipeline=function(...args){calls++;return create.apply(this,args)}
    }
    const scene=new T.Scene(),arms=new T.Scene(),hand=new T.Group(),cam=new T.PerspectiveCamera(62,384/216,.01,90)
    hand.position.set(.12,-.11,-.44)
    const clock=uniform(0),loader=new T.TextureLoader()
    const textures=[]
    ;[textures[1],textures[2],textures[7]]=await Promise.all(['vapor','halo','c1'].map(n=>loader.loadAsync('/assets/'+n+'.png')))
    const fx=effects(scene,arms,textures,clock)
    const count=scene.children.length+arms.children.length
    const draw=()=>{renderer.render(scene,cam);renderer.render(arms,cam)}
    fx.prime(true);draw();fx.prime(false)
    const warm=calls
    let start
    for(let i=0;i<144;i++){
     clock.value+=1/60
     if(i%4===0)fx.muzzle(i%8===0?0:1)
     const event={i:1,from:[0,0,0],to:[.1*Math.sin(i),.1*Math.cos(i),-7],normal:[0,0,1]}
     fx.onShot(event);fx.transient(event,false)
     fx.draw(1/60,hand,1,.39,0)
     draw()
     if(i===1)start=calls
     if(i%4===0)await new Promise(r=>requestAnimationFrame(r))
    }
    const alive=scene.children.filter(o=>o.visible).length
    fx.clear()
    const cleared=scene.children.filter(o=>o.visible).length
    const after=scene.children.length+arms.children.length
    const info={gpu:!!renderer.backend.isWebGPUBackend,count,after,alive,cleared,warm,start,calls}
    renderer.dispose()
    return info
   },gl)
   console.log(JSON.stringify({info,errors}))
   assert.equal(info.gpu,!gl)
   assert.equal(info.count,info.after)
   assert.equal(info.alive,45+1+2+2) // marks, scatter, two sparks and two trails
   assert.equal(info.cleared,0)
   assert.equal(info.start,info.calls)
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await b?.close();server?.kill();budget.stopMonitor()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
