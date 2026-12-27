import {randomBytes,createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Worker,parentPort} from 'node:worker_threads'
import {createSocial,socialOps,publicCard} from './career-social.mjs'

const lifetime=30*86400000
const fingerprint=key=>createHash('sha256').update(key).digest('hex')
const random=()=>randomBytes(24).toString('base64url')
const profileOps=new Set(['profile','register','login','logout','recover','password','look','equip','buy','badge','clearFrame','revoke','rename','settings',...socialOps])
const publicOps=new Set(['register','login','recover'])
const accountOps=new Set([...publicOps,'password'])
export function createCareer({child,cloud,privateHost}){
 if(child)return {settle:match=>parentPort.postMessage({match})}
 const sessions=new Map(),sockets=new Map(),rates=new Map(),jobs=new Map()
 const social=createSocial(run)
 const directory=resolve(process.env.F07_DATA||(cloud?'/var/lib/foundry07':fileURLToPath(new URL('../../LocalSaves/Foundry07',import.meta.url))),'accounts')
 let next=0,worker,global=0,minute=0
 // Restore public cards before accepting the first WebSocket, without marking users online.
 async function restore(){
  if(privateHost||!existsSync(resolve(directory,'career.sqlite')))return
  const pending=run({restore:true}),w=worker
  w.ref()
  try{
   for(const row of await pending)sessions.set(row.key,{id:row.id,expiry:row.expiry,card:publicCard(row)})
  }finally{w.unref()}
 }
 function permitted(req){
  if(!req||privateHost)return false
  const host=req.headers.host,origin=process.env.F07_ORIGIN||'http://'+host
  if(!cloud&&(!/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)))return false
  return req.headers.origin===origin&&(!cloud||new URL(origin).host===host)&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin')
 }
 const secure=process.env.F07_ORIGIN?.startsWith('https:')
 const cookie=req=>secure?'__Host-f07':'f07local'+req.socket.localPort
 function token(req){
  const value=req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie(req)+'='))?.slice(cookie(req).length+1)
  return /^[A-Za-z0-9_-]{32}$/.test(value)?fingerprint(value):undefined
 }
 function identity(req){
  const key=token(req),session=sessions.get(key)
  if(!session)return
  if(session.expiry<=Date.now()){revoke(key);return}
  return session.id
 }
 function revoke(key){
  const session=sessions.get(key)
  if(!session)return
  sessions.delete(key)
  for(const [ws,s] of sockets)if(s.key===key)ws.close(1008)
  if(![...sessions.values()].some(other=>other.id===session.id))social.forget(session.id)
  else social.wake(session.id)
 }
 // A held social poll or idle game must not keep expired auth alive.
 setInterval(()=>{
  for(const [key,s] of sessions)if(s.expiry<=Date.now())revoke(key)
 },60000).unref()
 function attach(ws,req){
  if(!permitted(req))return
  const id=identity(req)
  if(!id)return
  ws.account=id
  const key=token(req)
  social.attach(id,ws,sessions.get(key).card)
  sockets.set(ws,{id,key})
  ws.once('close',()=>sockets.delete(ws))
 }
 function run(body){
  if(!worker){
   const w=worker=new Worker(new URL('./career-store.mjs',import.meta.url),{workerData:{role:'career',directory}})
   w.on('message',({key,result,error})=>{
    const job=jobs.get(key);jobs.delete(key)
    if(error)job?.reject(Error('Storage unavailable'))
    else job?.resolve(result)
   })
   w.on('error',()=>console.warn('Career service unavailable'))
   w.on('exit',()=>{
    if(worker!==w)return
    worker=null
    for(const j of jobs.values())j.reject(Error('Storage unavailable'))
    jobs.clear()
   })
   w.unref()
  }
  return new Promise((resolve,reject)=>{
   const key=++next
   jobs.set(key,{resolve,reject});worker.postMessage({...body,key})
  })
 }
 function allowed(req,op,input){
  const now=Math.floor(Date.now()/60000)
  if(now!==minute){rates.clear();minute=now;global=0}
  if(++global>1400||jobs.size>40)return false
  const use=(key,n)=>{const count=(rates.get(key)||0)+1;rates.set(key,count);return count<=n}
  // Cloud sockets share a reverse proxy address. Bound the queue and account operations independently.
  if(!use(req.socket.remoteAddress,cloud?1000:240))return false
  if(accountOps.has(op))return use('hashes',60)&&use('account:'+(typeof input.name==='string'?input.name.toLowerCase():identity(req)),10)
  if(socialOps.has(op)){
   const id=identity(req)
   if(!use('social:'+id,125))return false
   if(op==='friendAdd'||op==='partyInvite')return use('invite:'+id,15)
   if(op!=='social')return use('action:'+id,45)
  }
  return true
 }
 function handle(req,res){
  if(req.url!=='/api/career')return false
  function send(status,body){
   if(!res.destroyed)res.writeHead(status,{'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'}).end(JSON.stringify(body))
   return true
  }
  const error=(e,status=400)=>send(status,{error:e})
  if(req.method!=='POST'||!permitted(req))return error('unavailable',403)
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return error('invalid',415)
  const size=Number(req.headers['content-length'])
  if(!Number.isInteger(size)||size<2||size>1536)return error('invalid',413)
  let raw=''
  req.setEncoding('utf8')
  req.on('error',()=>res.destroy())
  req.on('data',part=>{raw+=part})
  req.on('end',async()=>{
   try{
    let input
    try{input=JSON.parse(raw)}catch{return error('invalid')}
    const op=input?.op
    if(!profileOps.has(op))return error('invalid')
    if(!allowed(req,op,input))return error('rate',429)
    const id=identity(req),old=token(req)
    function set(key){
     res.setHeader('Set-Cookie',cookie(req)+'='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(key?lifetime/1000:0)+(secure?'; Secure':''))
    }
    if(op==='logout'){
     if(id){await run({request:{op,id,old}});revoke(old)}
     set('');return send(200,{profile:null})
    }
    if(!id&&!publicOps.has(op))return op==='profile'?send(200,{profile:null}):error('expired',401)
    if(op==='revoke'){
     const result=await run({request:{op,id,old}})
     if(result.error)return error(result.error,401)
     for(const [k,s] of sessions)if(s.id===id&&k!==old)revoke(k)
     return send(200,{ok:true})
    }
    if(socialOps.has(op)){
     social.enter(id,sessions.get(old).card)
     const cancel=new AbortController()
     res.once('close',()=>cancel.abort())
     const valid=()=>identity(req)===id
     const data=await social.request({op,id,input,valid,signal:cancel.signal})
     // A logout can complete while a valid presence poll is sleeping.
     // Wake the old tab without reporting a normal sign-out as a fault.
     if(!valid())return op==='social'?send(200,{signedOut:true}):error('expired',401)
     if(data.error)return error(data.error,data.error==='rate'?429:400)
     return send(200,data)
    }
    const rawKey=accountOps.has(op)?random():null
    const issue=rawKey?{key:fingerprint(rawKey),expiry:Date.now()+lifetime}:null
    const result=await run({request:{op,id,input,old,issue}})
    if(result.error)return error(result.error,result.error==='expired'?401:400)
    if(!publicOps.has(op)&&identity(req)!==id)return error('expired',401)
    if(op==='settings')return send(200,result)
    if(result.uid){
     if(old)revoke(old)
     for(const [k,s] of sessions)if(s.expiry<Date.now()||result.revoke&&s.id===result.uid)revoke(k)
     sessions.set(issue.key,{id:result.uid,expiry:issue.expiry})
     set(rawKey)
    }
    if(result.profile){
     const uid=result.uid||id,card=publicCard(result.profile)
     for(const session of sessions.values())if(session.id===uid)session.card=card
     social.enter(uid,card)
    }
    send(200,{profile:result.profile,code:result.code})
   }catch{error('unavailable',503)}
  })
  return true
 }
 async function settle(match,retry=0){
  try{
   const receipts=await run({match})
   for(const {id,xp,coins} of receipts){
    for(const [ws,s] of sockets)if(s.id===id&&ws.readyState===1)ws.send(JSON.stringify({event:'awarded',xp,coins}))
   }
  }catch{
   if(retry<3)setTimeout(()=>settle(match,retry+1),1000*(retry+1)).unref()
   else console.warn('Career settlement pending. Check persistent storage.')
  }
 }
 return {handle,attach,settle,restore}
}

// Per-series counters survive the train's round resets. Store no client-supplied totals.
export function beginSeries(room){
 if(!room.players.some(p=>p.account)){room.series=null;return}
 room.series=random()
 for(const p of room.players)p.line={kills:0,deaths:0,pvpKills:0,pvpDeaths:0,aiDeaths:0,active:0}
}
export function recordDeath(room,victim,killer){
 if(!room.series)return
 victim.line.deaths++
 if(killer){
  killer.line.kills++
  if(!killer.bot&&!victim.bot){killer.line.pvpKills++;victim.line.pvpDeaths++}
  if(killer.bot)victim.line.aiDeaths++
 }
}
export function recordActivity(room,p,u,dt){
 if(!room.series||p.bot||!p.ws)return
 if(Math.abs(u.x)+Math.abs(u.z)>.1||u.fire||u.gather||u.jump)p.line.active+=dt
}
export function finishSeries(room,arena,career,abandoned=false){
 const series=room.series
 if(!series)return
 room.series=null
 const active=p=>p.line.active>=2||p.damage>0||p.line.kills>0
 // A guest who actually plays counts as a human opponent. Only signed-in
 // players have a wallet. Idle spectators and bots cannot raise the payout.
 const human=room.players.filter(p=>!p.bot&&active(p)).length>=2
 const entries=room.players.filter(p=>p.account).map(p=>{
  const win=!abandoned&&(arena==='tide'?p.place===1:p.id===room.winner)
  const forfeited=abandoned||(!p.ws&&((arena==='tide'||arena==='relay')||p.hp>0&&!win))
  const valid=!forfeited&&active(p)&&(p.line.active>=5||p.line.kills>0||p.damage>0)
  // Freeze survival on elimination. Spectating and subsequent rounds
  // must never add time, and a forfeit cannot mint a full long-series award.
  const survival=Math.max(0,Math.floor(p.survival)||0)
  const target=arena==='train'?(room.forfeit==null?room.target||1:1):undefined
  const late=valid&&arena==='tide'?p.late||0:0
  return {id:p.account,...p.line,survival,target,late,deaths:p.line.deaths+(forfeited&&p.hp>0?1:0),valid,win}
 })
 career.settle({series,entries,arena,human,at:Date.now()})
}
