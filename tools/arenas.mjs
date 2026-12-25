// Real sockets against the local server and all three simulations. No human room traffic.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'
import {isSchoolCode} from '../public/arena.mjs'
import {spawnArmor,armorCap,armorUnit,suppliesKit,itemAction} from '../public/support.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {guard} from './round-guard.mjs'

const port=31000+Math.floor(Math.random()*1100)
const origin='http://127.0.0.1:'+port
const capacityTest=process.argv.includes('--capacity')
const soakTest=process.argv.includes('--soak')
const release=capacityTest||soakTest?await guard(()=>proc?.kill()):()=>{}
const proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_MAP:'foundry',F07_ORIGIN:origin,F07_ROOMS:'3',F07_QA:'1',F07_REGION:'TEST',F07_DATA:mkdtempSync(join(tmpdir(),'f07-rooms-'))},stdio:['ignore','pipe','inherit']})
const clients=[]
async function until(ok,name){
 for(let j=0;j<400;j++){if(ok())return;await delay(30)}
 throw Error('Timeout '+name)
}
async function open(school,message,reason){
 const ws=new WebSocket(origin.replace('http','ws')+(school==='train'?'/train':school?'/school':'/'),{origin})
 const c={ws,frames:0,send:m=>ws.send(JSON.stringify(m))}
 const reply=m=>{
  if(!c.delay){c.send(m);return}
  const wait=c.delay+Math.round(Math.sin(c.frames*.55)*23)
  const timeout=setTimeout(()=>{if(c.ws.readyState===1)c.send(m)},wait)
  timeout.unref()
 }
 const read=decoder()
 clients.push(c)
 ws.on('message',raw=>{
  const m=JSON.parse(raw),s=read(m)
  if(m.event==='frame'){
   const now=performance.now()
   if(c.last&&c.gaps)c.gaps.push(now-c.last)
   c.last=now
   c.frames++;reply({type:'seen',round:m.round,at:m.time})
  }
  if(s.event==='probe'){
   if(c.loops)c.loops.push(s.loop)
   reply({type:'echo',n:s.n})
  }
  c[s.event]=s
 })
 await once(ws,'open')
 c.send({wire:wireVersion,...message})
 await until(()=>c.joined||c.error,'join')
 assert.equal(c.error?.reason,reason)
 return c
}
// Real time. A local owner and guest per map play alongside authority bots.
// Artificially delay one peer's app ACK, force a reconnect during the round,
// and verify the final scoreboard for players who were spectating as well.
async function soak(school,full=false){
 const net=full?{deltas:1}:{}
 const host=await open(school,{type:'create',air:!school,...net})
 const code=host.joined.code
 let other=await open(school,{type:'join',code,air:false,...net})
 const extra=[]
 if(full){
  for(let i=2;i<(school?4:12);i++){
   const c=await open(school,{type:'join',code,air:false,...net})
   c.delay=(i-2)*48
   extra.push(c)
  }
 }
 host.gaps=[];host.loops=[];other.delay=306
 host.send({type:'start'})
 await until(()=>host.frames>20&&other.frames>20,'both watching')
 const start=performance.now()
 let seq=0,resumed=false,next=0
 while(host.state.phase!=='end'){
  const t=host.state.time
  assert(performance.now()-start<450000)
  assert.equal(host.ws.readyState,1)
  if(t>8&&!resumed){
   const token=other.joined.token
   other.ws.terminate();await delay(900)
   other=await open(school,{type:'resume',code,token,...net})
   other.delay=482
   await until(()=>other.frames>1,'midgame reconnect')
   resumed=true
  }
  if(t>=0){
   for(const c of [host,other,...extra]){
    const p=c.state.players[c.joined.id]
    if(!p?.hp)continue
    const yaw=p.yaw+.021
    c.send({type:'input',x:Math.sin(yaw),z:-Math.cos(yaw),yaw,pitch:-.1,run:t%8<3,seq:++seq})
   }
  }
  if(t>=next){console.log('LIVE',school?'School':'Foundry',Math.floor(t),'seconds',host.frames,'frames');next+=60}
  await delay(35)
 }
 await until(()=>[other,...extra].every(c=>c.state.phase==='end'),'all ended')
 if(full){
  assert(host.state.players.every(p=>!p.bot))
  assert(extra.every(c=>c.frames>20&&c.state.winner===host.state.winner))
 }
 assert(resumed)
 assert.equal(host.state.winner,other.state.winner)
 assert.equal(host.state.standings.length,school?4:12)
 assert.equal(host.state.players.filter(p=>p.hp>0).length,1)
 const pct=(lst,n)=>Math.round(lst.sort((a,b)=>a-b)[Math.floor(lst.length*n)])
 console.log('PASS 1x',school?'School':'Foundry',{seats:2+extra.length,seconds:Math.round(host.state.time),frames:host.frames,
  snapshotsPerSecond:+(host.frames/((performance.now()-start)/1000+1)).toFixed(1),
  packetGapP95:pct(host.gaps,.95),packetGapP99:pct(host.gaps,.99),loopMax:Math.max(...host.loops)})
 host.send({type:'again'})
 await until(()=>[other,...extra].every(c=>c.state.phase==='lobby'),'normal rematch')
 for(const c of [host,other,...extra])c.send({type:'leave'})
}
async function trainMatch(){
 const host=await open('train',{type:'create',target:30})
 const code=host.joined.code
 assert.match(code,/^B[0-9A-F]{5}$/)
 const guest=await open('train',{type:'join',code})
 await open('train',{type:'join',code},'full')
 await open(false,{type:'join',code},'missing')
 return async()=>{
  host.send({type:'start'})
  await until(()=>host.state.phase==='play'&&host.state.time>.05,'train opening')
  const first=host.state
  assert.equal(first.zone.duel.target,30)
  assert.equal(first.players.length,2)
  assert.equal(first.items.slice(0,24).split('1').length,13)
  // Step over the roof edge, or steer through a real loading door from
  // the coach. Both ends use the same local route with reversed signs.
  const id=first.players[1].y>2?1:0
  const player=first.players[id],s=Math.sign(player.z),seat=id?guest:host
  const route=player.y>2?[[0,49]]:[[1,40],[1,36],[0,35],[0,25],[-.34,23],[-.34,20.45],[.9,20.25],[.9,18.4],[4,18.4]]
  let seq=0
  const timer=setInterval(()=>{
   const q=seat.state.players[id]
   if(!q?.hp||!route.length)return
   const x=s*route[0][0]-q.x,z=s*route[0][1]-q.z
   const len=Math.hypot(x,z)
   if(len<.23)route.shift()
   const k=Math.max(.84,len)
   seat.send({type:'input',seq:++seq,x:x/k,z:z/k,yaw:Math.atan2(x,-z)})
  },34)
  try{await until(()=>host.state.zone.duel.pause>0,'fall and pause')}
  catch(err){console.error(route,seat.state.players[id]);throw err}
  finally{clearInterval(timer)}
  assert.equal(host.state.zone.duel.score[1-id],1)
  host.ws.terminate()
  await until(()=>guest.state.host===1&&!guest.state.players[0].online&&guest.state.zone.duel.wait>0,'pause migration')
  const pausedAt=guest.state.zone.duel.pause
  await delay(420)
  assert.equal(guest.state.zone.duel.pause,pausedAt)
  const joined=await open('train',{type:'resume',code,token:host.joined.token})
  await until(()=>joined.frames>3,'pause resume')
  assert.equal(joined.state.zone.duel.score[1-id],1)
  assert.equal(joined.state.zone.duel.wait,undefined)
  await until(()=>joined.state.zone.duel.number===2&&guest.state.zone.duel.number===2,'new deal')
  assert.notEqual(guest.state.seed,first.seed)
  assert(guest.state.players.every(q=>q.hp===100&&q.weapon===3))
  assert.equal(guest.state.zone.duel.score[1-id],1)
  // A delayed input from the previous deal cannot eclipse a fresh seq=1.
  const newRound=guest.state.round
  assert.equal(newRound,first.round+1)
  guest.send({type:'input',round:first.round,seq:8091,x:.8,fire:true})
  guest.send({type:'input',round:newRound,seq:1,x:0})
  await until(()=>guest.state.time>.3,'new round movement')
  assert.equal(guest.state.seq,1,'prior-round input masked the new deal')
  joined.send({type:'leave'})
  await until(()=>guest.state.phase==='end','train forfeit')
  assert.equal(guest.state.winner,1)
  assert.equal(guest.state.zone.duel.forfeit,0)
  guest.send({type:'again'})
  await until(()=>guest.state.phase==='lobby','train rematch')
  assert.equal(guest.state.zone.duel.target,30)
  assert.deepEqual(guest.state.zone.duel.score,[0,0])
  guest.send({type:'leave'})
  console.log('PASS rail duel 30, real '+(player.y?'roof':'coach')+' fall, pause host transfer, reconnect, score, fresh deal, forfeit, rematch')
 }
}
async function match(school){
 const n=school?4:12
 const host=await open(school,{type:'create',air:school})
 const code=host.joined.code
 assert.equal(isSchoolCode(code),school)
 const seats=[host]
 for(let k=1;k<n;k++)seats.push(await open(school,{type:'join',code,air:school}))
 await open(school,{type:'join',code},'full')
 await open(!school,{type:'join',code},'missing')
 await until(()=>seats.every(c=>c.state?.players.length===n),'roster')
 return async()=>{
  seats.at(-1).delay=482
  host.send({type:'start'})
  await until(()=>seats.every(c=>c.frames>30&&c.state.time>.14),'opening')
  for(const c of seats){
   assert.equal(c.state.players.length,n)
   assert(Array.isArray(c.state.rack)&&c.state.rack.length===2)
   assert(c.state.players.every(p=>!p.bot&&p.weapon===3&&!p.drop))
   if(school)assert.deepEqual(c.state.players.map(p=>p.y).sort((a,b)=>a-b),[0,4,8,12])
   c.send({type:'input',x:.2,seq:1})
  }
  await until(()=>seats.every(c=>c.state.seq===1),'movement')
  const high=seats.at(-1),start=high.frames
  await delay(2550)
  const rate=(high.frames-start)/2.55
  assert(rate>15,'snapshot starvation under 482ms delayed ACK')
  console.log('PASS',n,'seats with 482±23 ms delayed application ACK, frames/s',rate.toFixed(1))
  host.ws.terminate()
  const rest=seats.slice(1)
  await until(()=>rest.every(c=>c.state.host===1&&!c.state.players[0].online),'migration')
  const back=await open(school,{type:'resume',code,token:host.joined.token})
  await until(()=>back.frames>4&&rest.every(c=>c.state.players[0].online),'return')
  assert.equal(back.joined.id,0)
  for(const c of [back,...rest.slice(1)])c.send({type:'leave'})
  await until(()=>rest[0].state.phase==='end','result')
  assert.equal(rest[0].state.winner,1)
  rest[0].send({type:'again'})
  await until(()=>rest[0].state.phase==='lobby'&&rest[0].state.players.length===1,'rematch')
  const other=await open(school,{type:'join',code})
  await until(()=>other.state?.players.length===2,'same room')
  console.log('PASS',school?'School':'Foundry',n,'seats, overflow, map isolation, knife, movement, host loss, resume, result, rematch')
  rest[0].send({type:'leave'});other.send({type:'leave'})
 }
}
try{
 assert.equal(spawnArmor,2*armorUnit)
 assert.equal(armorCap,4*armorUnit)
 assert.deepEqual(suppliesKit.map(q=>q.type),['heal','wrap','plate','heavyPlate'])
 for(const key of ['fieldPlate','repair'])assert.equal(itemAction(key),undefined)
 assert.deepEqual(['plate','heavyPlate'].map(k=>itemAction(k).limit),[4,2])
 console.log('PASS 2/4 initial armor, timed light/heavy plates and medical supplies')
 await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('startup')})])
 await open(false,{type:'create',wire:wireVersion-1},'version')
 if(capacityTest){
  const mixed=process.argv.includes('--mixed')
  await Promise.all([soak(false,true),soak(false,true),soak(mixed,true)])
  console.log('PASS concurrent rooms at 1x clock',mixed?28:36,'seats')
 }else if(soakTest){
  await Promise.all([soak(true),soak(false)])
 }else{
 const matches=await Promise.all([match(false),match(true),trainMatch()])
 await open('train',{type:'create'},'busy')
 await open(true,{type:'create'},'busy')
 await open(false,{type:'create'},'busy')
 await Promise.all(matches.map(run=>run()))
 await delay(1550)
 await open(false,{type:'create'})
 await open(true,{type:'create'})
 console.log('PASS shared room capacity reclaimed')
 }
}finally{
 for(const c of clients)c.ws.terminate()
 proc.kill();release()
}
