const online=process.argv.includes('--online')
const budget=online?require('./online-guard.cjs'):require('./budget.cjs')
// Continuous audio-clock test, independent of requestAnimationFrame and the FPS of the test machine.
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),fs=require('node:fs')
const duration=Number(process.argv[2]||130),name=process.argv[3]||'listen'
if(!/^[a-zA-Z_0-9-]+$/.test(name))throw Error('Invalid test name')
const path='review/polish/'+name
const log=o=>fs.appendFileSync(path+'.jsonl',JSON.stringify({...o,at:new Date().toISOString()})+'\n')
const worklet=`
class Meter extends AudioWorkletProcessor{
 constructor(){super();this.frames=0;this.chunk=0;this.n=0;this.s=0;this.min=1;this.gaps=0;this.pack=new Float32Array(96000);this.peak=0;this.prev=-1;this.breaks=0;this.silent=0;this.guide=null;this.missed=0;this.unfed=0}
 process(inputs,outputs){
  const bus=inputs[0],mix=inputs[1],test=inputs[2]
  if(!bus.length||!mix.length||!test.length){this.unfed++;return true}
  // Retain the old sawtooth as a diagnostic channel and measure a continuous
  // phase in parallel. The meter never writes either signal into the output.
  if(test.length!==3){this.unfed++;return true}
  if(this.nextRamp!==undefined&&this.nextRamp!==test[2][0]){
   this.rampSkips=(this.rampSkips||0)+1
   if(this.rampSkips<=4)this.port.postMessage({rampExpected:this.nextRamp,rampActual:test[2][0]})
  }
  this.nextRamp=(test[2][test[2].length-1]+1)%65536
  const phase=Math.round(Math.atan2(test[0][0],test[1][0])*65536/(2*Math.PI))&65535
  if(this.guide!==null&&phase!==this.guide){
   if(this.missed++<12)this.port.postMessage({expected:this.guide,actual:phase,offset:((phase-this.guide+32768)&65535)-32768})
  }
  this.guide=(phase+test[0].length)&65535
  if(this.prev>=0&&currentFrame!==this.prev){if(this.breaks++<10)this.port.postMessage({frame:currentFrame,prev:this.prev,delta:currentFrame-this.prev,length:bus[0].length})}
  this.prev=currentFrame+bus[0].length
  for(let j=0;j<bus[0].length;j++){
   const a=bus[0][j],b=(bus[1]||bus[0])[j],l=mix[0][j],r=(mix[1]||mix[0])[j]
   this.s+=(a*a+b*b)*.5;this.peak=Math.max(this.peak,Math.abs(l),Math.abs(r))
   if(this.chunk<48){this.pack[2*this.frames]=l;this.pack[2*this.frames+1]=r}
   if(++this.n===480){
    const rms=Math.sqrt(this.s/this.n)
    this.min=Math.min(this.min,rms)
    if(rms<.00001)this.gaps++
    this.s=0;this.n=0
   }
   if(++this.frames===48000){
    this.port.postMessage({time:++this.chunk,missed:this.missed,rampSkips:this.rampSkips||0,unfed:this.unfed,min:20*Math.log10(this.min+1e-10),peak:this.peak,gaps:this.gaps,breaks:this.breaks,pcm:this.chunk<=48?this.pack:null})
    this.frames=0;this.peak=0;this.min=1
   }
  }
  return true
 }
}
registerProcessor('meter',Meter)
`
function writeWav(p,buf){
 let header=Buffer.alloc(44)
 header.write('RIFF',0);header.writeUInt32LE(buf.length+36,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);header.writeUInt32LE(48000,24);header.writeUInt32LE(192000,28);header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(buf.length,40)
 fs.writeFileSync(p,Buffer.concat([header,buf]))
}
async function main(){
 const port=20100+Math.floor(Math.random()*300)
 let child=online?null:spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','inherit']})
 let b,errors=[]
 try{
  if(online)b=await budget.open()
  else{
   await once(child.stdout,'data')
   await budget.startMonitor()
   b=budget.track(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-gpu','--disable-gpu-shader-disk-cache','--disable-background-timer-throttling','--disable-renderer-backgrounding']}))
  }
  let tab=await b.newPage()
  tab.on('pageerror',e=>{errors.push(e.stack);log({error:e.stack})})
  tab.on('console',m=>{if(m.type()==='error'){errors.push(m.text());log({error:m.text()})}})
  await tab.route('**/mixer-check',r=>r.fulfill({contentType:'text/html',body:'<meta charset=utf-8><link rel="icon" href="data:,"><button>test</button>'}))
  if(online){
   const {website}=await import('../public/friends.mjs')
   await tab.route('**/game.js',r=>r.fulfill({contentType:'text/javascript',body:'window.ready=true;document.querySelector("#loading").hidden=true;document.body.insertAdjacentHTML("afterbegin","<button id=mixStart style=position:fixed;z-index:99>Sound check</button>")'}))
   const res=await tab.goto(website,{timeout:60000})
   if(res.status()!==200)throw Error('Production website '+res.status())
   log({online:true,status:res.status()})
  }else await tab.goto('http://127.0.0.1:'+port+'/mixer-check')
  await tab.evaluate(async file=>{
   window.sound=await import(file)
   document.querySelector(file.endsWith('.js')?'#mixStart':'button').onclick=()=>window.boot=sound.unlock()
  },online?'/sound.js':'/sound.mjs')
  await tab.click(online?'#mixStart':'button')
  const initial=await tab.evaluate(async ({src,online})=>{
   await boot
   sound.listen({x:0,y:0,z:92},0,0)
   await new Promise(resolve=>setTimeout(resolve,250))
   const {context,airBus,master}=sound.monitor()
   window.trace={gaps:0,breaks:0,min:0,peak:0,seconds:0}
   window.chunks=[]
   const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
   await context.audioWorklet.addModule(url);URL.revokeObjectURL(url)
   const node=new AudioWorkletNode(context,'meter',{numberOfInputs:3,numberOfOutputs:1})
   window.tap=node
   airBus.connect(node,0,0);master.connect(node,0,1)
   let guide=context.createBufferSource()
   guide.buffer=context.createBuffer(3,65536,48000)
   const data=guide.buffer.getChannelData(0),cos=guide.buffer.getChannelData(1),ramp=guide.buffer.getChannelData(2)
   for(let j=0;j<data.length;j++){ramp[j]=j;data[j]=Math.sin(2*Math.PI*j/65536);cos[j]=Math.cos(2*Math.PI*j/65536)}
   guide.loop=true;guide.connect(node,0,2);guide.start()
   window.guide=guide
   node.connect(context.destination)
   node.port.onmessage=({data:m})=>{
    if(m.rampExpected!=null){(trace.rampExamples??=[]).push(m);return}
    if(m.offset!=null){(trace.phaseSkips??=[]).push(m);return}
    if(m.frame!=null){(trace.skips??=[]).push(m);return}
    trace.rampSkips=m.rampSkips
    trace.missed=m.missed;trace.unfed=m.unfed;trace.gaps=m.gaps;trace.breaks=m.breaks;trace.min=Math.min(trace.min,m.min);trace.peak=Math.max(trace.peak,m.peak);trace.seconds=m.time
    if(m.pcm)chunks.push(m.pcm)
   }
   sound.listen({x:0,y:0,z:92},0,0)
   let count=0
   window.tick=setInterval(()=>{
    const u=count++*.1
    const p={x:Math.sin(u*.17)*49,y:Math.sin(u*.044)>.82?-4:0,z:Math.cos(u*.104)*92}
    sound.listen(p,u*.37,.14*Math.sin(u))
    if(online&&count%5===0)sound.play(['stone','metal','splash'][Math.floor(u/7)%3],.38)
    if(online&&count%85===20)sound.play('load',.5,null,false,0,1,Math.floor(count/85)%9)
    if(u>20&&u%35<4&&count%3===0)sound.play(['smg','carbine','quiet','pdw','belt','bolt'][Math.floor(u/35)%6],.72)
    if(u>19&&count%39===0)sound.play(Math.floor(u/18)%2?'rifle':'scatter',.77,{x:p.x+15,y:p.y,z:p.z-10})
    if(u>22&&count%26===0)sound.nearMiss({from:[p.x+1,p.y+1.5,p.z+9],to:[p.x+1,p.y+1.2,p.z-14],i:0})
    if(u>23&&count%4===0)sound.play(p.y<0?'splash':Math.abs(p.z)>30?'stone':'metal',.21)
    if(u>27&&count%143===0)sound.play('load',.37,null,false,0,1.57,[1,6,7,8,4,5,2][count/143%7])
   },100)
   return sound.diagnostics()
  },{src:worklet,online})
  log({init:initial})
  let start=Date.now(),recorded=false,check=false
  for(;;){
   await tab.waitForTimeout(5000)
   let sample=await tab.evaluate(()=>({...trace,skips:trace.skips?.splice(0),sound:sound.diagnostics()}))
   log(sample)
   if(!recorded&&sample.seconds>=48){
    const buffers=[]
    for(let j=0;j<48;j++){
     let base64=await tab.evaluate(j=>{
      let raw=chunks[j],packed=new Int16Array(raw.length)
      for(let i=0;i<raw.length;i++)packed[i]=Math.round(Math.max(-1,Math.min(1,raw[i]))*32767)
      let bytes=new Uint8Array(packed.buffer),s=''
      for(let i=0;i<bytes.length;i+=4096)s+=String.fromCharCode(...bytes.subarray(i,i+4096))
      return btoa(s)
     },j)
     buffers.push(Buffer.from(base64,'base64'))
    }
    writeWav(path+'.wav',Buffer.concat(buffers));recorded=true
    await tab.evaluate(()=>chunks.length=0)
   }
   if(!check&&sample.seconds>63){
    check=true
    log({recovery:await tab.evaluate(async()=>{
     let {context}=sound.monitor()
     await context.suspend()
     window.dispatchEvent(new Event('focus'))
     await new Promise(resolve=>setTimeout(resolve,450))
     return sound.diagnostics()
    })})
   }
   if(sample.seconds>=duration||Date.now()-start>(duration+90)*1000){
    let ok=sample.seconds>=duration&&sample.sound.loops===6&&!sample.unfed&&sample.sound.starts===6&&sample.sound.crossfades>10&&!sample.gaps&&sample.missed===0&&sample.sound.resumes>=1&&!errors.length&&!sample.sound.failed.length
    console.log('audio soak',JSON.stringify(sample),'ok',ok)
    log({done:true,ok})
    if(!ok)process.exitCode=1
    break
   }
  }
 }finally{if(b)await b.close();child?.kill();budget.stopMonitor?.()}
}
main().catch(e=>{log({error:String(e)});console.error(e);process.exitCode=1})
