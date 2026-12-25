import {guard} from './round-guard.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
// Long-running full browser-protocol rooms. No server internals or time acceleration.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {appendFileSync,writeFileSync,readFileSync,mkdtempSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {WebSocket} from '../ws/wrapper.mjs'
import assert from 'node:assert/strict'
if(process.argv.includes('--school'))process.env.F07_MAP='school'
const {school,capacity,arenaPath,matchSeconds,floorGuide,levelOf}=await import('../public/arena.mjs')
const {lootFor}=await import('../public/distribution.mjs')
const {clamp,visible,distance,eyeHeight,rng,guns}=await import('../public/world.mjs')
const {has,options,supplies}=await import('../public/arsenal.mjs')
const {gunFor,mask,attachments,slots,magazine}=await import('../public/loadout.mjs')
const {path}=await import('../navigation.mjs')
const packed=process.argv.includes('--packed')?await import('./packed-channel.mjs'):null
const wide=process.argv.includes('--wide')
const churn=process.argv.includes('--churn')
const cloud=process.argv.includes('--dedicated')
assert(!cloud||!packed&&!process.argv.includes('--plain'))
const latency=school?[0,90,306,482]:[0,40,80,120,180,240,306,482]
assert.equal(latency.length,capacity)
// Independent ordered delivery queues. Model an occasional head-of-line stall
// in one direction without advancing the server or making clients run faster.
function queue(i,up){
 const lag=wide?latency[i]*.5:0
 // All packets queued behind a stall must leave in FIFO order, including
 // packets whose scheduled deadlines fall in the same Windows timer tick.
 const pending=[]
 function pump(){
  while(pending.length&&pending[0].at<=performance.now()+.5)pending.shift().f()
  if(pending.length)setTimeout(pump,Math.max(1,pending[0].at-performance.now()))
 }
 return f=>{
  if(!lag)return f()
  const now=performance.now(),t=now+lag+Math.sin(now*.012+i)*Math.min(17,lag*.45)
  const blocked=up&&i>=3&&(now+i*1000)%37000<100
  pending.push({at:t+(blocked?320:0),f})
  if(pending.length===1)setTimeout(pump,Math.max(1,pending[0].at-now))
 }
}
const [tag='scrimmage',count='12']=process.argv.slice(2).filter(v=>!v.startsWith('--'))
assert(Number.isSafeInteger(Number(count))&&Number(count)>0)
if(!/^[a-z0-9_-]+$/i.test(tag))throw Error('Invalid prefix')
const port=24500+Math.floor(Math.random()*850),begin=Date.now()
const origin='http://127.0.0.1:'+port
const delay=m=>new Promise(resolve=>setTimeout(resolve,m))
const logFile='review/polish/'+tag+'.jsonl'
writeFileSync(logFile,'',{flag:'wx'})
let round=0,code='',seats=[],score={},errors=0,server,timer,history=[],record,tick=0
const log=(type,v={})=>{
 const event={type,round,...v,elapsed:Math.round((Date.now()-begin)/1000),at:new Date().toISOString()}
 appendFileSync(logFile,JSON.stringify(event)+'\n')
 if(['match','complete','fatal'].includes(type))console.log(JSON.stringify(event))
}
const check=(ok,message)=>{if(!ok&&errors++<10)log('fault',{message})}
async function until(test,max=11000){
 const end=Date.now()+max
 while(!test()){if(Date.now()>end)throw Error('Timeout '+test);await delay(50)}
}
const send=(c,m)=>{
 const sock=c.socket
 c.up(()=>{if(sock===c.socket&&sock?.readyState===1&&c.open)sock.send(JSON.stringify(m))})
}
async function connect(index,resume=false){
 const c=seats[index]??={index,seq:0,name:'QA-'+index,route:[],rng:rng(index*311+2277),intent:{},decision:0}
 const hello=resume?{type:'resume',token:c.token,code,round:c.state.round,seen:c.feed?.length||0}:{type:index?'join':'create',name:c.name,code}
 const decode=decoder()
 if(!process.argv.includes('--plain'))hello.wire=wireVersion
 const ws=c.socket=packed?await packed.connectLocal(index,hello):new WebSocket('ws://127.0.0.1:'+port+arenaPath,{origin})
 c.ready=false;c.open=true;c.seq=0;c.state=null;c.lastFrame=0
 c.up=queue(index,true);const down=queue(index,false)
 ws.onmessage=({data})=>down(()=>{
  if(c.socket!==ws||!c.open)return
  const raw=JSON.parse(data),m=decode(raw)
  if(raw.event==='frame'&&(cloud||ws.requiresAck))send(c,{type:'seen',round:raw.round,at:raw.time})
  if(m.event==='probe')return send(c,{type:'echo',n:m.n})
  if(m.event==='joined'){
   if(resume){check(m.id===index,'seat changed');check(m.token===c.token,'token changed')}
   c.token=m.token;c.id=m.id;code=m.code;c.ready=true
  }else if(m.event==='state'){
   c.state=m;c.self=m.players[m.id]
   if(m.phase!=='lobby'){
    check(m.id===index&&c.self?.name===c.name,'inventory assigned to wrong seat')
    check(m.players.length===capacity&&!m.players.some(p=>p.bot),'bot or missing seat')
    check(m.ammo.every(v=>Number.isInteger(v)&&v>=0)&&m.mags.every((v,i)=>v>=0&&v<=magazine(i,mask(m,i))),'invalid ammo')
    if(c.self){
     check(c.self.hp>=0&&c.self.hp<=100&&c.self.armor<=100,'health bounds')
     check(!c.dead||!c.self.hp,'respawn')
     c.dead=!c.self.hp
    }
    if(record&&m.time>=0){
     const at=performance.now()
     if(c.lastFrame&&m.phase==='play')c.gaps.push(at-c.lastFrame)
     c.lastFrame=at
     record.states++;record.stage=Math.max(m.zone.stage,record.stage)
     record.bytes+=Buffer.byteLength(data);record.plainBytes+=Buffer.byteLength(JSON.stringify(m))
     if(m.search)record.searches.add(m.id)
     if(c.self?.crouch>.84)record.ducks.add(m.id)
    }
   }
  }else if(m.event==='error'){check(false,'server '+m.reason)}
  else if(record){
   if(m.event==='inventory'&&m.result==='ok')record.changed++
   if(m.event==='grab')record.grabs[m.t]=(record.grabs[m.t]||0)+1
   if(m.event==='hit')record.hits++
   if(m.event==='shot'&&m.id===index)record.shots[m.i]++
   if(m.event==='kill'){
    if(churn){
     check(m.n===c.feed.length+1,'out of order kill for '+index)
     check(m.round===c.state?.round,'stale round for '+index)
     if(m.replay)record.replays++
    }
    c.feed.push(m.target)
    if(index===0)record.kills.push([m.source??-1,m.target,+(m.at??c.state?.time??0).toFixed(2)])
   }
   if(m.event==='reload')record.reloads++
  }
 })
 ws.onclose=()=>{if(ws===c.socket&&c.open){c.open=false;check(false,'unexpected close '+index)}}
 ws.onerror=e=>log('wsError',{index,why:e.message})
 await until(()=>ws.readyState===1,4000)
 send(c,hello)
 await until(()=>c.ready&&c.state)
}
function control(c){
 const m=c.state,p=c.self
 if(!c.ready||!p?.hp||m?.phase!=='play'||m.time<0||!c.open)return
 const loot=lootFor(m.seed),t=m.time,z=m.zone,seat=c.index,rand=c.rng
 if(p.drop){
  check(p.weapon===3&&!m.owned.some((a,i)=>a&&i!==3)&&!m.med,'nonempty landing kit')
  const jump=p.drop.stage===1&&(seat%2===1&&t>.31*seat)&&!c.jumped
  if(jump)c.jumped=true
  send(c,{type:'input',x:0,z:0,jump,yaw:p.yaw,pitch:-.4,seq:++c.seq});return
 }
 if(!c.landed){
  check(p.weapon===3&&m.ammo.every(n=>n===0)&&p.armor===50&&!m.med,'ground loadout')
  c.landed=t;c.yaw=p.yaw;record.landings.push([c.index,Math.round(t),Math.round(p.x),Math.round(p.z)])
 }
 if(t>=c.decision){
  c.decision=t+.15+.085*rand()
  const o=options(p,m,m.items,m.drops)
  const candidate=o.find(e=>e.add&&(e.l.t>=2||p.weapon>=2||e.add.gun<0)&&(!wide||seat<3||t>=5||e.l.t>=2))
  if(candidate&&!m.search&&t>c.lootAt&&!p.heal&&!p.load){
   send(c,{type:'take',i:candidate.i})
   c.gather=candidate.l.t===5?t+1.1:0;c.lootAt=t+.51
  }
  const target=m.players.filter(q=>{
   const d=distance(q,p),angle=Math.atan2(q.x-p.x,p.z-q.z)
   return q.id!==p.id&&q.hp>0&&d<Math.min(48,guns[p.weapon].range+6)&&(Math.cos(angle-p.yaw)>.09||d<13||t>348)&&visible(p,q)
  }).sort((a,b)=>distance(p,a)-distance(p,b))[0]
  if(target?.id!==c.target){c.target=target?.id;c.react=t+.49+rand()*.46}
  if(wide&&!target&&!p.load&&!p.heal&&m.bag.length&&t>c.fitAt){
   const a=attachments.find(a=>m.bag.includes(a.id)&&a.allow.includes(p.weapon)&&!(mask(m,p.weapon)&slots[a.slot]))
   if(a){send(c,{type:'fit',i:p.weapon,t:a.id});c.fitAt=t+.9}
  }
  if(!target&&p.hp<71&&(m.med||m.wraps)&&!p.heal)send(c,{type:m.med?'heal':'wrap'})
  if(!target&&m.mags[p.weapon]<guns[p.weapon].mag*.36&&m.ammo[p.weapon]&&!p.load)send(c,{type:'reload'})
  if(!m.mags[p.weapon]&&!m.ammo[p.weapon]){
   let i=[4,9,7,8,1,0,6,5,10,11,2,3].find(j=>has(m,j)&&(m.mags[j]||m.ammo[j]))
   send(c,{type:'weapon',i})
  }
  if(t>c.next||!c.route.length&&t>c.next-1.6){
   const angle=seat*Math.PI*2/capacity+Math.PI*.24*round+Math.sin(t*.059)*.34
   const rad=(t>359?.27:.61+rand()*.28)*z.next.r
   let goal={x:clamp(z.next.x+Math.cos(angle)*rad,-143,143),z:clamp(z.next.z+Math.sin(angle)*rad,-91,91),y:0}
   if(school)goal={x:clamp(goal.x,-18,18),y:z.next.y??p.y,z:-1.5}
   if(t<(school?22:63)||p.weapon===3){
    let cost=100
    for(let j=0;j<loot.length;j++){
     const l=loot[j],i=gunFor(l.t)
     if(m.items[j]!=='1'||Math.abs(l.y-p.y)>1.3||p.weapon===3&&i<0||!supplies(p.id===m.id?m:p,l))continue
     const d=distance(p,l)+(p.weapon===3&&i===2?3:0)
     if(d<cost){goal=l;cost=d}
    }
   }
   else if(!school&&t<158&&seat===round%capacity)goal=round%2?{x:-22,y:12,z:-20}:{x:39,y:-4,z:1}
   else if(!school&&t<158&&seat===(round+1)%capacity)goal={x:seat%2?51:-48,y:6,z:-54}
   if(school){
    // Respond to the same floor warnings as the HUD. Waiting in a sealed
    // classroom exercises poison ticks but never tests inter-floor fights.
    const route=floorGuide(p,z)
    if(route)goal={x:Math.sign(route.entry)*11,y:(route.goal-1)*4,z:-1.5}
    else if(t>32&&p.weapon!==3&&z.final===undefined){
     const level=levelOf(p.y)
     const floors=[0,1,2,3].filter(f=>!(z.sealed&(1<<f))&&f!==z.warning)
     const rally=floors[Math.floor((floors.length-1)/2)]
     if(rally!==undefined)goal={x:(seat%2?1:-1)*(level===rally?5:11),y:rally*4,z:-1.5}
    }
   }else if(Math.hypot(p.x-z.x,p.z-z.z)>z.r-5)goal={...z.next,y:0}
   c.route=path(p,goal);c.next=t+(t<20?2.95:5+rand()*4)
  }
  c.error=(rand()-.5)*.126;c.vertical=(rand()-.5)*.099
 }
 while(c.route.length&&distance(p,c.route[0])<.84)c.route.shift()
 const n=c.route[0]||p,q=m.players[c.target],active=q?.hp&&visible(p,q)
 const look=active?q:n,angle=Math.atan2(look.x-p.x,p.z-look.z)
 c.yaw+=clamp(Math.atan2(Math.sin(angle-c.yaw),Math.cos(angle-c.yaw)),-.119,.119)
 let pitch=active?Math.atan2(q.y+eyeHeight(q)-p.y-eyeHeight(p)-.35,Math.hypot(q.x-p.x,q.z-p.z)):0
 const searching=t<c.gather
 send(c,{type:'input',x:searching?0:n.x-p.x,z:searching?0:n.z-p.z,yaw:c.yaw+(active?c.error:0),pitch:pitch+(active?c.vertical:0),ads:!!active,
  peek:wide&&active&&t%4<1.3?(seat%2?1:-1):0,fire:!!active&&t>c.react&&Math.cos(angle-c.yaw)>.996&&t%2.47<1.25&&!searching,seq:++c.seq,
  run:!active&&!p.heal,crouch:active?t%5<1.4:t%44<1.7,jump:(t+seat)%64<.071,gather:searching})
}
const version=()=>packed?.packedBuild||createHash('sha256').update(['server.mjs','public/distribution.mjs','public/world.mjs','public/arsenal.mjs','public/loadout.mjs','public/deploy.mjs','public/support.mjs','navigation.mjs'].map(f=>readFileSync(f,'utf8')).join('\n')).digest('hex').slice(0,10)
async function shutdown(){
 // A local host can synchronously close every other link in the room.
 // Mark all planned disconnects before closing the very first endpoint.
 for(const c of seats)c.open=false
 const closing=seats.map(c=>{
  if(!c.socket||c.socket.readyState===3)return
  const done=packed?null:once(c.socket,'close').catch(()=>check(false,'close handshake failed '+c.index))
  c.socket.close()
  return done
 })
 await Promise.race([Promise.all(closing),delay(2000)])
 if(!packed)check(seats.every(c=>!c.socket||c.socket.readyState===3),'drain timeout')
 server?.kill();server=null;seats=[];code=''
}
async function boot(){
 if(!packed){
 server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:'1',
  F07_MAP:'foundry',F07_PRIVATE_HOST:'0',F07_ORIGIN:cloud?origin:'',F07_REGION:'TEST',F07_QA:'1',
  F07_ROOMS:'1',F07_DATA:mkdtempSync(join(tmpdir(),'f07-scrim-'))},stdio:['ignore','pipe','inherit'],windowsHide:true})
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server unavailable')})])
 }
 for(let i=0;i<capacity;i++)await connect(i)
 await until(()=>seats.every(c=>c.state.players.length===capacity))
}
async function reconnect(i,ms=530+round%3*260){
 const c=seats[i]
 c.ready=false;c.open=false;c.socket.close()
 await delay(ms)
 await connect(i,true);log('restore',{seat:i,ms,host:c.state.host})
}
const releaseBudget=await guard(()=>server?.kill())
try{
 let build=version()
 await boot()
 timer=setInterval(()=>seats.forEach(control),1000/30)
 for(round=1;round<=Number(count);round++){
  for(const c of seats)Object.assign(c,{dead:false,jumped:false,feed:[],landed:0,route:[],next:0,react:0,target:undefined,lootAt:0,fitAt:0,gather:0,yaw:0,decision:0,gaps:[],lastFrame:0})
  record={landings:[],replays:0,changed:0,bytes:0,plainBytes:0,states:0,grabs:{},shots:guns.map(()=>0),kills:[],hits:0,reloads:0,ducks:new Set(),searches:new Set(),stage:0}
  const host=seats[seats[0].state.host]
  const air=i=>!school&&(i+round)%3===0
  for(const c of seats)send(c,{type:'entry',air:air(c.id)})
  await until(()=>seats.every(c=>!!c.self.air===air(c.id)))
  send(host,{type:'start'})
  await until(()=>seats.every(c=>c.state.phase==='play'))
  const initial=seats[0].state
  check(initial.seed>0&&seats.every(c=>c.state.seed===initial.seed&&c.state.items===initial.items),'layout mismatch')
  check(initial.players.every(p=>!!p.drop===air(p.id)),'per-player deployment')
  log('launch',{seed:initial.seed,school,capacity,channel:packed?'simulated':cloud?'dedicated':'ws',host:host.id,build,rtt:wide?latency:[0]})
  const limit=Date.now()+matchSeconds*1000+52000
  let mark=0
  const outages=[[18,packed?1+round%3:round%4]]
  if(churn)outages.push(...(school?[[53,2,3800],[100,3,7400],[157,1,12100]]:[[79,5,3800],[159,1+(round%4),7400],[243,4,12100]]))
  while(seats[0].state.phase==='play'){
   if(Date.now()>limit)throw Error('Match timed out')
   const m=seats[0].state
   if(m.time>=mark){log('heartbeat',{t:Math.round(m.time),alive:m.players.filter(p=>p.hp).length,states:record.states,errors});mark+=45}
   if(outages.length&&m.time>outages[0][0]){
    const [,seat,ms]=outages.shift()
    await reconnect(seat,ms)
   }
   await delay(185)
  }
  await until(()=>seats.every(c=>c.state.phase==='end'))
  const m=seats[0].state
  check(m.players.filter(p=>p.hp>0).length===1,'invalid winner')
  check(seats.every(c=>c.state.winner===m.winner),'winner mismatch')
  if(churn){
   const expected=m.players.filter(p=>!p.hp).sort((a,b)=>b.place-a.place).map(p=>p.id).join(',')
   for(let c of seats)check(c.feed.join(',')===expected,'incorrect recovered feed for '+c.index)
  }
  check(record.kills.length===capacity-1,'kill count');check(record.landings.length===capacity,'landing count')
  record.delivery=seats.map(c=>{
   const sorted=c.gaps.sort((a,b)=>a-b)
   return {seat:c.id,frames:sorted.length,p95:Math.round(sorted[Math.floor(.95*sorted.length)]),max:Math.round(sorted.at(-1))}
  })
  check(m.players.every(p=>m.players.filter(q=>q.place===p.place).length===1),'ranking duplicates')
  log('match',{...record,seconds:Math.round(m.time),build,ducks:record.ducks.size,searches:record.searches.size,winner:m.winner,errors})
  record=null;send(seats[m.host],{type:'again'})
  await until(()=>seats.every(c=>c.state.phase==='lobby'))
  if(version()!==build&&round<Number(count)){await shutdown();await delay(500);build=version();await boot()}
 }
 clearInterval(timer);await shutdown()
 log('complete',{count:Number(count),errors});assert.equal(errors,0)
}catch(e){log('fatal',{message:String(e),errors});throw e}
finally{clearInterval(timer);if(seats.length||server)await shutdown();releaseBudget()}
