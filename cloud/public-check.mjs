// Health check for a purchased host, after deployment. No stats, guest
// credentials, host keys or raw room identifiers are written to logs.
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {isIPv4} from 'node:net'
const target=process.argv[2]
assert(isIPv4(target),'Supply the deployed IPv4 address')
const origin='https://'+target
const train=process.argv.includes('--train'),school=process.argv.includes('--school'),seats=train?2:school?4:12
async function get(path){
 const res=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(12000)})
 return res
}
const home=await get('/')
assert(home.ok&&(await home.text()).includes('data-dedicated'))
assert.equal((await get('/healthz')).status,204)
assert.equal((await get('/api/diagnostics')).status,405)
const sockets=[]
async function waitFor(test,label){
 for(let i=0;i<200;i++){
  if(test())return
  await new Promise(r=>setTimeout(r,60))
 }
 throw Error('Timeout: '+label)
}
async function seat(message){
 const ws=new WebSocket('wss://'+target+(train?'/train':school?'/school':'/'),{origin,handshakeTimeout:9500})
 sockets.push(ws)
 const state={ws,send:m=>ws.send(JSON.stringify(m)),frames:0},read=decoder()
 ws.on('message',d=>{
  if(ws.readyState!==1)return
  const raw=JSON.parse(d),s=read(raw)
  if(s.event==='probe')state.send({type:'echo',n:s.n})
  if(raw.event==='frame'){
   state.frames++
   state.send({type:'seen',round:s.round,at:s.time})
  }
  state[s.event]=s
 })
 await once(ws,'open')
 ws.send(JSON.stringify({...message,wire:wireVersion}))
 for(let i=0;i<90&&!state.joined&&!state.error;i++)await new Promise(r=>setTimeout(r,100))
 assert(state.joined,'Could not create or join validation room: '+(state.error?.reason||'timeout'))
 return state
}
try{
 const host=await seat({type:'create',name:'CHECK-A'})
 const guest=await seat({type:'join',name:'CHECK-B',code:host.joined.code})
 for(let i=0;i<70&&!(host.state?.players.length===2&&guest.state?.players.length===2);i++)await new Promise(r=>setTimeout(r,100))
 assert.equal(host.state.players.length,2);assert.equal(guest.state.players.length,2)
 console.log('PASS verified HTTPS, cloud site, health, two WSS seats')
 if(process.argv.includes('--full')||process.argv.includes('--six')){
  const code=host.joined.code
  const others=[guest]
  for(let n=2;n<seats;n++)others.push(await seat({type:'join',name:'CHECK-'+n,code}))
  const all=[host,...others]
  await waitFor(()=>all.every(c=>c.state?.players.length===seats),'full lobby')
  host.send({type:'start'})
  await waitFor(()=>all.every(c=>c.frames>10&&c.state.time>.2),'all seats in game')
  assert(all.every(c=>c.state.players.every(p=>p.online&&!p.bot&&p.weapon===3)))
  for(const c of all)c.send({type:'input',seq:1,z:-1})
  await waitFor(()=>all.every(c=>c.state.seq===1),'server input acknowledgment')
  const started=performance.now()
  host.ws.terminate()
  await waitFor(()=>others.every(c=>c.state.host===1&&!c.state.players[0].online),'host migration')
  const reconnect=await seat({type:'resume',code,token:host.joined.token})
  assert.equal(reconnect.joined.id,0)
  await waitFor(()=>others.every(c=>c.state.players[0].online)&&reconnect.frames>1,'same seat resume')
  console.log('PASS',seats,'players, input, host transfer and reconnect in',Math.round(performance.now()-started),'ms')
  const pings=[]
  for(let i=0;i<10;i++){
   const at=performance.now()
   guest.send({type:'ping',at})
   const ms=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('ping timeout')),5000)
    function pong(data){
     const m=JSON.parse(data)
     if(m.event!=='pong'||m.at!==at)return
     clearTimeout(timeout);guest.ws.off('message',pong);resolve(performance.now()-at)
    }
    guest.ws.on('message',pong)
   })
   pings.push(Math.round(ms))
   await new Promise(r=>setTimeout(r,180))
  }
  pings.sort((a,b)=>a-b)
  console.log('WSS RTT ms, 10 probes, min/median/max',pings[0],(pings[4]+pings[5])/2,pings[9])
  for(const c of [reconnect,...others.slice(1)])c.send({type:'leave'})
  await waitFor(()=>guest.state.phase==='end','victory after resignations')
  assert.equal(guest.state.winner,1)
  guest.send({type:'again'})
  await waitFor(()=>guest.state.phase==='lobby'&&guest.state.players.length===1,'rematch lobby')
  const second=await seat({type:'join',name:'RETURN',code})
  await waitFor(()=>second.state?.players.length===2,'join original room after rematch')
  console.log('PASS result after retirements and same-code rematch lobby')
 }
}finally{
 for(const ws of sockets.reverse()){
  if(ws.readyState===1)ws.send(JSON.stringify({type:'leave'}))
  ws.close()
 }
}
