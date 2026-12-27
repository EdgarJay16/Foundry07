// Synthetic accounts only. A fresh temporary store is allocated per test run.
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,copyFileSync,existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {openStore} from '../ws/career-store.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {recordDeath,beginSeries,finishSeries,recordActivity} from '../ws/career.mjs'
import {badges,goods,levelAt,threshold,estimateReward} from '../public/career-catalog.mjs'
import {normalizeLook} from '../public/outfit.mjs'

const pay=(arena,survival,kills,won=false,target)=>estimateReward(true,true,won,{arena,survival,kills,target}).coins
assert.equal(pay('foundry',9,0),12)
assert.equal(pay('foundry',10,0),13)
assert.equal(pay('foundry',10,1),18)
assert.equal(pay('foundry',420,11,true),119)
assert.equal(pay('school',8,1),18)
assert.equal(pay('school',999,9,true),69)
assert.deepEqual(estimateReward(false,true,true,{arena:'train',target:30}),{xp:0,coins:0})
for(const human of [true,false]){
 const grant=(late,valid=true,arena='tide')=>estimateReward(valid,human,true,{arena,survival:920,kills:10,late})
 const base=grant(0)
 for(const n of [2,4,6,8,10,12])assert.deepEqual(grant(n),{coins:base.coins+n,xp:base.xp+2.5*n})
 for(const n of [undefined,1,-2,14,'2',Infinity,null])assert.deepEqual(grant(n),base)
 assert.deepEqual(grant(12,false),{coins:0,xp:0})
 assert.deepEqual(grant(12,true,'relay'),grant(0,true,'relay'))
}
for(const [target,amount] of [[1,12],[10,84],[30,210]]){
 assert.equal(pay('train',5,0,false,target),amount)
 assert.equal(pay('train',555,30,true,target),amount)
 const p={id:0,account:1,hp:100,ws:true},q={id:1,account:2,hp:100}
 const duel={players:[p,q],winner:0,target,forfeit:1}
 beginSeries(duel)
 for(const actor of duel.players){actor.ws=true;recordActivity(duel,actor,{x:1,z:0},8)}
 q.ws=null
 finishSeries(duel,'train',{settle:({entries})=>{
  assert.equal(entries[0].target,1)
  assert(!entries[1].valid)
 }})
}

const directory=mkdtempSync(join(tmpdir(),'f07-career-'))
const pass=randomBytes(18).toString('hex')
{
 const file=join(directory,'finale')
 const a={id:0,account:1,place:1,ws:true,survival:600,late:12}
 const b={id:1,account:2,place:1,ws:true,survival:600,late:0}
 const series={players:[a,b],winner:0}
 const db=openStore(file)
 for(const [id,name] of [[1,'red'],[2,'blue']])assert.equal(db.api({op:'register',input:{name,pass}}).uid,id)
 for(const abandoned of [false,true]){
  beginSeries(series)
  for(const actor of [a,b])recordActivity(series,actor,{x:1,z:0},10)
  finishSeries(series,'tide',{settle:m=>{
   const rows=db.settle(m)
   assert.deepEqual(db.settle(m),[])
   if(abandoned)assert(rows.every(r=>!r.coins&&!r.xp))
   else{
    assert.equal(rows[0].coins-rows[1].coins,12)
    assert.equal(rows[0].xp-rows[1].xp,30)
   }
  }},abandoned)
 }
 db.close()
}
const local=join(directory,'unit')
let store=openStore(local)
const api=(op,input={},id=1)=>store.api({op,input,id})
assert.equal(api('register',{name:'<bad>',pass}).error,'name')
assert.equal(api('register',{name:'Echo',pass:'1234'}).error,'weak')
assert.equal(api('register',{name:'Echo',pass}).uid,1)
assert.equal(api('register',{name:'ECHO',pass}).error,'taken')
assert.equal(api('register',{name:'第二号',pass}).uid,2)
assert.equal(api('buy',{item:'mist'}).error,'balance')
assert.equal(api('badge',{index:5}).error,'locked')
assert.equal(api('equip',{item:'dusk'}).error,'locked')
for(const item of goods)if(item[4])assert.equal(normalizeLook(item[4]+'00444'),item[4]+'00444')
for(const [lv] of badges)assert.equal(levelAt(threshold(lv)),lv)
const alice={id:0,account:1,ws:true,survival:160},bob={id:1,account:2,ws:true},bot={bot:true,id:2}
const room={players:[alice,bob,bot],winner:0}
let match
const capture={settle:m=>{match=m}}
for(let n=0;n<6;n++){
 beginSeries(room)
 for(const p of [alice,bob])recordActivity(room,p,{x:1,z:0},8)
 recordDeath(room,bob,alice);recordDeath(room,bot,alice)
 if(n===0)recordDeath(room,alice,bot)
 finishSeries(room,'foundry',capture)
 match.at-=60000*(6-n)
 assert.equal(store.settle(match)[0].coins,48)
 assert.deepEqual(store.settle(match),[])
}
assert.equal(api('profile').profile.coins,288)
assert.equal(api('profile').profile.stats[0].kills,12)
assert.equal(api('profile').profile.stats[0].pvpKills,6)
assert.equal(api('profile').profile.stats[0].aiDeaths,1)
assert.equal(api('buy',{item:'mist'}).profile.coins,48)
assert.equal(api('buy',{item:'mist'}).profile.coins,48)
assert.equal(api('equip',{item:'mist'}).profile.look.slice(0,5),goods[0][4])
assert.equal(api('badge',{index:1}).profile.badge,1)
assert.equal(api('look',{look:'0210100444',before:'1111100444'}).error,'stale')
const guest={id:1,ws:true}
room.players=[alice,guest,bot]
for(const playing of [false,true]){
 beginSeries(room)
 recordActivity(room,alice,{x:1,z:0},7)
 recordActivity(room,guest,{x:playing?1:0,z:0},7)
 recordDeath(room,bot,alice)
 finishSeries(room,'foundry',capture)
 assert.equal(match.human,playing)
 assert.deepEqual(match.entries.map(e=>e.id),[1])
}
room.players=[alice,bot]
alice.survival=240
beginSeries(room)
recordActivity(room,alice,{x:1,z:0},7)
recordDeath(room,alice,bot)
room.winner=2
finishSeries(room,'school',capture)
assert.deepEqual(store.settle(match),[{id:1,xp:35,coins:14}])
await store.checkpoint();store.close()
assert(existsSync(join(local,'career.backup.sqlite')))
const restore=mkdtempSync(join(directory,'restore-'))
copyFileSync(join(local,'career.backup.sqlite'),join(restore,'career.sqlite'))
const pending=new DatabaseSync(join(restore,'career.sqlite'))
// Simulate a restart after recording intent but before crediting a result.
const missed={...match,series:'synthetic',at:Date.now()}
pending.prepare('INSERT INTO inbox VALUES(?,?)').run(missed.series,JSON.stringify(missed))
pending.exec('DROP TABLE login_sessions; DROP TABLE player_settings')
pending.close()
store=openStore(restore)
const original=new DatabaseSync(join(restore,'career.before-settings.sqlite'),{readOnly:true})
assert.equal(original.prepare('SELECT coins FROM operators WHERE id=1').get().coins,62)
assert.equal(original.prepare('SELECT count(*) AS n FROM inbox').get().n,1)
original.close()
assert.equal(api('login',{name:'echo',pass}).profile.coins,76)
assert.deepEqual(store.settle(missed),[])
// Crediting an actual series exercises the full path from counters to both wallets.
const duel={players:[alice,bob],winner:0,forfeit:null}
let elapsed=0,paid=0
for(const [target,coins] of [[1,12],[10,84],[30,210]]){
 duel.target=target
 beginSeries(duel)
 for(const p of duel.players)recordActivity(duel,p,{x:1,z:0},9)
 for(let i=0;i<target;i++)recordDeath(duel,bob,alice)
 finishSeries(duel,'train',capture)
 match.at=Date.now()+(++elapsed)*61000
 const rewards=store.settle(match)
 assert.deepEqual(rewards.map(r=>r.coins),[coins,coins])
 assert.deepEqual(store.settle(match),[])
 paid+=coins
 assert.equal(api('profile').profile.coins,76+paid)
}
store.close()
store=openStore(local)
assert.equal(api('login',{name:'echo',pass}).profile.coins,62)
store.close()
const port=22000+Math.floor(Math.random()*5000)
const base='http://127.0.0.1:'+port
const proc=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,F07_ORIGIN:'',F07_DATA:directory,HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:'5'},stdio:['ignore','pipe','inherit']})
const sockets=[]
const timeout=setTimeout(()=>{proc.kill();console.error('Career test timed out');process.exit(1)},24000)
try{
 await once(proc.stdout,'data')
 const call=async(op,input={},cookie='',origin=base)=>{
  const res=await fetch(base+'/api/career',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({op,...input})})
  return {...await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0],status:res.status}
 }
 assert.equal((await call('register',{name:'fox',pass},'','https://other.invalid')).status,403)
 const a=await call('register',{name:'fox',pass}),b=await call('register',{name:'lynx',pass})
 assert(a.cookie&&b.cookie&&a.code)
 assert.equal((await call('buy',{item:'mist',coins:500},a.cookie)).error,'balance')
 assert.equal((await call('settle',{coins:500},a.cookie)).status,400)
 const second=await call('login',{name:'fox',pass})
 assert.equal((await call('look',{look:'3021111563',before:a.profile.look},second.cookie)).profile.look,'3021111563')
 assert.equal((await call('profile',{},a.cookie)).profile.look,'3021111563')
 assert.equal((await call('look',{look:'4133222376',before:a.profile.look},a.cookie)).error,'stale')
 assert(!Object.keys(a.profile).some(k=>['salt','digest','recovery','id'].includes(k)))
 assert.equal((await call('revoke',{},a.cookie)).status,200)
 assert.equal((await call('profile',{},second.cookie)).profile,null)
 function connect(path,cookie,message){
  const ws=new WebSocket(base.replace('http','ws')+path,{headers:{origin:base,cookie}})
  sockets.push(ws);ws.queue=[]
  ws.on('message',s=>{const m=JSON.parse(s);if(m.event!=='state')ws.queue.push(m)})
  ws.on('open',()=>ws.send(JSON.stringify(message)))
  return ws
 }
 const until=async(ws,event)=>{
  for(let i=0;i<240;i++){const m=ws.queue.find(m=>m.event===event);if(m)return m;await wait(15)}
  throw Error('Missing '+event+' / '+ws.queue.map(m=>m.event).join(','))
 }
 for(const path of ['/','/school','/train']){
  const host=connect(path,a.cookie,{type:'create'})
  const {code}=await until(host,'joined')
  const dup=connect(path,a.cookie,{type:'join',code})
  assert.equal((await until(dup,'error')).reason,'duplicate');dup.close()
  const other=connect(path,b.cookie,{type:'join',code})
  await until(other,'joined')
  host.send(JSON.stringify({type:'start'}))
  await until(host,'start')
  await wait(110)
  other.send(JSON.stringify({type:'leave'}))
  if(path==='/train')await until(host,'awarded')
  else host.send(JSON.stringify({type:'leave'}))
  await wait(140)
 }
 const profile=(await call('profile',{},a.cookie)).profile
 assert.equal(profile.stats.length,3)
 assert.equal(profile.stats.find(x=>x.arena==='train').wins,1)
 const changed=randomBytes(12).toString('hex')
 const reset=await call('recover',{name:'fox',pass:changed,code:a.code})
 assert(reset.code&&reset.code!==a.code)
 assert.equal((await call('profile',{},a.cookie)).profile,null)
 assert.equal((await call('recover',{name:'fox',pass,code:a.code})).error,'invalid')
 assert.equal((await call('login',{name:'fox',pass:changed})).profile.stats.length,3)
 console.log('Career OK: three real map sockets, duplicate accounts, credentials, recovery, revocation, wallet, backup, replay-safe settlements')
}finally{
 clearTimeout(timeout)
 for(const ws of sockets)ws.terminate()
 proc.kill()
}
