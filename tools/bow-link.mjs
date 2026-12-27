// Two isolated loopback peers. Share the existing firing line, replacing
// only the two pickups at the first spawn. No public service or accounts.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {decoder,wireVersion} from '../public/wire.mjs'
import {fullDraw} from '../public/archery.mjs'
import {inputPacket} from '../public/network.mjs'
import {station} from './yard.mjs'
import {loot} from '../public/world.mjs'

if(process.argv.includes('--fixture')){
 assert.equal(process.env.HOST,'127.0.0.1')
 loot[station[0][0]].t=27
 loot[station[0][1]].t=9
 await import('./range.mjs')
}else await run()

async function until(fn,label){
 const end=performance.now()+8000
 while(!fn()){
  if(performance.now()>end)throw Error('Timeout: '+label)
  await delay(12)
 }
}
async function run(){
 const probe=createServer()
 probe.listen(0,'127.0.0.1');await once(probe,'listening')
 const port=probe.address().port
 await new Promise(resolve=>probe.close(resolve))
 const server=spawn(process.execPath,[fileURLToPath(import.meta.url),'--fixture'],{windowsHide:true,stdio:['ignore','pipe','inherit'],
  env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_ORIGIN:'',F07_MAP:'foundry',F07_TEST_SPEED:'1',F07_PRIVATE_HOST:'0'}})
 const peers=[]
 async function open(hello){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/'),decode=decoder()
  const c={ws,send:m=>ws.send(JSON.stringify(m)),seq:0,shots:[],impacts:[],input:{ads:true,pitch:-.2}}
  peers.push(c)
  ws.onmessage=({data})=>{
   const m=decode(JSON.parse(data))
   if(ws.readyState!==1)return
   if(m.event==='probe')c.send({type:'echo',n:m.n})
   if(m.event==='state'){c.s=m;c.p=m.players[m.id]}
   if(m.event==='shot'&&m.id===0)c.shots.push(m)
   if(m.event==='arrowImpact'&&m.id===0)c.impacts.push(m)
   if(m.event==='joined')c.joined=m
   if(m.event==='error')c.error=m.reason
  }
  await once(ws,'open')
  c.send({...hello,wire:wireVersion,deltas:1})
  await until(()=>c.error||c.p&&c.joined,'join')
  assert(!c.error)
  return c
 }
 let timer
 try{
  await once(server.stdout,'data')
  const a=await open({type:'create'}),code=a.joined.code,b=await open({type:'join',code})
  const pulse=c=>{
   c.send(inputPacket({...c.input,seq:++c.seq,round:c.s.round}))
   c.input.loose=false
  }
  timer=setInterval(()=>{for(const c of peers)if(c.ws.readyState===1&&c.s?.time>0&&c.s.phase==='play'&&c.p?.hp)pulse(c)},1000/30)
  a.send({type:'start'})
  await until(()=>a.s.time>0&&!a.p.drop,'land')
  a.send({type:'take',i:station[0][0],round:a.s.round})
  await until(()=>a.p.weapon===12,'equip')
  a.send({type:'take',i:station[0][1],round:a.s.round})
  await until(()=>a.p.bits===2,'optic')
  a.send({type:'input',seq:++a.seq,round:a.s.round,loose:true,draw:99,drawTicks:99})
  await delay(180)
  assert.equal(a.s.mags[12],40)
  a.input.fire=true
  await until(()=>b.s.players[0].drawTicks>=fullDraw,'observe held bow')
  a.ws.close()
  await until(()=>!b.s.players[0].online,'disconnection')
  const c=await open({type:'resume',token:a.joined.token,code})
  assert(!c.p.drawTicks)
  c.input.loose=true
  await delay(110)
  assert.equal(c.s.mags[12],40)
  c.input.fire=true
  await until(()=>c.p.drawTicks>=fullDraw,'redraw after reconnect')
  assert.equal(c.shots.length,0)
  c.input.fire=false;c.input.loose=true
  await until(()=>b.impacts.length&&c.impacts.length,'arrow world impact')
  assert.equal(c.shots.length,1);assert.equal(c.s.mags[12],39)
  assert(c.shots[0].draw>=fullDraw)
  assert.equal(c.impacts[0].serial,c.shots[0].serial)
  assert.deepEqual(b.shots,c.shots);assert.deepEqual(b.impacts,c.impacts)
  console.log('PASS v'+wireVersion,'two sockets, pickup, optic, forged charge ignored, held draw, reconnect, one shared launch and impact')
 }finally{
  clearInterval(timer)
  for(const c of peers)c.ws.close()
  server.kill()
 }
}
