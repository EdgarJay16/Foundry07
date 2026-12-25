// Read what a single browser seat actually receives about the other players.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFileSync,appendFileSync} from 'node:fs'
import assert from 'node:assert/strict'
if(process.argv.includes('--school'))process.env.F07_MAP='school'
const {arenaPath,capacity,school}=await import('../public/arena.mjs')
const {attachments,magazine}=await import('../public/loadout.mjs')
const {guns}=await import('../public/world.mjs')
const speed=process.argv.includes('--fast')?12:1
const [label='tactics',runs='3']=process.argv.slice(2).filter(v=>!v.startsWith('--'))
const count=Number(runs)
assert(Number.isSafeInteger(count)&&count>0)
assert.match(label,/^[a-zA-Z0-9_-]+$/)
const file='review/polish/'+label+'.jsonl'
writeFileSync(file,'',{flag:'wx'})
const port=18310+Math.floor(Math.random()*415)
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),F07_TEST_SPEED:String(speed),F07_MAP:'foundry',F07_ORIGIN:'',F07_PRIVATE_HOST:'0'},stdio:['ignore','pipe','inherit'],windowsHide:true})
const log=data=>{let s=JSON.stringify({...data,at:new Date().toISOString()});appendFileSync(file,s+'\n');console.log(s)}
let ws
try{
 await once(server.stdout,'data')
 ws=new WebSocket('ws://127.0.0.1:'+port+arenaPath)
 const send=o=>ws.send(JSON.stringify(o))
 let round=0,done=false,active=false,deadline,attack,kills,geared,leaned,plates,damaged,used,body
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.event==='probe')send({type:'echo',n:m.n})
  if(m.event==='shot'){
   attack[m.i]++
   if(m.body)body[m.i]++
  }
  if(m.event==='kill')kills++
  if(m.event!=='state')return
  if(m.phase==='lobby'&&!active){
   attack=guns.map(()=>0);body=guns.map(()=>0);kills=0
   geared=new Set();leaned=new Set();plates=new Set();damaged=new Set();used=new Set()
   round++;active=true;deadline=Date.now()+465000
   send({type:'start'})
  }
  if(m.phase==='play')for(let q of m.players){
   if(!q.bot)continue
   if(q.bits)geared.add(q.id)
   if(q.hp<100)damaged.add(q.id)
   if(Math.abs(q.peek)>.35)leaned.add(q.id)
   if(q.armor>50)plates.add(q.id)
   if(q.rounds!==undefined)assert(q.rounds>=0&&q.rounds<=magazine(q.weapon,q.bits))
   if(q.hp&&q.weapon!==3)used.add(guns[q.weapon].name)
   for(let a of attachments)if(q.bits&a.bit)assert(a.allow.includes(q.weapon))
  }
  if(m.phase==='end'&&active){
   log({round,school,speed,seconds:Math.floor(m.time),winner:m.winner,kills,attack,body,geared:geared.size,leaned:leaned.size,plates:plates.size,damaged:damaged.size,used:[...used]})
   assert.equal(m.players.filter(p=>p.bot).length,capacity-1)
   assert.equal(kills,capacity-1);assert.equal(new Set(m.standings.map(q=>q.place)).size,capacity)
   active=false
   if(round>=count)done=true
   else send({type:'again'})
  }
 }
 await once(ws,'open')
 deadline=Date.now()+10000
 send({type:'create',name:'Observe'})
 while(!done){
  await new Promise(resolve=>setTimeout(resolve,400))
  assert(ws.readyState===1&&Date.now()<deadline)
 }
}finally{ws?.close();server.kill()}
