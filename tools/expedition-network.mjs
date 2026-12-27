import {testHost} from '../cloud/test-host.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {mapForCode} from '../public/arena.mjs'
import {offers} from '../public/expedition.mjs'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const delay=ms=>new Promise(ok=>setTimeout(ok,ms))
async function until(predicate){
 for(let i=0;i<360;i++){if(predicate())return;await delay(50)}
 throw Error('Timed out: '+predicate)
}
for(const [map,count] of [['tide',4],['relay',8]]){
 let host=await testHost(false,!process.argv.includes('--cloud'))
 if(host.env.F07_TEST_SPEED!=='1'){host.env.F07_TEST_SPEED='1';host=await host.restart()}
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
  const seed=leader.state.seed,origin=leader.state.players[0]
  const intent=peers.at(-1),id=count-1
  intent.send({type:'draft',stage:0,round,intent:2})
  intent.send({type:'draft',stage:1,round,intent:0})
  await until(()=>intent.state.zone.ex.intents[id]===2)
  intent.s.close()
  await until(()=>!leader.state.players[id].online)
  const returning=peers[id]=await connect({type:'resume',code,token:intent.joined.token})
  await until(()=>returning.state?.phase==='play')
  assert.equal(returning.state.zone.ex.intents[id],2)
  const original=leader.state.zone.ex.hands[0]
  assert.equal(leader.state.items,'')
  leader.send({type:'input',round,stage:1,seq:20,x:1,z:1,fire:true})
  leader.send({type:'input',round,stage:0,seq:1,x:1,z:1,fire:true})
  leader.send({type:'draft',round,stage:0,reroll:1})
  leader.send({type:'draft',round,stage:0,reroll:2})
  leader.send({type:'draft',round,stage:0,pick:1,gunSlot:0,seenReroll:-1})
  await until(()=>leader.state.zone.ex.rerolls[0]===1&&leader.state.seq===1)
  const newHand=leader.state.zone.ex.hands[0]
  assert(!original.includes(newHand[1]))
  assert.equal(original[2],newHand[2])
  assert.equal(leader.state.players[0].x,origin.x)
  assert.equal(leader.state.players[0].shot,0)
  assert.equal(leader.state.zone.ex.cards[0],'')
  peers.slice(0,id).forEach((c,i)=>c.send({type:'draft',round,stage:0,pick:i===0?1:i%3,gunSlot:(i+2)%3,seenReroll:i===0?1:-1}))
  await until(()=>peers.every(c=>c.state.zone.ex.cards.every((x,i)=>x.length===(i===id?0:1))))
  assert.equal(leader.state.zone.ex.cards[0],newHand[1].toString(36))
  for(const [i,q] of peers.slice(0,id).entries()){
   assert.equal(q.state.players[i].weapon,offers(seed,0)[(i+2)%3])
   assert.equal(q.state.rack[0],q.state.players[i].weapon)
  }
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
  await until(()=>returning.state.zone.ex.phase===1)
  assert.equal(returning.state.players[id].weapon,offers(seed,0)[2])
  assert.equal(returning.state.zone.ex.cards[id].length,1)
  returning.send({type:'input',round,stage:1,seq:8,x:1,fire:true})
  returning.send({type:'input',round,stage:0,seq:2,x:.5})
  await until(()=>returning.state.seq===2)
  assert.equal(returning.state.players[id].shot,0)
  console.log(map,'PASS',count,'clients, full room, draft lock, one acknowledged redraw, independent gun, reconnect, gun intent on timeout, stale-stage input rejected')
 }finally{
  for(const s of sockets)s.close()
  await host.stop()
 }
}
