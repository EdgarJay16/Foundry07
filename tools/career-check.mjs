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
import {badges,goods,levelAt,threshold} from '../public/career-catalog.mjs'
import {normalizeLook} from '../public/outfit.mjs'

const directory=mkdtempSync(join(tmpdir(),'f07-career-'))
const pass=randomBytes(18).toString('hex')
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
const alice={id:0,account:1,ws:true},bob={id:1,account:2,ws:true},bot={bot:true,id:2}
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
pending.close()
store=openStore(restore)
assert.equal(api('login',{name:'echo',pass}).profile.coins,76)
assert.deepEqual(store.settle(missed),[])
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
