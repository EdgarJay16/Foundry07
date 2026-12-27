// Local-only operator and premade regression. No network credentials or
// production databases; use Dev.cmd so the synthetic saves stay in dev cache.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync} from 'node:fs'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {DatabaseSync} from 'node:sqlite'
import {openStore} from '../ws/career-store.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {meleeSkins} from '../public/career-catalog.mjs'

const data=mkdtempSync(join(tmpdir(),'f07-contacts-'))
const dir=join(data,'accounts'),pass=randomBytes(14).toString('hex')
let store=openStore(dir)
const query=(id,op,input={})=>store.api({id,op,input})
const reg=(name)=>query(null,'register',{name,pass})
const makeName=(id,nickname,before=0)=>query(id,'rename',{nickname,before})
const old=reg('old_private')
assert.equal(old.profile.nickname,null)
const base=Date.now()-3600000
for(let i=0;i<32;i++)store.settle({
 series:'synthetic'+i,arena:'foundry',human:true,at:base+i*62000,
 entries:[{id:old.uid,valid:true,kills:1,deaths:0,pvpKills:1,pvpDeaths:0,aiDeaths:0,win:true}]
})
store.close()
// Mimic a pre-upgrade save. Drop only the new empty metadata of this synthetic file.
const db=new DatabaseSync(join(dir,'career.sqlite'))
db.exec('DROP TABLE identity; DROP TABLE friendship; DROP TABLE renames;')
db.close()
store=openStore(dir)
const a=old.uid,b=reg('private_b').uid,c=reg('private_c').uid,d=reg('private_d').uid
assert.equal(query(a,'login',{name:'old_private',pass}).profile.coins,1536)
for(const name of ['x','<bad>','__','\u202eRanger','123456789012345'])assert.equal(makeName(a,name).error,'nickname')
const first=makeName(a,'白帆')
assert.equal(first.profile.coins,1536);assert.equal(first.profile.nickname,'白帆')
assert.equal(makeName(b,'白帆').error,'name_taken')
const bTag=makeName(b,'Copper').profile.tag
assert.equal(makeName(c,'ＣＯＰＰＥＲ').error,'name_taken')
assert.equal(makeName(b,'Beryl',1).error,'balance')
const cTag=makeName(c,'沙砾').profile.tag,dTag=makeName(d,'远山').profile.tag
for(let i=1;i<=5;i++){
 const next='白帆'+i
 assert.equal(makeName(a,next,i).profile.coins,1536-100*i)
 assert.equal(makeName(a,next,i).profile.coins,1536-100*i)
 assert.equal(makeName(a,'Other',i).error,'stale_name')
 assert.equal(makeName(a,'copper',i+1).error,'name_taken')
}
const after=query(a,'profile').profile
assert.equal(after.history.filter(it=>it.label==='rename'&&it.coins===-100).length,5)
assert.equal(after.tag,first.profile.tag)
let coins=1036
for(const [index,[item,,,price]] of meleeSkins.entries()){
 if(price>0)assert.equal(query(a,'equip',{item}).error,'locked')
 coins-=price
 assert.equal(query(a,'buy',{item}).profile.coins,coins)
 assert.equal(query(a,'buy',{item}).profile.coins,coins)
 assert.equal(query(a,'equip',{item}).profile.melee,index)
}
assert.equal(query(a,'equip',{item:'knife'}).profile.melee,0)
assert.equal(query(a,'equip',{item:'katana'}).profile.melee,1)
assert.equal(query(a,'profile').profile.stats[0].games,32)
const extra=['芦苇','霜雪','海雾','波纹','苍岚','灰岩','长堤','星图'].map((nickname,i)=>{
 const name='private_'+String.fromCharCode(101+i)
 const uid=reg(name).uid
 const tag=makeName(uid,nickname).profile.tag
 if(i<2)for(let n=0;n<(i===0?6:4);n++)store.settle({
  series:'starter'+i+'-'+n,arena:'school',human:true,at:base+n*65000,
  entries:[{id:uid,valid:true,kills:2,deaths:0,pvpKills:2,pvpDeaths:0,aiDeaths:0,win:true}]
 })
 return {tag,name}
})
store.close()
console.log('PASS v1 upgrade, private login, first name, repeated renames, stale tabs, immutable friend tag, all melee outfits')
const port=27100+Math.floor(Math.random()*1500),baseUrl='http://127.0.0.1:'+port
const clients=[]
let proc
const run=async()=>{
 proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,HOST:'127.0.0.1',PORT:String(port),
  F07_ORIGIN:baseUrl,F07_DATA:data,F07_QA:'1',F07_REGION:'TEST',F07_ROOMS:'4',F07_PRIVATE_HOST:'0'},stdio:['ignore','pipe','inherit']})
 await once(proc.stdout,'data')
}
const stop=async()=>{
 for(const ws of clients.splice(0))ws.terminate()
 const ended=once(proc,'exit')
 proc.kill()
 await ended
}
const call=async(cookie,op,more={})=>{
 const res=await fetch(baseUrl+'/api/career',{method:'POST',headers:{'Content-Type':'application/json',Origin:baseUrl,cookie},
  body:JSON.stringify({op,...more}),signal:AbortSignal.timeout(9000)})
 const body=await res.json()
 return {...body,cookie:res.headers.get('set-cookie')?.split(';')[0],status:res.status}
}
const auth=async name=>(await call('','login',{name,pass})).cookie
const social=async(cookie,op='social',target)=>{
 const resp=await call(cookie,op,typeof target==='object'?target:{target})
 assert.equal(resp.status,200,op+' '+resp.error)
 assert(resp.social,op)
 assert(!/private_|old_private|recovery|digest|sender|username|"id":/.test(JSON.stringify(resp.social)))
 return resp.social
}
const until=async(test,label)=>{
 for(let i=0;i<280;i++){
  const ok=await test()
  if(ok)return ok
  await wait(20)
 }
 throw Error(label)
}
function connect(cookie,path,packet){
 const ws=new WebSocket(baseUrl.replace('http','ws')+path,{headers:{origin:baseUrl,cookie}}),read=decoder()
 ws.sendCmd=data=>ws.send(JSON.stringify(data))
 ws.events=[]
 ws.on('open',()=>ws.sendCmd({...packet,wire:wireVersion,deltas:1}))
 ws.on('message',raw=>{
  const m=read(JSON.parse(raw))
  if(m.event==='state'){
   ws.state=m
   if(m.phase==='play')ws.sendCmd({type:'seen',at:m.time,round:m.round})
  }else if(m.event==='probe')ws.sendCmd({type:'echo',n:m.n})
  else ws.events.push(m)
 })
 ws.event=type=>until(()=>ws.events.find(m=>m.event===type),type+'/ '+ws.events.map(e=>e.event))
 clients.push(ws)
 return ws
}
async function leave(ws){
 if(ws.readyState===1){const done=once(ws,'close');ws.sendCmd({type:'leave'});await done}
}
async function loseConnection(ws){
 const done=once(ws,'close')
 ws.terminate()
 await done
 await wait(300)
}
async function raceAndRevoke(cd){
 const [{tag:e},{tag:f}]=extra
 const x=await auth('private_e'),other=await auth('private_e'),y=await auth('private_f'),alt=await auth('private_f')
 const crossed=await Promise.all([call(x,'friendAdd',{target:'霜雪'}),call(y,'friendAdd',{target:'芦苇'})])
 assert.equal(crossed.filter(row=>row.error==='pending_in').length,1)
 const [receiver,target]=crossed[0].error?[x,f]:[y,e]
 const replies=await Promise.all([1,2].map(()=>call(receiver,'friendAccept',{target})))
 assert.equal(replies.filter(row=>row.error==='stale_friend').length,1)
 assert.equal((await social(y)).friends.length,1)
 const sameItem=await Promise.all([x,other].map(s=>call(s,'buy',{item:'pan',price:0})))
 assert(sameItem.every(r=>r.profile.coins===108))
 const rename=await Promise.all([x,other].map(s=>call(s,'rename',{nickname:'折苇',before:1})))
 assert(rename.every(r=>r.profile.coins===8&&r.profile.revision===2))
 const profile=(await call(x,'profile')).profile
 assert.equal(profile.history.filter(h=>h.coins<0).length,2)
 assert.equal(profile.owned.filter(item=>item==='pan').length,1)
 const mixed=await Promise.all([call(y,'buy',{item:'pan'}),call(alt,'rename',{nickname:'新雪',before:1})])
 assert.equal(mixed.filter(r=>r.error==='balance').length,1)
 assert.equal(mixed.filter(r=>r.profile).length,1)
 const final=(await call(y,'profile')).profile
 assert.equal(final.coins,final.nickname==='新雪'?92:12)
 assert.equal((await call(other,'equip',{item:'hammer'})).error,'locked')
 const inbox=await social(other)
 const waitForOut=call(other,'social',{since:inbox.stamp})
 await wait(90)
 assert.equal((await call(x,'revoke')).status,200)
 assert.equal((await waitForOut).signedOut,true)
 assert.equal((await call(other,'profile')).profile,null)
 await call(x,'logout')
 const offline=(await social(y)).friends[0]
 assert.equal(offline.status,'offline')
 assert.equal(offline.nickname,'折苇')
 const restored=await auth('private_e')
 assert.equal((await call(restored,'profile')).profile.nickname,'折苇')
 await social(restored,'friendAdd','#'+dTag)
 await social(cd,'friendAccept',e)
 await social(restored,'partyInvite',f)
 await social(y,'partyAccept',{ticket:(await social(y)).invites[0].ticket})
 await social(restored,'partyInvite',dTag)
 const ticket=(await social(cd)).invites[0].ticket
 await social(restored,'partyPromote',f)
 assert.equal((await call(cd,'partyAccept',{ticket})).error,'late')
 assert.equal((await call(restored,'partyDismiss')).error,'leader')
 assert.equal((await social(y,'partyDismiss')).party,null)
 assert.equal((await social(restored)).party,null)
 await social(cd,'partyInvite',e)
 assert.equal((await social(restored,'partyDecline',{ticket:(await social(restored)).invites[0].ticket})).invites.length,0)
 assert.equal((await call(cd,'partyInvite',{target:e})).error,'quiet_invite')
 console.log('PASS simultaneous cross-requests, duplicate and competing wallet operations, revoked session, offline rename, leadership transfer and dismissal')
}
// Optional real-time soak. The local social test owns all twelve synthetic
// identities. No game hooks, time scaling or access to a deployed endpoint.
async function playRoster(host,members,cookies,code){
 const {guard}=await import('./round-guard.mjs')
 const done=await guard(()=>proc.kill())
 try{
  const {path}=await import('../navigation.mjs')
  const {lootFor}=await import('../public/distribution.mjs')
  const {options}=await import('../public/arsenal.mjs')
  const {gunFor}=await import('../public/loadout.mjs')
  const {distance,eyeHeight,visible}=await import('../public/world.mjs')
  const {estimateReward}=await import('../public/career-catalog.mjs')
  const get=async cookie=>{
   const {profile:p}=await call(cookie,'profile')
   return {...p.stats.find(s=>s.arena==='foundry'),coins:p.coins,xp:p.xp,nickname:p.nickname}
  }
  const before=await Promise.all(cookies.map(get))
  const roster=[host,...members].map((ws,i)=>({ws,seq:0,route:[],at:0,take:0,cookie:cookies[i]}))
  const players=()=>roster.map(c=>c.ws.state)
  const start=Date.now()
  let resumed=0,inputs=0,phase=0
  const tick=c=>{
   let {ws,route}=c
   const s=ws.state,t=s.time,p=s.players[s.id]
   assert.equal(p.name,before[c.index].nickname)
   if(!p.hp||t<0||s.phase!=='play')return
   if(t>c.take){
    const take=options(p,s,s.items,s.drops).find(o=>o.add&&(p.weapon===3||gunFor(o.l.t)<0))
    if(take)ws.sendCmd({type:'take',i:take.i})
    c.take=t+.43
   }
   const enemy=s.players.filter(e=>e.hp&&e.id!==s.id&&distance(p,e)<45&&visible(p,e)).sort((a,b)=>distance(p,a)-distance(p,b))[0]
   if(t>=c.at){
    const gear=p.weapon===3&&t<38?lootFor(s.seed).map((l,i)=>s.items[i]==='1'&&gunFor(l.t)>=0?l:null).filter(Boolean).sort((a,b)=>distance(a,p)-distance(b,p))[0]:null
    const to=gear||enemy||{...s.zone.next,y:0}
    route=c.route=path(p,to)
    c.at=t+(enemy ? .75 : 2.7)
   }
   while(route.length&&distance(p,route[0])<.8)route.shift()
   const n=route[0]||enemy||{...s.zone.next,y:0}
   const q=enemy||n,yaw=Math.atan2(q.x-p.x,p.z-q.z)
   const pitch=enemy?Math.atan2(q.y+eyeHeight(q)-p.y-eyeHeight(p)-.28,Math.hypot(q.x-p.x,q.z-p.z)):0
   const fire=t>9&&!!enemy&&t%1.85<1.2
   if(!s.mags[p.weapon]&&s.ammo[p.weapon]&&!p.load&&t>c.reload){
    ws.sendCmd({type:'reload'});c.reload=t+1
   }
   ws.sendCmd({type:'input',x:n.x-p.x,z:n.z-p.z,yaw,pitch,run:!enemy,ads:!!enemy,fire,seq:++c.seq})
   inputs++
  }
  roster.forEach((c,i)=>Object.assign(c,{index:i,reload:0}))
  while(host.state.phase==='play'){
   assert(Date.now()-start<455000,'party did not finish in time')
   const t=host.state.time
   if(t>8&&!resumed){
    const c=roster.at(-1),seat=c.ws.state.id,{token}=await c.ws.event('joined')
    await loseConnection(c.ws)
    c.ws=members[members.length-1]=connect(c.cookie,'/',{type:'resume',code,token})
    assert.equal((await c.ws.event('joined')).id,seat)
    await until(()=>c.ws.state?.phase==='play','connected party member')
    resumed++
   }
   if(t>=phase){console.log('Party',phase,'s',host.state.players.filter(p=>p.hp).length,'alive');phase+=40}
   for(const c of roster)tick(c)
   await wait(50)
  }
  assert.equal(resumed,1)
  await until(()=>players().every(s=>s.phase==='end'),'shared result')
  const w=host.state.winner
  assert(w>=0&&w<12&&players().every(s=>s.winner===w))
  await Promise.all(roster.map(c=>c.ws.event('awarded')))
  const after=await Promise.all(cookies.map(get))
  let wins=0,kills=0
  for(const {ws,index:i} of roster){
   const a=after[i],b=before[i],s=ws.state,p=s.players[s.id]
   const diff=k=>(a[k]||0)-(b[k]||0)
   const won=s.id===w
   assert.equal(diff('games'),1)
   assert.equal(diff('wins'),Number(won))
   assert.equal(diff('kills'),p.kills)
   assert.equal(diff('pvpKills'),p.kills)
   const earned=estimateReward(true,true,won,{arena:'foundry',kills:p.kills,survival:s.standings.find(e=>e.id===s.id).survival})
   assert.equal(diff('coins'),earned.coins)
   assert.equal(diff('xp'),earned.xp)
   assert.equal(ws.events.filter(e=>e.event==='awarded').length,1)
   wins+=diff('wins');kills+=diff('kills')
  }
  assert.equal(wins,1)
  host.sendCmd({type:'again'})
  await until(()=>players().every(s=>s.phase==='lobby'&&s.players.length===12),'return all members to lobby')
  assert.equal((await social(cookies[0])).party.members.length,12)
  console.log('PASS twelve independent wallets and records, one winner, rematch',{inputs,resumed,wins,kills})
 }finally{done()}
}
async function fullRoster(){
 const ca=await auth('old_private'),aTag=first.profile.tag
 const others=await Promise.all([{tag:bTag,name:'private_b'},{tag:cTag,name:'private_c'},{tag:dTag,name:'private_d'},...extra].map(async peer=>({
  ...peer,cookie:await auth(peer.name)
 })))
 const existing=await social(ca)
 for(const {tag,cookie} of others){
  if(!existing.friends.some(f=>f.tag===tag)){
   await social(cookie,'friendAdd','#'+aTag)
   await social(ca,'friendAccept',tag)
  }
  await social(ca,'partyInvite',tag)
  await social(cookie,'partyAccept',{ticket:(await social(cookie)).invites[0].ticket})
 }
 assert.equal((await social(ca)).party.members.length,12)
 assert.equal((await connect(ca,'/school',{type:'create'}).event('error')).reason,'party_capacity')
 const host=connect(ca,'/',{type:'create'})
 const {code}=await host.event('joined')
 await until(()=>host.state?.waiting===11,'all eleven seats held')
 const guest=connect('','/',{type:'join',code,party:{leader:aTag},account:1,melee:2})
 assert.equal((await guest.event('error')).reason,'reserved')
 const members=await Promise.all(others.map(async({cookie})=>{
  const travel=(await social(cookie)).party.travel
  assert.equal(travel.code,code)
  const ws=connect(cookie,'/',{type:'join',code})
  await ws.event('joined')
  return ws
 }))
 await until(()=>host.state.players.length===12&&!host.state.waiting,'all twelve players present')
 host.sendCmd({type:'start'})
 await until(()=>[host,...members].every(ws=>ws.state?.phase==='play'),'twelve-player concurrent launch')
 assert.equal(new Set(host.state.players.map(p=>p.name)).size,12)
 assert(host.state.players.every(p=>!p.bot))
 if(process.argv.includes('--play'))await playRoster(host,members,[ca,...others.map(o=>o.cookie)],code)
 await Promise.all([...members,host].map(leave))
 console.log('PASS eleven reservations, twelve authenticated clients in a full Foundry lobby and live free-for-all')
}
await run()
try{
 let ca=await auth('old_private'),cb=await auth('private_b'),cc=await auth('private_c'),cd=await auth('private_d')
 const aTag=first.profile.tag
 assert.equal((await call('','social')).status,401)
 assert.equal((await call(ca,'directory')).status,400)
 assert.equal((await call(ca,'friendAdd',{target:'private_b'})).error,'no_friend')
 assert.equal((await call(ca,'friendAdd',{target:'白帆5'})).error,'self')
 const seen=(await social(cb)).stamp
 const pending=social(cb,'social',{since:seen})
 await wait(80)
 assert.equal((await social(ca,'friendAdd','Copper')).sent[0].tag,bTag)
 assert.equal((await pending).received[0].tag,aTag)
 assert.equal((await call(ca,'friendAccept',{target:bTag})).error,'stale_friend')
 assert.equal((await call(ca,'partyInvite',{target:bTag})).error,'stale_friend')
 assert.equal((await social(cb,'friendAccept',aTag)).friends[0].status,'online')
 await social(ca,'friendAdd','#'+cTag)
 await social(cc,'friendAccept',aTag)
 await social(cd,'friendAdd','白帆5')
 assert.equal((await social(ca,'friendReject',dTag)).received.length,0)
 assert.equal((await call(cd,'friendAdd',{target:'白帆5'})).error,'quiet')
 await social(ca,'friendAdd','远山')
 await social(ca,'friendCancel',dTag)
 await stop();await run()
 ca=await auth('old_private')
 const offline=await social(ca)
 assert.equal(offline.friends.length,2)
 assert(offline.friends.every(f=>f.status==='offline'))
 cb=await auth('private_b');cc=await auth('private_c');cd=await auth('private_d')
 const [n1,n2]=await Promise.all(['白帆6','白帆7'].map(nickname=>call(ca,'rename',{nickname,before:6})))
 const updated=n1.profile??n2.profile
 assert.equal(n1.error??n2.error,'stale_name')
 assert.equal(updated.coins,coins-100)
 assert.equal((await social(cb)).friends[0].nickname,updated.nickname)
 await raceAndRevoke(cd)
 console.log('PASS access checks, contact requests, refusal cooldown, realtime inbox, reboot persistence, concurrent naming')
 await social(ca,'partyInvite',bTag)
 const inviter=(await social(cb)).invites[0]
 assert.equal((await call(cd,'partyAccept',{ticket:inviter.ticket})).error,'late')
 assert.equal((await social(cb,'partyAccept',{ticket:inviter.ticket})).party.members.length,2)
 assert.equal((await call(cb,'partyAccept',{ticket:inviter.ticket})).error,'late')
 assert.equal((await call(cb,'partyKick',{target:aTag})).error,'leader')
 assert.equal((await connect(cb,'/',{type:'create'}).event('error')).reason,'party_leader')
 await social(ca,'partyInvite',cTag)
 await social(cc,'partyAccept',{ticket:(await social(cc)).invites[0].ticket})
 assert.equal((await connect(ca,'/train',{type:'create'}).event('error')).reason,'party_capacity')
 await social(ca,'partyKick',cTag)
 assert.equal((await social(cc)).party,null)
 for(const path of ['/','/school','/train']){
  let host=connect(ca,path,{type:'create',name:'FORGED',melee:3})
  const joined=await host.event('joined')
  const code=joined.code
  await until(()=>host.state?.waiting===1,'reserved party seat')
  const next=await social(cb)
  assert.equal(next.party.travel.code,code)
  assert(!JSON.stringify(await social(cc)).includes(code))
  assert.equal((await connect(ca,'/',{type:'create'}).event('error')).reason,'party_busy')
  if(path==='/train'){
   await loseConnection(host)
   const resume={type:'resume',code,token:joined.token}
   assert.equal((await connect(cd,path,resume).event('error')).reason,'expired')
   assert.equal((await connect(cd,path,{type:'join',code}).event('error')).reason,'reserved')
   host=connect(ca,path,resume)
   assert.equal((await host.event('joined')).id,0)
   await until(()=>host.state?.waiting===1,'captain reconnect retains reservation')
   assert.equal((await social(cb)).party.travel.code,code)
  }
  host.sendCmd({type:'start'})
  assert.equal((await host.event('error')).reason,'party_wait')
  if(path==='/train')assert.equal((await connect(cd,path,{type:'join',code}).event('error')).reason,'reserved')
  let buddy=connect(cb,path,{type:'join',code,name:'OTHER',melee:1})
  const ticket=await buddy.event('joined')
  await until(()=>host.state?.players.length===2&&!host.state.waiting,'party at gate')
  assert.equal(host.state.players[0].name,updated.nickname)
  assert.equal(host.state.players[0].melee,1)
  assert.equal(host.state.players[1].name,'Copper')
  assert.equal(host.state.players[1].melee,0)
  for(const player of host.state.players)assert(!('account' in player||'tag' in player||'party' in player))
  assert(!(await social(cb)).party.travel)
  host.sendCmd({type:'start'})
  await until(()=>buddy.state?.phase==='play','joined game')
  assert.equal(buddy.state.players[0].melee,1)
  assert.equal(buddy.state.players[1].melee,0)
  if(path==='/school'){
   await loseConnection(buddy)
   const resume={type:'resume',token:ticket.token,code,melee:3,name:'FORGED'}
   assert.equal((await connect(cd,path,resume).event('error')).reason,'expired')
   buddy=connect(cb,path,resume)
   assert.equal((await buddy.event('joined')).id,1)
   await until(()=>buddy.state?.phase==='play','mid-match rejoin')
   assert.equal(buddy.state.players[1].name,'Copper')
   assert.equal(buddy.state.players[1].melee,0)
  }
  await leave(buddy)
  if(path==='/train'){
   await until(()=>host.state.phase==='end','train result')
   assert.equal(host.state.winner,0)
   await host.event('awarded')
  }
  await leave(host)
  await wait(180)
 }
 const journal=(await call(ca,'profile')).profile
 assert(journal.stats.find(x=>x.arena==='train'&&x.wins===1))
 assert.equal((await call(cb,'profile')).profile.stats.find(x=>x.arena==='train').wins,0)
 await social(ca,'partyPromote',bTag)
 assert.equal((await social(ca)).party.leader,bTag)
 const gate=connect(cb,'/school',{type:'create'})
 await gate.event('joined');await until(()=>gate.state?.waiting===1,'repeat gate')
 await social(ca,'partyLeave')
 await until(()=>!gate.state.waiting,'reservation released')
 await leave(gate)
 await social(cb,'friendRemove',aTag)
 assert.equal((await social(cb)).friends.length,0)
 console.log('PASS three live arenas, authenticated operator names and melee, invitation binding, reservations, leader controls, separate battle royale results')
 await stop();await run()
 await fullRoster()
}finally{await stop()}
