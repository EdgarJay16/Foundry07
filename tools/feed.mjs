// Full lobbies of real WebSockets, no bots. Disconnect at deterministic
// points in the kill order, including a connection lost just before delivery.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const school=process.argv.includes('--school')||process.env.F07_MAP==='school'
process.env.F07_MAP=school?'school':'foundry'
const {capacity,arenaPath}=await import('../public/arena.mjs')
const port=26100+Math.floor(Math.random()*500)
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_MAP:'foundry',F07_ORIGIN:'',F07_PRIVATE_HOST:'0',F07_TEST_SPEED:'1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
const pending=new Set()
async function until(fn){
 const limit=performance.now()+4800
 while(!fn()){if(performance.now()>limit)throw Error('Timeout '+fn);await sleep(16)}
}
async function seat(m){
 const ws=new WebSocket('ws://127.0.0.1:'+port+arenaPath),c={ws,send:m=>ws.send(JSON.stringify(m)),kills:[]}
 pending.add(ws)
 ws.onclose=()=>pending.delete(ws)
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.event==='probe')return c.send({type:'echo',n:m.n})
  if(m.event==='state'){c.s=m;c.frames=(c.frames||0)+1}
  if(m.event==='joined')c.key={type:'resume',token:m.token,code:m.code}
  if(m.event==='kill')c.kills.push(m)
 }
 await once(ws,'open')
 c.send(m);await until(()=>c.key&&c.s)
 return c
}
try{
 await once(server.stdout,'data')
 const runs=Number(process.argv.slice(2).find(v=>/^\d+$/.test(v))||1)
 assert(runs>0)
 for(let run=1;run<=runs;run++){
  const a=await seat({type:'create',name:'Host'}),join={type:'join',code:a.key.code}
  const b=await seat(join),c=await seat(join),exits=[]
  while(3+exits.length<capacity)exits.push(await seat(join))
  a.send({type:'start'});await until(()=>a.s.phase==='play')
  assert(a.s.players.length===capacity&&a.s.players.every(p=>!p.bot))
  const round=a.s.round
  const prior=exits.length>1?1:0,total=exits.length
  if(prior){exits[0].send({type:'leave'});await until(()=>b.kills.length===prior)}
  b.ws.close();await until(()=>!a.s.players[1].online)
  for(const c of exits.slice(prior))c.send({type:'leave'})
  await until(()=>a.kills.length===total)
  const r=await seat(b.key)
  await until(()=>r.frames>=2)
  assert.deepEqual(r.kills.map(k=>k.target),a.kills.slice(prior).map(k=>k.target),'offline feed gap')
  assert(r.kills.every(k=>k.replay&&k.round===round))
  r.ws.close();await until(()=>!a.s.players[1].online)
  const again=await seat({...b.key,round,seen:total})
  await until(()=>again.frames>=2);assert.equal(again.kills.length,0,'duplicate feed')
  // Simulate the last event being lost in flight on a now-closed channel.
  const back=await seat({...b.key,round,seen:total-1})
  await until(()=>back.frames>=2);assert.deepEqual(back.kills.map(m=>m.n),[total])
  back.ws.close();await until(()=>!a.s.players[1].online)
  c.send({type:'leave'});await until(()=>a.kills.length===total+1)
  const last=await seat({...b.key,round,seen:total})
  await until(()=>last.frames>=2);assert.deepEqual(last.kills.map(m=>m.n),[total+1])
  last.send({type:'leave'});await until(()=>a.s.phase==='end')
  assert.deepEqual(a.kills.map(k=>k.n),Array.from({length:capacity-1},(_,i)=>i+1))
  assert.equal(a.s.winner,0)
  a.send({type:'again'});await until(()=>a.s.phase==='lobby')
  a.send({type:'start'});await until(()=>a.s.phase==='play')
  assert.notEqual(a.s.round,round)
  const fresh=await seat({...a.key,round,seen:0})
  await until(()=>fresh.frames>=2);assert.equal(fresh.kills.length,0,'leak across rematch')
  fresh.send({type:'leave'});await until(()=>pending.size===0)
  console.log(JSON.stringify({test:'feed recovery',school,capacity,run,pass:true}))
 }
}finally{for(const ws of pending)ws.close();server.kill()}
