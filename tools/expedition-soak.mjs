// Real-time loopback soak. Two independent clients play normal rounds against the
// actual bot roster. The authority runs on its normal clock, including rematches.
import assert from 'node:assert/strict'
import {WebSocket} from '../ws/wrapper.mjs'
import {testHost} from '../cloud/test-host.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {switchWorld,distance,visible,eyePoint} from '../public/world.mjs'
import {allies} from '../public/expedition.mjs'
import {root} from './devcache.cjs'
import {mkdirSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
const [map,series='1',tag='nightly']=process.argv.slice(2)
assert(['tide','relay'].includes(map)&&/^[a-z0-9_-]+$/.test(tag))
assert(/^[1-5]$/.test(series))
const folder=join(root,'atmosphere')
mkdirSync(folder,{recursive:true})
function report(data){
 const line=JSON.stringify({utc:new Date().toISOString(),map,...data})
 appendFileSync(join(folder,tag+'-'+map+'.jsonl'),line+'\n')
 console.log(line)
}
// Navigation sizes its adjacency table from the active world at import.
await switchWorld(map)
const {path}=await import('../navigation.mjs')
const host=await testHost(false,true)
const seats=[]
async function wait(test,limit=12000){
 const end=Date.now()+limit
 while(!test()){
  assert(Date.now()<end,'timeout: '+test)
  await delay(50)
 }
}
async function player(first){
 const s=new WebSocket(host.url.replace('http:','ws:')+'/?arena='+map,{origin:host.url})
 const read=decoder()
 const c={s,send:m=>s.send(JSON.stringify(m)),bytes:0,frames:0,gaps:[],costs:[],seq:0,route:[]}
 s.on('message',d=>{
  const raw=JSON.parse(d),m=read(raw)
  if(m.event==='error')throw Error(m.reason)
  if(m.event==='probe'){c.costs.push(m.step95);c.send({type:'echo',n:m.n})}
  if(m.event==='joined')c.seat=m
  if(m.event!=='state')return
  c.state=m
  if(m.phase!=='play'){c.last=0;return}
  const now=performance.now()
  if(c.last)c.gaps.push(now-c.last)
  c.last=now;c.frames++;c.bytes+=d.length
  if(raw.event==='frame')c.send({type:'seen',at:raw.time,round:m.round})
  const e=m.zone.ex
  if(c.deal!==m.round){c.deal=m.round;c.stage=-1;c.route=[];c.seq=0;c.next=0}
  if(c.stage!==e.i){
   c.stage=e.i;c.next=0
   c.send({type:'draft',round:m.round,stage:e.i,pick:(m.id+e.i)%3,gunSlot:1})
  }
 })
 await once(s,'open')
 c.send({wire:wireVersion,deltas:1,...first})
 await wait(()=>c.seat)
 return c
}
function drive(c){
 const m=c.state
 if(m?.phase!=='play'||m.time<0||c.s.readyState!==1)return
 const p=m.players[m.id],goal=m.zone.next,t=m.time
 if(!p.hp||m.zone.ex.phase!==1){c.route=[];c.next=0;return}
 if(t>=c.next){
  c.route=path(p,goal);c.next=t+.92
 }
 while(c.route.length&&distance(p,c.route[0])<.55)c.route.shift()
 const dest=c.route[0]
 const target=m.players.filter(q=>q.id!==m.id&&q.hp&&!allies(p,q)&&visible(p,q)).sort((a,b)=>distance(a,p)-distance(b,p))[0]
 const a=eyePoint(p),b=target?eyePoint(target):dest||a
 const dx=b.x-a.x,dz=b.z-a.z,fire=!!target&&t%1.37<.8
 const scale=dest?1/Math.max(.56,Math.hypot(dest.x-p.x,dest.z-p.z)):0
 c.send({type:'input',seq:++c.seq,round:m.round,stage:m.zone.ex.i,yaw:Math.atan2(dx,-dz)+.016*Math.sin(t*5.4),
  pitch:target?Math.atan2(b.y-a.y-.31,Math.hypot(dx,dz)):0,x:dest?(dest.x-p.x)*scale:0,z:dest?(dest.z-p.z)*scale:0,run:!fire,fire,ads:fire})
}
const pct=(a,f)=>{a.sort((x,y)=>x-y);return +(a[Math.floor(a.length*f)]||0).toFixed(2)}
let timer
try{
 const leader=await player({type:'create'})
 seats.push(leader,await player({type:'join',code:leader.seat.code}))
 timer=setInterval(()=>seats.forEach(drive),1000/30)
 for(let run=1;run<=Number(series);run++){
  await wait(()=>seats.every(c=>c.state?.phase==='lobby'&&c.state.players.length===2))
  const begin=Date.now()
  leader.send({type:'start'})
  await wait(()=>seats.every(c=>c.state?.phase==='play'))
  let stage=-1
  while(leader.state.phase==='play'){
   const m=leader.state,e=m.zone.ex
   assert(Date.now()-begin<1460000)
   if(stage!==e.i){
    stage=e.i
    report({run,stage:stage+1,t:+m.time.toFixed(2),site:e.site,pos:m.players.slice(0,2).map(p=>[p.x,p.z]),score:e.scores.slice(0,2),secured:e.secured})
   }
   if(stage===3&&!seats[1].rejoined){
    const old=seats[1]
    old.s.close()
    await wait(()=>!leader.state.players[1].online)
    await delay(1100)
    const c=await player({type:'resume',code:old.seat.code,token:old.seat.token})
    await wait(()=>c.state?.phase==='play')
    assert.equal(c.seat.id,1);assert.equal(c.state.seed,leader.state.seed)
    c.seq=Math.max(c.seq,c.state.seq||0,old.seq);c.rejoined=true;seats[1]=c
   }
   await delay(340)
  }
  await wait(()=>seats.every(c=>c.state.phase==='end'))
  const m=leader.state
  assert(m.time>=1320&&m.time<1321)
  assert.equal(m.winner,seats[1].state.winner)
  assert(m.zone.ex.cards.every(a=>a.length===8))
  assert.equal(stage,7);assert(seats[1].rejoined)
  const seconds=(Date.now()-begin)/1000
  report({run,pass:true,seconds,frames:leader.frames,kBps:+(leader.bytes/seconds/1000).toFixed(1),
   tickP95:pct(leader.costs,.95),intervalP95:pct(leader.gaps,.95),intervalP99:pct(leader.gaps,.99),
   intervalMax:pct(leader.gaps,.999999),kills:m.players.slice(0,2).map(p=>p.kills),winner:m.winner,secure:m.zone.ex.secured})
  leader.gaps=[];leader.costs=[];leader.frames=leader.bytes=0;seats[1].rejoined=false
  leader.send({type:'again'})
  await wait(()=>seats.every(c=>c.state?.phase==='lobby'))
 }
}finally{
 clearInterval(timer)
 for(const c of seats)c.s.close()
 await host.stop()
}
