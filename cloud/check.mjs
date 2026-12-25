import {output} from './output.mjs'
import {testHost} from './test-host.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {wireVersion,decoder} from '../public/wire.mjs'
import {accepts} from './schema.mjs'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const {url,cwd,env,stop}=await testHost(),clients=[]
const wait=t=>new Promise(r=>setTimeout(r,t))
async function until(fn){for(let i=0;i<250;i++){if(fn())return;await wait(40)}throw Error('timeout '+fn)}
async function client(first){
 const sock=new WebSocket(url.replace('http:','ws:'),{origin:url}),read=decoder()
 const c={sock,frames:0,diffs:0,send:m=>sock.send(JSON.stringify(m))}
 clients.push(c)
 sock.on('message',data=>{
  const raw=JSON.parse(data),s=read(raw)
  if(s.event==='probe')c.send({type:'echo',n:s.n})
  if(raw.event==='frame'){
   c.frames++
   if(raw.diff)c.diffs++
   const ack=c.combine?{type:'input',seq:c.frames,round:raw.round,ack:raw.time,yaw:0,pitch:0}:{type:'seen',round:raw.round,at:raw.time}
   if(c.hold)c.lastAck=ack
   else c.send(ack)
  }
  c[s.event]=s
 })
 await once(sock,'open')
 c.send({wire:wireVersion,deltas:1,...first})
 await until(()=>c.joined||c.error)
 return c
}
try{
 const res=await fetch(url)
 const index=await res.text()
 assert(index.includes('data-dedicated')&&index.includes('/diagnostics.mjs')&&!index.includes('peerjs'))
 assert.equal((await fetch(url+'/healthz')).status,204)
 assert.equal((await fetch(url+'/events.sqlite')).status,404)
 assert.equal((await fetch(url+'/api/diagnostics')).status,405)
 assert.equal((await fetch(url+'/cloud/report.mjs')).status,404)
 assert.equal((await fetch(url+'/cloud-info.mjs')).status,200)
 let files=0
 for(const path of readdirSync(join(cwd,'public'),{recursive:true}).filter(x=>/\.(m?js|css|glb|jpg|png|wav|mp3)$/.test(x))){
  const response=await fetch(url+'/'+path.replaceAll('\\','/'))
  assert.equal(response.status,200,path)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),readFileSync(join(cwd,'public',path)),path)
  files++
 }
 const tags=JSON.parse(readFileSync(join(cwd,'cloud/files.json'),'utf8'))
 for(const [path,key] of Object.entries(tags)){
  const file=url+'/assets/'+path
  const tagged=await fetch(file+'?v='+key,{method:'HEAD'})
  assert(tagged.ok&&tagged.headers.get('Cache-Control').includes('immutable'))
  const old=await fetch(file+'?v=stale',{method:'HEAD'})
  assert.equal(old.headers.get('Cache-Control'),'no-cache')
 }
 console.log('HTTP payloads verified',files,'content-specific cache keys',Object.keys(tags).length)
 const invalid=new WebSocket(url.replace('http:','ws:'),{origin:'https://example.invalid'})
 invalid.on('error',()=>{})
 const [,bad]=await once(invalid,'unexpected-response')
 assert.equal(bad.statusCode,401);bad.resume();invalid.terminate()
 const sample={kind:'perf',phase:'match',model:'Desktop',gpu:'RTX 4060',cores:8,ram:8,auto:true,quality:'High',screen:'1080p',scale:100,backend:'WebGPU',os:'Windows',browser:'Chrome',frames:1800,ms:30000,fps:60,low:45,p95:19,stalls:2,rtt:50,gpuMs:12,calls:505}
 assert(accepts(sample))
 const post=async(obj,origin=url)=>fetch(url+'/api/diagnostics',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(obj)}).then(r=>r.status)
 assert.equal(await post(sample,'https://example.invalid'),403)
 for(const change of [{name:'private'},{trace:'sensitive'},{url:'room'},{gpu:'bad'},{fps:99},{phase:'boot'},{model:'serial#'},{kind:'constructor'}])
  assert.equal(await post({...sample,...change}),422)
 assert.equal(await post({text:'test'.repeat(1024)}),413)
 assert.equal(await post(sample),204)
 const {frames,ms,fps,low,p95,stalls,rtt,gpuMs,calls,...meta}=sample
 assert.equal(await post({...meta,kind:'fault',source:'render',code:'device-lost',line:147}),204)
 assert.equal(await post({...meta,kind:'player',code:'stutter'}),204)
 const db=new DatabaseSync(join(env.F07_DATA,'events.sqlite'),{readOnly:true})
 const records=db.prepare('select * from events').all()
 assert.equal(records.length,3)
 assert.deepEqual(records.map(r=>Object.keys(r)),Array(3).fill(['at','build','body']))
 assert(records.every(r=>accepts(JSON.parse(r.body))))
 db.close()
 const report=(...args)=>execFileSync(process.execPath,['--disable-warning=ExperimentalWarning','cloud/report.mjs',...args],{cwd,env,encoding:'utf8',windowsHide:true})
 assert.deepEqual(JSON.parse(report()).cards.map(([,value])=>value),[1,60,1,1])
 const html=report('--html')
 assert(html.includes('RTX 4060')&&html.includes('device-lost')&&!html.includes('sensitive'))
 writeFileSync(resolve(output+'/diagnostics-DEMO.html'),html.replace('<h1>对局诊断','<h1>模拟数据 · 对局诊断'))
 console.log('Consent payload schema, privacy filters and private report passed')
 const host=await client({type:'create'})
 const code=host.joined.code
 assert.equal((await client({type:'create'})).error.reason,'busy')
 assert.equal((await client({type:'join',code,wire:99})).error.reason,'version')
 const peers=[]
 for(let i=0;i<11;i++)peers.push(await client({type:'join',code,deltas:i===5?0:1}))
 const overflow=await client({type:'join',code})
 assert.equal(overflow.error.reason,'full');overflow.sock.close()
 await until(()=>host.state?.players.length===12)
 host.send({type:'start'})
 await until(()=>peers.every(c=>c.frames>=8))
 assert(peers.every(c=>c.state.players.length===12&&c.state.players.every(p=>!p.bot)))
 const saved=host.joined
 host.sock.close()
 await until(()=>peers.every(c=>c.state.host===1&&!c.state.players[0].online))
 const guest=await client({type:'resume',code,token:saved.token})
 await until(()=>guest.frames>=12&&peers.every(c=>c.state.players[0].online))
 assert.equal(guest.joined.id,0);assert.equal(guest.state.host,1)
 await until(()=>guest.state.time>.1)
 assert(guest.frames>=45)
 assert(guest.diffs>0&&peers[0].diffs>0&&peers[5].diffs===0)
 // A congested client's window fills, while other seats continue to
 // receive, decode and acknowledge changes on their own timelines.
 const slow=peers[2],fast=peers[3]
 assert.equal(fast.joined.ackInputs,true)
 fast.combine=true
 const a=slow.frames,b=fast.frames
 slow.hold=true
 await wait(740)
 assert(slow.lastAck&&fast.frames-b>=10&&slow.frames-a<fast.frames-b)
 const n=slow.frames
 slow.hold=false
 slow.send(slow.lastAck)
 await until(()=>slow.frames>=n+5)
 assert(Math.abs(slow.state.time-fast.state.time)<.14)
 console.log('PASS isolated 740ms ACK stall, mixed delta and absolute clients')
 console.log('PASS twelve real sockets, thirteenth rejected, room limit, owner transfer, same-seat resume, 1x time, ACK flow',guest.frames)
}finally{for(const c of clients)c.sock.terminate();stop()}
