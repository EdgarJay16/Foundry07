// Normal-time client vs the real server bot. Only use the staged loopback build.
// Run after cloud/build.py --stage. No debug messages or world mutations.
import {testHost} from '../cloud/test-host.mjs'
import {guard} from './round-guard.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const tag=process.argv[2],target=Number(process.argv[3]||10)
assert(/^[a-z0-9_-]+$/.test(tag)&&[1,10,30].includes(target))
const file='review/polish/'+tag+'.jsonl'
const started=Date.now()
writeFileSync(file,'',{flag:'wx'})
const log=(type,values={})=>appendFileSync(file,JSON.stringify({type,elapsed:Math.round((Date.now()-started)/1000),...values})+'\n')
let host,ws,session,s,seq=0,frames=0,shots=0,ping=0,errors=[],round=0,prior=-1,gaps=[],kills=0,resumes=0
const close=await guard(()=>host?.stop())
try{
 host=await testHost()
 process.env.F07_MAP='train'
 const {lootFor}=await import('../public/distribution.mjs')
 const {gunFor}=await import('../public/loadout.mjs')
 const {guns,visible,distance}=await import('../public/world.mjs')
 const layout=new Set(),variants=new Set()
 const send=m=>{if(ws?.readyState===1)ws.send(JSON.stringify(m))}
 const until=async(test,msec=8000)=>{
  const deadline=Date.now()+msec
  while(!test()){
   if(Date.now()>=deadline)throw Error('timeout '+test)
   if(errors.length)throw Error(errors[0])
   await sleep(30)
  }
 }
 async function connect(){
  const decode=decoder()
  const w=ws=new WebSocket(host.url.replace('http','ws')+'/train',{origin:host.url})
  w.on('error',e=>{if(w===ws)errors.push(e.message)})
  let ready=false,at
  w.on('message',raw=>{
   if(w!==ws)return
   const m=decode(JSON.parse(raw))
   if(m.event==='probe')send({type:'echo',n:m.n})
   if(m.event==='joined'){session={code:m.code,token:m.token}}
   if(m.event==='error')errors.push(m.reason)
   if(m.event==='shot')shots++
   if(m.event==='kill')kills++
   if(m.event==='state'){
    s=m;ready=true
    if(m.phase==='play'){
     if(at)gaps.push(Date.now()-at)
     frames++;at=Date.now()
     send({type:'seen',round:m.round,at:m.time})
    }
   }
  })
  await once(w,'open')
  send({wire:wireVersion,...session?{type:'resume',...session}:{type:'create',target,name:'PLAYTEST'}})
  await until(()=>session&&ready)
  assert.equal(s.id,0)
 }
 async function resume(){
  const old=ws;ws=null;old.terminate()
  await sleep(350+(round%4)*230)
  await connect();resumes++
 }
 log('start',{build:readFileSync(host.cwd+'/RELEASE','utf8').trim(),target})
 await connect()
 assert.equal(s.zone.duel.target,target)
 send({type:'start'})
 let prev=[0,0],total=0
 for(;;){
  await until(()=>s.phase==='play'&&s.zone.duel.number===round+1)
  round++;seq=0
  assert.deepEqual(s.zone.duel.score,prev)
  assert.equal(s.drops.length,0);assert(!layout.has(s.seed));layout.add(s.seed)
  assert(s.players.every(p=>p.hp===100&&p.weapon===3&&p.armor===50))
  const q=s.players[0],g=s.players[1]
  assert(q.z*g.z<0);variants.add([q.x,q.y,q.z].join(','))
  const choice=lootFor(s.seed).map((l,i)=>({...l,i})).filter(l=>!l.inactive&&gunFor(l.t)>=0&&l.y===q.y&&distance(q,l)<2.65)
  assert.equal(choice.length,4)
  const gun=choice[round%4]
  log('spawn',{round,score:prev,roof:q.y>0,armed:gunFor(gun.t)})
  await until(()=>s.time>=.01)
  send({type:'take',i:gun.i})
  await until(()=>s.players[0].weapon===gunFor(gun.t))
  assert.equal(s.players[0].bits,gun.kit)
  const w=s.players[0].weapon
  assert(s.mags[w]>0&&s.ammo[w]>0)
  let retried=false,report=20
  while(s.phase==='play'&&!s.zone.duel.pause){
   const [p,v]=s.players,t=s.time
   if(t>140)throw Error('No result after 140 seconds')
   if(Date.now()-started>3300000)throw Error('Time limit')
   if(t>=report){
    log('pulse',{round,t:Math.floor(t),hp:p.hp,rival:v.hp,frames,shots})
    report+=20
   }
   if(round%4===2&&t>5&&!retried){
    retried=true;await resume()
    if(s.zone.duel.pause||s.phase!=='play')break
   }
   const d=Math.hypot(v.x-p.x,v.z-p.z)
   const sight=visible(p,v)&&d<guns[w].range
   // Stand behind the first piece of cover and return short bursts.
   const aim=sight&&round%3!==0&&t>4
   const yaw=aim?Math.atan2(v.x-p.x,p.z-v.z):q.yaw
   const pitch=aim?Math.atan2(v.y-p.y-.32,d):-.08
   if(!s.mags[w]&&s.ammo[w]&&!p.load)send({type:'reload'})
   send({type:'input',round:s.round,seq:++seq,yaw,pitch,ads:aim,fire:aim&&t%2<.49,z:t<1.08?-Math.sign(q.z):0,x:0})
   await sleep(34)
  }
  const score=s.zone.duel.score
  assert.equal(score[0]+score[1],round)
  assert.equal(Math.abs(score[0]-prev[0])+Math.abs(score[1]-prev[1]),1)
  assert.equal(s.players.filter(p=>p.hp>0).length,1)
  prev=score;total+=Math.max(0,s.time)
  log('point',{round,score,frames,shots,resumes})
  if(s.phase==='end')break
  if(round%4===1){await resume();assert.deepEqual(s.zone.duel.score,prev)}
 }
 assert.equal(Math.max(...prev),target)
 assert.equal(prev[s.winner],target)
 assert.equal(kills,round)
 assert(!errors.length)
 send({type:'again'});await until(()=>s.phase==='lobby')
 assert.deepEqual(s.zone.duel.score,[0,0]);assert.equal(s.zone.duel.target,target)
 const pct=q=>gaps[Math.floor(gaps.length*q)]
 gaps.sort((a,b)=>a-b)
 const result={round,score:prev,resumes,frames,shots,kills,spawnVariants:variants.size,p95:pct(.95),p99:pct(.99),longGaps:gaps.filter(g=>g>250).length,errors:errors.length}
 log('complete',result);console.log('PASS',result)
 send({type:'leave'})
}catch(e){
 log('failure',{round,reason:e.message.slice(0,140),frames,errors:errors.length})
 throw e
}finally{ws?.close();host?.stop();close()}
