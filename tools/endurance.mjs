import {capacity,arenaName,arenaPath,school,levelOf,floorGuide} from '../public/arena.mjs'
import {createServer} from 'node:net'
import {guard} from './round-guard.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {lootFor} from '../public/distribution.mjs'
// Wall-clock playtest harness. A single long-lived authoritative room, with seat restoration and rematches.
// The server and clients use normal time. No GPU / audio device is kept busy by this test.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFileSync,appendFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {distance,loot,visible,rng} from '../public/world.mjs'
import {gunFor} from '../public/loadout.mjs'
import {path} from '../navigation.mjs'
const tag=process.argv[2]||'endurance'
if(!/^[a-z0-9_-]+$/i.test(tag))throw Error('Supply a log name')
const logPath='review/polish/'+tag+'.jsonl',sec=Number(process.argv[3]||3600)
const probe=createServer()
probe.listen(0,'127.0.0.1')
await once(probe,'listening')
const port=probe.address().port
await new Promise(resolve=>probe.close(resolve))
const began=Date.now(),end=began+sec*1000
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const log=(data)=>appendFileSync(logPath,JSON.stringify({...data,at:new Date().toISOString(),elapsed:Math.round((Date.now()-began)/1000)})+'\n')
writeFileSync(logPath,'',{flag:'wx'})
let server,ws,room,seq=0,state,s,token,connected=false,expectedClose=false,net
let counter=0,round=0,errors=0,lastHeartbeat=0,lastState=0,random=rng(7848),reconnected=false,lag=[],actionTime=0
const version=()=>createHash('sha256').update(['server.mjs','public/distribution.mjs','public/world.mjs','public/arsenal.mjs','public/loadout.mjs','public/deploy.mjs','public/support.mjs','navigation.mjs'].map(p=>readFileSync(p,'utf8')).join('\n')).digest('hex').slice(0,10)
const send=o=>{if(ws?.readyState===1)ws.send(JSON.stringify(o))}
let pending,eye,goal,way=[],think=0,lagCount,items,shots,hits,damage,kills,before,lastCheck,stuck,distances,trips
function startRound(){
 way=[];think=0;actionTime=0;lastState=0;lagCount=items=shots=hits=damage=kills=0;before=null;lastCheck=0;stuck=[];distances=[];trips=[];reconnected=false;lag=[]
}
function watchdog(m){
 s=m
 if(m.phase!=='play')return
 const now=Date.now()
 if(lastState&&now-lastState>250&&connected&&!expectedClose)lagCount++
 lastState=now
 if(m.time>=0&&m.time>lastCheck+.96){
  lastCheck=m.time
  if(before)for(let p of m.players){
   const q=before.players.find(a=>a.id===p.id)
   if(!q||!p.hp)continue
   let d=distance(q,p)
   distances[p.id]=(distances[p.id]||0)+d
   stuck[p.id]=(d<.25&&p.pace>.65)?(stuck[p.id]||0)+1:0
   if(stuck[p.id]===6){
    let record={id:p.id,x:+p.x.toFixed(1),z:+p.z.toFixed(1),y:+p.y.toFixed(1)}
    trips.push(record);log({type:'stuck',round,t:m.time,...record})
   }
   if(!Number.isFinite(d)||p.y< -4.2||Math.abs(p.x)>150||Math.abs(p.z)>100)throw Error('invalid player coordinates')
  }
  before=m
 }
}
function input(){
 if(!s||s.phase!=='play'||s.time<0||!connected)return
 let p=s.players[s.id]
 if(!p?.hp)return
 let z=s.zone,t=s.time
 if(p.drop){
  send({type:'input',seq:++seq,x:0,z:0,jump:round%2&&t>1&&p.drop.stage===1,yaw:p.yaw,pitch:p.pitch});return
 }
 if(think<=t){
  think=t+.26
  let seen=s.players.filter(q=>q.hp&&q.id!==p.id&&visible(p,q)&&distance(p,q)<54)
  eye=seen.sort((a,b)=>distance(a,p)-distance(b,p))[0]
  let near=lootFor(s.seed).map((o,i)=>({o,i,d:distance(o,p)})).filter(k=>s.items[k.i]==='1'&&(p.weapon!==3||gunFor(k.o.t)>=0)).sort((a,b)=>a.d-b.d)
  if(near[0]?.d<2.3)send({type:'take',i:near[0].i})
  if(p.hp<=76&&!eye&&(s.med||s.wraps))send({type:s.med?'heal':'wrap'})
  else if(p.armor<50&&!eye&&(s.plates||s.repairs))send({type:s.plates?'plate':'repair'})
  if(p.weapon===2&&(s.ammo[1]||s.mags[1]))send({type:'weapon',i:1})
  if(!s.mags[p.weapon]&&p.weapon!==3)send({type:'reload'})
  if(!way.length||t>actionTime){
   const evacuation=school?floorGuide(p,z):null
   if(evacuation)goal={x:p.x<0?-9:9,z:-1.5,y:4*(evacuation.goal-1)}
   else if(p.weapon===3&&near.length)goal=near.find(k=>!school||levelOf(k.o.y)===levelOf(p.y))?.o||near[0].o
   else if(t<32&&near[0]?.d<17)goal=near[0].o
   else if(school)goal={x:random()*28-14,z:-1.5,y:4*(z.final??levelOf(p.y))}
   else {
    let a=random()*Math.PI*2,r=(.3+.48*random())*z.next.r
    goal={x:z.next.x+r*Math.sin(a),z:z.next.z+r*Math.cos(a),y:0}
   }
   way=path(p,goal);actionTime=t+5+random()*6
  }
 }
 while(way.length&&distance(way[0],p)<.68)way.shift()
 const n=way[0]||p,target=eye?s.players.find(q=>q.id===eye.id):null,a=target?.hp?target:n
 let yaw=Math.atan2(a.x-p.x,p.z-a.z),pitch=Math.atan2(a.y-p.y-(target?.hp?.32:0),Math.max(distance(p,a),.1))
 send({type:'input',seq:++seq,yaw:yaw+(random()-.5)*.06,pitch,x:n.x-p.x,z:n.z-p.z,run:!target,ads:!!target,fire:!!target&&t%2<1.3})
}
async function connect(resume=false){
 const decode=decoder()
 expectedClose=false
 const w=ws=new WebSocket('ws://127.0.0.1:'+port+(arenaPath==='/'?'':arenaPath))
 w.onmessage=({data})=>{
  if(ws!==w)return
  const m=decode(JSON.parse(data))
  if(m.event==='probe')send({type:'echo',n:m.n})
  if(m.event==='joined'){connected=true;token=m.token;room=m.code}
  else if(m.event==='state'){counter++;watchdog(m)}
  else if(m.event==='grab')items++
  else if(m.event==='shot')shots++
  else if(m.event==='hit')hits++
  else if(m.event==='kill'&&m.n>kills){if(m.n!==kills+1)errors++;kills=m.n}
  else if(m.event==='pong')lag.push(performance.now()-m.at)
  else if(m.event==='error'){log({type:'serverError',reason:m.reason,round});errors++}
 }
 w.onclose=()=>{if(w===ws){connected=false;if(!expectedClose){errors++;log({type:'loss',round})}}}
 await Promise.race([once(w,'open'),once(w,'error').then(()=>{throw Error('Socket connection failed')})])
 send(resume?{type:'resume',token,code:room,wire:wireVersion,seen:kills,round:s?.round}:{type:'create',name:'Stability',wire:wireVersion})
}
async function until(test,max=10000){
 let limit=Date.now()+max
 while(!test()){if(Date.now()>limit)throw Error('timeout '+test);await sleep(50)}
}
async function boot(){
 if(server){expectedClose=true;ws?.close();server.kill();await sleep(700)}
 server=spawn(process.execPath,['server.mjs'],{env:{...process.env,F07_MAP:'foundry',HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:'1'},windowsHide:true,stdio:['ignore','pipe','inherit']})
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exited during boot')})])
 s=null;await connect();await until(()=>s?.phase==='lobby')
}
const releaseBudget=await guard(()=>server?.kill())
let build=version()
try{
 log({type:'start',version:build,duration:sec,arenaName})
 await boot()
 net=setInterval(input,1000/30)
 while(Date.now()<end){
  round++;startRound()
  send({type:'entry',air:!school&&round%3===0});send({type:'start'});await until(()=>s?.phase==='play')
  log({type:'launch',round,build})
  const limit=Date.now()+460000
  while(s.phase==='play'){
   if(Date.now()>limit)throw Error('match timeout')
   if(Date.now()>lastHeartbeat+15000){
    lastHeartbeat=Date.now()
    log({type:'pulse',round,t:+s.time.toFixed(2),stage:s.zone.stage,alive:s.players.filter(p=>p.hp).length,counter,items,shots,hits,lagCount,errors,heapMB:Math.round(process.memoryUsage().heapUsed/1048576)})
   }
   if(s.time>14&&!reconnected){
    reconnected=true;expectedClose=true;ws.close();await sleep(250+Math.floor(random()*1550))
    lastState=0;await connect(true);await until(()=>connected)
    log({type:'resumed',round})
   }
   send({type:'ping',at:performance.now()})
   await sleep(600)
  }
  if(s.phase!=='end'||s.players.filter(p=>p.hp>0).length!==1||kills!==capacity-1){errors++;log({type:'invariant',round,kills,phase:s.phase,winner:s.winner})}
  lag.sort((a,b)=>a-b)
  log({type:'match',round,version:build,seconds:Math.round(s.time),stage:s.zone.stage,winner:s.winner,items,shots,hits,kills,stalls:trips.length,distances:distances.map(Math.round),lagCount,p95:lag[Math.floor(lag.length*.95)],errors})
  send({type:'again'});await until(()=>s.phase==='lobby')
  if(version()!==build){build=version();await boot();log({type:'update',build})}
 }
 log({type:'complete',round,counter,errors})
 console.log('Completed',round,'normal speed rounds,',counter,'snapshots;',errors,'errors')
 if(errors)process.exitCode=1
}catch(e){log({type:'failed',error:String(e),round});throw e}
finally{clearInterval(net);expectedClose=true;ws?.close();server?.kill();releaseBudget()}
