// Invitations carry a room-scoped capability, never a player's resume token.
// The guest can connect only to a single DNS label on the invitation service.
export const friendPath='/foundry07/y63'
// Origin of a separately hosted friend client, if configured.
export const website='http://localhost:7071'
export function roomLink(value,origin=website){
 if(!joinInfo(value)||value.includes('#'))throw Error('Invalid room')
 return origin+'/#join='+encodeURIComponent(value)
}
export function linkTarget(text,origin=website){
 if(typeof text!=='string'||text.length>320)return ''
 try{
  const url=new URL(text)
  if(![website,origin].includes(url.origin)||url.username||url.password||url.pathname!=='/'||!url.hash.startsWith('#join='))return ''
  const value=decodeURIComponent(url.hash.slice(6))
  return value.length<=142&&joinInfo(value)?value:''
 }catch{return ''}
}
export const validHost=name=>typeof name==='string'&&/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.(?:app\.)?lhr\.life$/.test(name)&&!/^www\.|^admin\./.test(name)
const ticket=/^F07Y1:([0-9A-F]{6}):([a-z0-9.-]{3,90}):([a-f0-9]{32})$/i
export function parseFriend(value){
 if(typeof value!=='string'||value.length>142)return null
 const match=ticket.exec(value.trim())
 if(!match)return null
 const code=match[1].toUpperCase(),label=match[2].toLowerCase(),pass=match[3].toLowerCase()
 if(!validHost(label))return null
 return {code,pass,url:'wss://'+label+friendPath,invite:['F07Y1',code,label,pass].join(':')}
}
export function joinInfo(value){
 const text=value.trim()
 if(/^[0-9a-f]{6}$/i.test(text))return {code:text.toUpperCase()}
 const friend=parseFriend(text)
 if(friend)return {code:friend.code,invite:friend.invite}
 return null
}
// Exchange ICE over the private invitation channel. The host page merely
// forwards the ordered data channel to the same Node referee. No second room.
const makePeer=()=>new RTCPeerConnection({iceServers:[
 {urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}
]})
function negotiate(pc,send,fail){
 let queue=Promise.resolve(),announced=false,early=[]
 const signal=item=>{if(announced)send(item);else early.push(item)}
 pc.onicecandidate=({candidate})=>{if(candidate)signal({candidate:candidate.toJSON()})}
 async function describe(offer){
  const description=offer?await pc.createOffer():await pc.createAnswer()
  await pc.setLocalDescription(description)
  send({description:{type:description.type,sdp:description.sdp}})
  announced=true
  for(const item of early)send(item)
  early=[]
 }
 function receive(item){
  queue=queue.then(async()=>{
   if(pc.signalingState==='closed')return
   if(item?.description){
    await pc.setRemoteDescription(item.description)
    if(item.description.type==='offer')await describe(false)
   }else if(item?.candidate)await pc.addIceCandidate(item.candidate)
  }).catch(fail)
 }
 return {receive,begin:()=>describe(true).catch(fail)}
}
const peers=new Map()
export function stopPeers(){for(const peer of peers.values())peer.close()}
export function hostSignal(m,send){
 if(!globalThis.RTCPeerConnection||!m.id)return
 let peer=peers.get(m.id)
 if(!peer){
  if(m.signal?.description?.type!=='offer'||peers.size>=12)return
  let pc
  try{pc=makePeer()}catch{return}
  let wire,channel,ended=false
  const timer=setTimeout(close,13000)
  function close(){
   if(ended)return
   ended=true;clearTimeout(timer);peers.delete(m.id)
   wire?.close();channel?.close();pc.close()
  }
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')close()}
  pc.ondatachannel=e=>{
   if(channel||e.channel.label!=='f07'){e.channel.close();return}
   channel=e.channel
   channel.onclose=channel.onerror=close
   channel.onmessage=e=>{
    if(typeof e.data!=='string'||e.data.length>2048||wire?.readyState!==1)return close()
    wire.send(e.data)
   }
   function open(){
    if(ended||wire)return
    wire=new WebSocket('ws://'+location.host+'/direct')
    wire.onopen=()=>{if(channel.readyState==='open'){clearTimeout(timer);channel.send('ready')}else close()}
    wire.onclose=wire.onerror=close
    wire.onmessage=e=>{
     if(channel.readyState!=='open'||channel.bufferedAmount>262144)return close()
     channel.send(e.data)
    }
   }
   channel.onopen=open
   if(channel.readyState==='open')open()
  }
  const exchange=negotiate(pc,signal=>send({type:'answer',id:m.id,signal}),close)
  peers.set(m.id,peer={receive:exchange.receive,close})
 }
 peer.receive(m.signal)
}
export function friendSocket(value,code,wire,relayOnly=false){
 const info=parseFriend(value)
 if(!info||info.code!==code)throw Error('Invalid friend invitation')
 const relay=new WebSocket(info.url)
 let pc,channel,exchange,timer,chosen,waiting=[]
 const connection={
  readyState:0,route:'',
  send(raw){
   if(connection.readyState!==1||chosen?.readyState!==1&&chosen?.readyState!=='open')return
   if(chosen.bufferedAmount>262144)return close()
   if(chosen.bufferedAmount>49152&&raw.includes('"type":"input"'))return
   try{chosen.send(raw)}catch{close()}
  },close
 }
 function close(){
  if(connection.readyState>1)return
  connection.readyState=3;clearTimeout(timer);channel?.close();pc?.close();relay.close()
  connection.onclose?.()
 }
 function choose(transport){
  if(connection.readyState!==0)return
  clearTimeout(timer)
  chosen=transport;connection.readyState=1
  connection.route=chosen===relay?'relay':'direct'
  if(chosen===relay){channel?.close();pc?.close()}else relay.close()
  connection.onopen?.()
 }
 function fallback(){
  if(chosen===channel&&channel)return close()
  if(!chosen&&relay.readyState===1)choose(relay)
 }
 relay.onclose=()=>{if(!chosen||chosen===relay)close()}
 relay.onmessage=e=>{
  if(connection.readyState>1||chosen&&chosen!==relay)return
  let message
  try{message=JSON.parse(e.data)}catch{return close()}
  if(message.event==='answer'){if(!chosen)exchange?.receive(message.signal);return}
  if(!chosen&&message.event==='error')choose(relay)
  if(chosen===relay)connection.onmessage?.(e)
 }
 relay.onopen=()=>{
  if(!exchange)return choose(relay)
  timer=setTimeout(fallback,4700)
  for(const item of waiting)relay.send(item)
  waiting=[]
 }
 if(!relayOnly&&globalThis.RTCPeerConnection)try{
  pc=makePeer()
  channel=pc.createDataChannel('f07',{ordered:true})
  channel.onclose=channel.onerror=fallback
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fallback()}
  channel.onmessage=e=>{
   if(!chosen&&e.data==='ready')choose(channel)
   else if(chosen===channel)connection.onmessage?.(e)
  }
  exchange=negotiate(pc,signal=>{
   if(connection.readyState!==0)return
   const raw=JSON.stringify({type:'pair',wire,code,pass:info.pass,signal})
   if(relay.readyState===1)relay.send(raw)
   else if(relay.readyState===0)waiting.push(raw)
  },fallback)
  exchange.begin()
 }catch{exchange=null;pc?.close()}
 return connection
}
