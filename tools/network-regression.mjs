// Only loopback sockets. Exercising the real worker and room allocator needs
// no public service, browser profile, client credentials or player traffic.
import assert from 'node:assert/strict'
import {once,EventEmitter} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {route} from '../arena-host.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'

async function until(fn,reason,timeout=6000){
 const end=performance.now()+timeout
 while(!fn()){
  if(performance.now()>end)throw Error(reason)
  await delay(12)
 }
}

// The only fake object is the outgoing WebSocket. At the first live frame,
// emulate a slow writer, then flush it. No incoming user input is necessary
// for the worker to notice that the kernel drained the socket.
async function pressure(){
 const io=new EventEmitter()
 route(io,{roomLimit:1},false)
 const ws=new EventEmitter()
 let frames=0,drained=0,resumed=0
 const incoming=msg=>ws.emit('message',JSON.stringify(msg))
 Object.assign(ws,{
  readyState:1,bufferedAmount:0,
  close(){this.readyState=3;this.emit('close')},
  terminate(){this.close()},
  ping(){this.emit('pong')},
  send(data,done){
   const m=JSON.parse(data)
   if(m.event==='joined')incoming({type:'start'})
   if(m.event==='probe')incoming({type:'echo',n:m.n})
   if(m.event==='frame'){
    incoming({type:'seen',round:m.round,at:m.time})
    if(++frames===1){
     this.bufferedAmount=320*1024
     setTimeout(()=>{
      this.bufferedAmount=0
      drained=performance.now()
      done?.()
     },140)
     return
    }
    if(drained&&!resumed)resumed=performance.now()
   }
   queueMicrotask(()=>done?.())
  }
 })
 io.emit('connection',ws,{url:'/school'})
 incoming({type:'create',wire:wireVersion})
 await until(()=>drained,'school writer did not drain')
 await until(()=>resumed,'school simulation did not resume after socket drain',2300)
 const gap=Math.round(resumed-drained)
 assert(gap<450,'post-drain recovery took '+gap+' ms')
 await until(()=>frames>=8,'school stream stopped again')
 ws.close()
 parentPort.postMessage(gap)
}

async function pressureTest(){
 const test=new Worker(new URL(import.meta.url))
 try{
  const [gap]=await once(test,'message')
  console.log('PASS school worker resumed after a 320 KiB queue drained in',gap,'ms')
 }finally{await test.terminate()}
}

async function local(cloud,run){
 const port=33000+Math.floor(Math.random()*1000)
 const origin='http://127.0.0.1:'+port
 const env={...process.env,PORT:String(port),HOST:'127.0.0.1',F07_PRIVATE_HOST:'0',
  F07_MAP:'foundry',F07_TEST_SPEED:'30',F07_QA:'1',F07_ORIGIN:cloud?origin:'',
  F07_REGION:'TEST',F07_ROOMS:'1',F07_DATA:mkdtempSync(join(tmpdir(),'f07-regression-'))}
 const proc=spawn(process.execPath,['server.mjs'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 const peers=[]
 async function open(school,msg){
  const ws=new WebSocket('ws://127.0.0.1:'+port+(school?'/school':'/'),{origin})
  peers.push(ws)
  const decode=decoder(),c={ws,send:data=>ws.send(JSON.stringify(data))}
  ws.on('message',packet=>{
   if(ws.readyState!==1)return
   const m=JSON.parse(packet),decoded=decode(m)
   if(m.event==='frame')c.send({type:'seen',round:m.round,at:m.time})
   if(m.event==='probe')c.send({type:'echo',n:m.n})
   c[decoded.event]=decoded
  })
  await once(ws,'open')
  c.send({...msg,wire:wireVersion})
  await until(()=>c.joined||c.error,'missing admission response')
  return c
 }
 try{
  await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('local startup failed')})])
  await run(open)
 }finally{
  for(const ws of peers)ws.terminate()
  proc.kill()
 }
}

async function admissions(open){
 for(const school of [false,true]){
  const owner=await open(school,{type:'create'})
  assert(owner.joined,'explicitly vacated slot still busy')
  const {code,token}=owner.joined
  owner.ws.terminate()
  await once(owner.ws,'close')
  const other=await open(!school,{type:'create'})
  assert.equal(other.error?.reason,'busy','a disconnect must reserve the room')
  const back=await open(school,{type:'resume',code,token})
  assert.equal(back.joined?.id,0)
  back.send({type:'leave'})
  await once(back.ws,'close')
 }
 assert((await open(false,{type:'create'})).joined,'school slot not released')
 console.log('PASS global limit, disconnect hold, intentional leave and immediate cross-map re-creation')
}

async function rematch(open){
 await Promise.all([false,true].map(async school=>{
  const first=await open(school,{type:'create'})
  const {code,token}=first.joined
  const next=await open(school,{type:'join',code})
  first.ws.terminate()
  await until(()=>next.state?.host===1,'host migration')
  const back=await open(school,{type:'resume',code,token})
  await until(()=>back.state?.host===1,'reconnected host unexpectedly reclaimed authority')
  next.send({type:'start'})
  await until(()=>back.state.phase==='end'&&next.state.phase==='end','accelerated round completion',35000)
  next.send({type:'again'})
  await until(()=>back.state.phase==='lobby'&&next.state.phase==='lobby','rematch')
  assert.equal(next.state.host,next.state.id,'rematch silently transferred management to a former host')
  next.send({type:'start'})
  await until(()=>back.state.phase==='play'&&next.state.phase==='play','manager unable to launch second round')
  console.log('PASS',school?'school':'foundry','manager retained after resume and rematch')
 }))
}

if(!isMainThread)await pressure()
else{
 for(const test of [pressureTest,()=>local(true,admissions),()=>local(false,rematch)]){
  try{await test()}catch(e){console.error('FAIL',e.message);process.exitCode=1}
 }
}
