// Explicit opt-in CLI test. Uses the same isolated gateway as Host.cmd.
// No gameplay data from other processes or files is used.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import WebSocket from '../ws/wrapper.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {parseFriend} from '../public/friends.mjs'
if(!process.argv.includes('--public'))throw Error('Pass --public to open a temporary test tunnel')
process.env.F07_PRIVATE_HOST='1'
const {server}=await import('../server.mjs')
if(!server.listening)await once(server,'listening')
const address='127.0.0.1:'+server.address().port
const all=[],start=Date.now()
setTimeout(()=>process.exit(2),178000).unref()
const print=o=>console.log(JSON.stringify({...o,seconds:+((Date.now()-start)/1000).toFixed(1)}))
async function until(check,ms=11000){
 const deadline=Date.now()+ms
 while(!check()){if(Date.now()>deadline)throw Error('timeout '+check);await sleep(40)}
}
async function connect(ticket=null,command={}){
 const info=ticket?parseFriend(ticket):null
 const socket=new WebSocket(info?info.url:'ws://'+address,{origin:info?'null':'http://'+address,handshakeTimeout:9200})
 const c={socket,send:data=>socket.send(JSON.stringify(data)),frames:0},decode=decoder()
 const index=all.length
 socket.on('close',code=>print({test:'closed',index,code,frames:c.frames,roster:c.state?.players.length}))
 all.push(c)
 socket.on('error',e=>c.error=e.code||e.message.slice(0,32))
 socket.on('message',data=>{
  const raw=JSON.parse(data),m=decode(raw)
  if(info&&raw.event==='frame')c.send({type:'seen',round:raw.round,at:raw.time})
  if(m.event==='probe')c.send({type:'echo',n:m.n})
  if(m.event==='joined'){c.joined=m;print({test:'joined',index,id:m.id,extensions:socket.extensions})}
  if(m.event==='state'){c.state=m;c.frames++}
  if(m.event==='bridge')c.invite=m.invite
  if(m.event==='error')c.error=m.reason
 })
 await once(socket,'open')
 c.send({type:info?'join':'create',name:'Test'+all.length,wire:wireVersion,air:false,code:info?.code,pass:info?.pass,...command})
 await until(()=>c.error||c.joined&&c.state)
 return c
}
try{
 const host=await connect()
 assert(host.joined)
 await until(()=>host.invite,66000)
 const invite=host.invite,info=parseFriend(invite)
 assert(info&&info.code===host.joined.code)
 const reply=await fetch(info.url.replace('wss://','https://').replace('/foundry07/y63','/game.mjs'),{signal:AbortSignal.timeout(8500)})
 assert.equal(reply.status,404)
 print({test:'WAN ready, static game and filesystem not served',pass:true})
 assert.equal((await connect(invite,{type:'create'})).error,'invite')
 assert.equal((await connect(invite,{pass:'0'.repeat(32)})).error,'invite')
 const players=[host]
 for(let i=1;i<6;i++){
  const guest=await connect(invite)
  assert.equal(guest.joined?.id,i,guest.error||'join')
  assert(!guest.invite)
  players.push(guest)
 }
 assert.equal((await connect(invite)).error,'full')
 print({test:'lobby',players:players.map(c=>[c.frames,c.socket.readyState,c.state.players.length])})
 await until(()=>players.every(c=>c.state.players.length===6))
 print({test:'host + 5 public WSS guests, invalid invitation, guest create and seventh seat rejected',pass:true})
 host.send({type:'start'})
 await until(()=>players.every(c=>c.state.phase==='play'&&c.state.time>0))
 assert(players.every(c=>c.state.players.every(p=>p.weapon===3&&p.hp&&!p.bot)))
 const c=players[2],first=c.joined,initial=c.state.players[2].z
 for(let seq=1;seq<=24;seq++){
  c.send({type:'input',seq,x:0,z:-1,yaw:0,pitch:0,crouch:true,peek:1})
  await sleep(34)
 }
 const stats=()=>players.map(p=>[p.state.time.toFixed(2),p.state.players[2].z.toFixed(2),p.state.seq])
 print({test:'before synchronization',initial,peers:stats()})
 try{await until(()=>players.every(p=>p.state.players[2].z<initial-.1))}
 finally{print({test:'after synchronization',peers:stats()})}
 c.socket.close()
 await until(()=>!host.state.players[2].online)
 const back=players[2]=await connect(invite,{type:'resume',token:first.token})
 assert.equal(back.joined.id,2)
 await until(()=>players.every(p=>p.state.players[2].online))
 print({test:'movement reached all, seat 2 recovered in round',pass:true,frames:players.map(p=>p.frames)})
 for(let i=5;i>=1;i--)players[i].send({type:'leave'})
 await until(()=>host.state.phase==='end')
 assert.equal(host.state.winner,0)
 host.send({type:'again'})
 await until(()=>host.state.phase==='lobby')
 const again=await connect(host.invite)
 assert.equal(again.joined.code,host.joined.code)
 print({test:'five departures, last survivor and same-room rematch',pass:true})
}catch(e){print({test:'failed',error:e.message.slice(0,130),clients:all.map(c=>[c.frames,c.socket.readyState,c.state?.players.length,c.state?.players.map(p=>+p.online).join('')])});process.exit(1)}finally{
 for(const c of all)c.socket.terminate()
 server.close()
 await sleep(250)
}
process.exit(0)
