import {testHost} from '../cloud/test-host.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {mapForCode} from '../public/arena.mjs'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const delay=ms=>new Promise(ok=>setTimeout(ok,ms))
async function until(predicate){
 for(let i=0;i<220;i++){if(predicate())return;await delay(50)}
 throw Error('Timed out: '+predicate)
}
for(const [map,count] of [['tide',4],['relay',8]]){
 const host=await testHost(false,!process.argv.includes('--cloud'))
 const sockets=[]
 try{
  const connect=async data=>{
   const s=new WebSocket(host.url.replace('http:','ws:')+'/?arena='+map,{origin:host.url})
   sockets.push(s)
   const result={send:message=>s.send(JSON.stringify(message)),s}
   const read=decoder()
   s.on('message',d=>{
    const raw=JSON.parse(d),m=read(raw)
    if(raw.event==='frame')result.send({type:'seen',round:m.round,at:m.time})
    if(m.event==='probe')result.send({type:'echo',n:m.n})
    result[m.event]=m
   })
   await once(s,'open')
   result.send({wire:wireVersion,deltas:1,...data})
   await until(()=>result.joined||result.error)
   return result
  }
  const leader=await connect({type:'create'})
  const code=leader.joined.code
  assert.equal(mapForCode(code),map)
  const peers=[leader]
  for(let i=1;i<count;i++)peers.push(await connect({type:'join',code}))
  assert.equal((await connect({type:'join',code})).error.reason,'full')
  await until(()=>leader.state?.players.length===count)
  leader.send({type:'start'})
  await until(()=>peers.every(c=>c.state?.zone.ex))
  assert.equal(leader.state.players.length,map==='tide'?12:8)
  const round=leader.state.round
  peers.forEach((c,i)=>c.send({type:'draft',round,stage:0,pick:i%3}))
  await until(()=>peers.every(c=>c.state.zone.ex.cards.every(x=>x.length===1)))
  const first=leader.state.zone.ex.cards.join('')
  const old=peers[1]
  old.s.close()
  await until(()=>!leader.state.players[1].online)
  const restored=await connect({type:'resume',code,token:old.joined.token})
  assert.equal(restored.joined.id,1)
  restored.send({type:'draft',round,stage:0,pick:2})
  await until(()=>restored.state?.time>0)
  assert.equal(restored.state.zone.ex.cards.join(''),first)
  assert.equal(restored.state.seed,leader.state.seed)
  assert.deepEqual(restored.state.zone.next,leader.state.zone.next)
  console.log(map,'PASS',count,'clients, full room, draft, reconnect, identical site and loadout')
 }finally{
  for(const s of sockets)s.close()
  await host.stop()
 }
}
