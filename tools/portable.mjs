import {referee} from './portable-core.mjs'
import {train,school,capacity,arenaName,mapForCode} from './arena.mjs'
import {wireVersion} from './wire.mjs'
import {warmNavigation} from './navigation.mjs'
import {warmDeployment} from './deploy.mjs'
// Shared by the portable and hosted browser clients. Host owns a local referee,
// other players use ordered data channels. No signaling service is on the tick path.
// Do not connect a pre-academy referee to a client using the new seat/weapon layout.
const prefix='foundry07-y07-w'+wireVersion+'-'
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('')
function invitationCode(){
 let code
 do{
  const hex=random(3).toUpperCase()
  code=school?'A'+hex.slice(1):train?'B'+hex.slice(1):hex
 }while(mapForCode(code)!==arenaName)
 return code
}
let active=null
export function badge(L,room){
 const label=document.getElementById('connection'),state=active?.state||'idle'
 label.dataset.state=state
 label.textContent=({
 idle:L('单文件版 · 直连','PORTABLE  /  P2P'),
 wait:L('正在连接…','CONNECTING…'),
 offline:L('邀请暂不可用 · 可单人开局','INVITES OFFLINE  /  SOLO READY'),
 open:L('可邀请','INVITES OPEN'),
 guest:L('直连成功','P2P CONNECTED')
 })[state]+(room?'   '+room:'')
 const web=document.documentElement?.hasAttribute?.('data-foundry-web')
 if(web&&state==='idle')label.textContent=L('网页版 · 直连','WEB  /  P2P')
 const copy=document.getElementById('copy'),caption=document.getElementById('copyLabel')
 if(!copy||!caption||!room||!active)return
 copy.disabled=state!=='open'&&state!=='guest'
 caption.textContent=copy.disabled?(state==='offline'?L('房间离线 · 可与电脑对战','Offline · Practice with bots'):L('正在准备邀请…','Preparing invite…')):web?L('点击房间码复制邀请链接','CLICK CODE TO COPY LINK'):L('点击复制房间码','CLICK TO COPY ROOM CODE')
 copy.title=caption.textContent
}
function refereeSocket(sim,owner,write,finish,amount){
 const events={}
 const sock={
  // Network guests use the server's version and frame-window checks.
  owner,roomLimit:owner?0:1,readyState:1,get bufferedAmount(){return amount()},
  on(type,cb){events[type]=cb},
  send(raw){if(sock.readyState===1)write(raw)},
  receive(raw){if(sock.readyState===1){
   if(typeof raw!=='string'||raw.length>2048)return sock.close()
   try{events.message(raw)}catch{sock.close()}
  }},
  terminate(){sock.close()},
  close(){
   if(sock.readyState!==1)return
   sock.readyState=3
   events.close?.()
   finish()
  }
 }
 sim.accept(sock)
 return sock
}
export function openRoom(data,notify,L){
 const owner=data.type==='create',room=owner?invitationCode():data.code
 const sim=owner?referee(room):null
 let local,peer,link,retry,deadline
 const incoming=new Set()
 const ws=active={
  readyState:0,state:'wait',reason:'',requiresAck:!owner,
  send(raw){
   if(ws.readyState!==1)return
   if(owner)local.receive(raw)
   else if(link?.open){
    const queued=link.dataChannel?.bufferedAmount||0
    if(queued>262144)return ws.close()
    if(queued>49152&&raw.includes('"type":"input"'))return
    try{link.send(raw)}catch{ws.close()}
   }
  },
  close(){
   if(ws.readyState>1)return
   ws.readyState=3
   clearTimeout(deadline);clearTimeout(retry)
   for(const conn of incoming)conn.close()
   peer?.destroy();local?.close();sim?.stop()
   if(ws===active){active=null;badge(L,'')}
   ws.onclose?.()
  }
 }
 function status(state){ws.state=state;if(active===ws)badge(L,room)}
 function ready(){
  if(ws.readyState!==0)return
  clearTimeout(deadline);ws.readyState=1
  sessionStorage.f07owner=owner?'1':'0'
  ws.onopen?.()
 }
 function failed(reason){
  if(ws.readyState>1)return
  ws.failed=ws.readyState===0
  ws.reason=reason||L('连接超时，请确认房间码和双方网络','Timeout. Check room code and networks.')
  ws.close()
 }
 function accept(conn){
  if(incoming.size>=capacity+3||!owner||ws.readyState!==1){conn.on('open',()=>conn.close());return}
  incoming.add(conn)
  let s
  const timer=setTimeout(()=>{if(!s){conn.close();incoming.delete(conn)}},16000)
  function done(){incoming.delete(conn);clearTimeout(timer);s?.close()}
  conn.on('open',()=>{
   if(!incoming.has(conn))return conn.close()
   clearTimeout(timer)
   s=refereeSocket(sim,false,raw=>{if(conn.open)try{conn.send(raw)}catch{conn.close()}},()=>conn.close(),()=>conn.dataChannel?.bufferedAmount||0)
  })
  conn.on('data',raw=>s?.receive(raw))
  conn.on('close',done);conn.on('error',done)
 }
 function recover(){
  if(ws.readyState>1)return
  if(!owner)return link?.open?undefined:failed()
  status('offline')
  clearTimeout(retry)
  retry=setTimeout(()=>{
   if(ws.readyState!==1)return
   try{if(!peer||peer.destroyed)signal();else if(peer.disconnected)peer.reconnect();else if(peer.open)status('open')}catch{recover()}
  },6500)
 }
 function signal(){
  try{
   const p=peer=new Peer(prefix+(owner?room:random(12)),{secure:true,config:{iceServers:[
    {urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}
   ]}})
   p.on('connection',accept)
   p.on('call',call=>call.close())
   p.on('disconnected',()=>{if(p===peer)recover()})
   p.on('error',e=>{
    if(p!==peer||ws.readyState>1)return
    if(owner){if(p.disconnected||p.destroyed||e.type==='unavailable-id')recover();return}
    if(!link?.open)failed(e.type==='peer-unavailable'?L('房间不存在或房主未上线','Room not found or host offline'):null)
   })
   p.on('open',()=>{
    if(p!==peer||ws.readyState>1)return
    if(owner){clearTimeout(deadline);clearTimeout(retry);status('open');return}
    link=p.connect(prefix+room,{serialization:'json',reliable:true})
    link.on('open',()=>{status('guest');ready()})
    link.on('data',raw=>{if(ws.readyState===1&&typeof raw==='string'&&raw.length<131072)ws.onmessage?.({data:raw})})
    link.on('close',()=>failed());link.on('error',()=>failed())
   })
  }catch{if(owner)recover();else failed()}
 }
 queueMicrotask(()=>{
  if(ws.readyState!==0)return
  if(!owner&&(!/^[A-F0-9]{6}$/.test(room)||mapForCode(room)!==arenaName)){
   failed(L('请确认地图和六位房间码','Check the map and room code'));return
  }
  status('wait')
  if(owner){
   warmNavigation()
   warmDeployment()
   local=refereeSocket(sim,true,raw=>queueMicrotask(()=>{if(ws.readyState===1)ws.onmessage?.({data:raw})}),()=>ws.close(),()=>0)
   ready()
  }
  if(ws.readyState!==1&&owner)return
  deadline=setTimeout(()=>owner?status('offline'):failed(),data.type==='resume'?7400:18000)
  signal()
 })
 return ws
}
