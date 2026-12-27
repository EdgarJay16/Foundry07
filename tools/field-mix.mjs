// Headless audit of the actual WebAudio sum. No microphone, user profile,
// operating-system audio device or player's recordings are used.
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {open} from './online-guard.cjs'
import {testHost} from '../cloud/test-host.mjs'
import {tmp} from './devcache.cjs'
const host=await testHost(false,true)
let browser
try{
 browser=await open(true)
 const page=await browser.newPage({viewport:{width:1152,height:648}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 for(const map of process.argv.slice(2).length?process.argv.slice(2):['tide','relay']){
  assert(['tide','relay','foundry','school','train'].includes(map))
  await page.goto(host.url+'/?map='+map)
  await page.waitForFunction(()=>window.ready,null,{timeout:50000})
  await page.locator('#name').click()
  const res=await page.evaluate(async map=>{
   const audio=await import('/sound.mjs'),world=await import('/world.mjs')
   await world.switchWorld(map)
   audio.baseAudio(false);await audio.unlock(true)
   const {context:ctx,master}=audio.monitor()
   const destination=ctx.createMediaStreamDestination()
   master.connect(destination)
   const blocks=[],rec=new MediaRecorder(destination.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:160000})
   rec.ondataavailable=e=>blocks.push(e.data)
   const q={...world.spawns[0],id:0,speed:.67,pace:1,lateral:0,forward:1,hp:100,weapon:12}
   const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
   const listener=setInterval(()=>audio.listen(q,0,0,[q]),35)
   const done=new Promise(r=>rec.onstop=r)
   rec.start()
   await wait(900)
   for(const surface of ['tile','tile','metal','metal']){
    audio.step(surface,q,true,q.pace++)
    await wait(435)
   }
   audio.play('bowDraw',.34)
   await wait(770)
   audio.play('bowAnchor',.31)
   await wait(300)
   audio.play('bow',.81,null,false,0,1,12)
   await wait(230)
   audio.confirmedHit({head:true,kill:false})
   await wait(725)
   audio.play('carbine',.81,{...q,x:q.x-5,z:q.z-4})
   await wait(480)
   audio.play('carbine',.81,{...q,x:q.x+5,z:q.z-4})
   await wait(820)
   audio.play('load',.76,null,false,0,1,4)
   await wait(2250)
   rec.stop();await done;clearInterval(listener)
   master.disconnect(destination)
   const data=await ctx.decodeAudioData(await new Blob(blocks).arrayBuffer())
   const l=data.getChannelData(0),r=data.getChannelData(1)
   const raw=new Int16Array(data.length*2)
   let peak=0,clipped=0,energies=[]
   for(let i=0;i<l.length;i++){
    raw[2*i]=Math.round(Math.max(-1,Math.min(1,l[i]))*32767)
    raw[2*i+1]=Math.round(Math.max(-1,Math.min(1,r[i]))*32767)
    const amp=Math.max(Math.abs(l[i]),Math.abs(r[i]))
    peak=Math.max(peak,amp)
    clipped+=amp>=1?1:0
    const k=Math.floor(i*10/data.sampleRate)
    energies[k]=(energies[k]||0)+.5*(l[i]*l[i]+r[i]*r[i])/(data.sampleRate*.1)
   }
   let text=''
   const bytes=new Uint8Array(raw.buffer)
   for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384))
   const {state,failed}=audio.diagnostics()
   return {pcm:btoa(text),rate:data.sampleRate,peak,clipped,state,failed,duration:data.duration,
    silent:energies.slice(2,-2).filter(x=>x<1e-11).length}
  },map)
  const {pcm,...metrics}=res,data=Buffer.from(pcm,'base64'),h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(data.length+36,4);h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22)
  h.writeUInt32LE(res.rate,24);h.writeUInt32LE(res.rate*4,28)
  h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(data.length,40)
  await writeFile(join(tmp,'mix-'+map+'.wav'),Buffer.concat([h,data]))
  console.log(map,metrics)
  assert(res.duration>8&&res.peak>.01&&res.clipped<20&&res.failed.length===0&&res.silent===0)
 }
 assert.deepEqual(errors,[])
}finally{await browser?.close();await host.stop()}
