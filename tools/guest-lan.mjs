// Appended to the browser referee adapter by guest.py. Pair one guest per
// invitation without publishing room names, offers, answers or network hints.
let active=null,pending=null,dialog=null
const byId=id=>document.getElementById(id)
export function badge(L,room){
 const label=byId('connection'),button=byId('copy')
 label.textContent=!room?L('就绪','READY'):active?.owner?L('本机房主','HOST'):L('局域网直连','LAN')
 if(!button||!room)return
 button.disabled=!active?.owner
 byId('copyLabel').textContent=button.disabled?L('已连接房主','CONNECTED'):L('局域网 · 点击邀请','LAN · INVITE')
 button.textContent=button.disabled?room:L('配对 ＋','Pair +')
}
export function closePair(){dialog?.close()}
function discard(pc){
 if(!pc)return
 pc.onconnectionstatechange=pc.onicecandidate=pc.ondatachannel=null
 pc.close()
}
export function openRoom(data,notify,L){
 const owner=data.type==='create',room=owner?invitationCode():data.code
 const sim=owner?referee(room):null,links=new Set()
 const link=owner?null:pending
 if(!owner)pending=null
 let local
 const ws=active={
  readyState:0,owner,room,links,requiresAck:!owner,
  send(raw){
   if(ws.readyState!==1)return
   if(owner)return local.receive(raw)
   const ch=link.dc
   if(ch.readyState!=='open'||ch.bufferedAmount>262144)return ws.close()
   if(ch.bufferedAmount>49152&&raw.includes('"type":"input"'))return
   try{ch.send(raw)}catch{ws.close()}
  },
  close(){
   if(ws.readyState>=2)return
   ws.readyState=3
   if(active===ws){active=null;closePair()}
   for(const peer of links)peer.stop()
   discard(link?.pc);local?.close();sim?.stop();ws.onclose?.()
  },
  accept(pc,dc){
   if(!owner||ws.readyState!==1||links.size>=capacity-1)return discard(pc)
   let socket,closed=false
   const entry={stop(){
    if(closed)return
    closed=true
    links.delete(entry);discard(pc);socket?.close()
   }}
   links.add(entry)
   dc.onclose=dc.onerror=entry.stop
   pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')entry.stop()}
   socket=refereeSocket(sim,false,raw=>{
    if(dc.readyState!=='open'||dc.bufferedAmount>524288)return entry.stop()
    try{dc.send(raw)}catch{entry.stop()}
   },entry.stop,()=>dc.bufferedAmount)
   dc.onmessage=e=>socket.receive(e.data)
  }
 }
 queueMicrotask(()=>{
  if(ws.readyState!==0)return
  if(owner){
   warmNavigation();warmDeployment()
   local=refereeSocket(sim,true,raw=>queueMicrotask(()=>{if(ws.readyState===1)ws.onmessage?.({data:raw})}),()=>ws.close(),()=>0)
  }else{
   if(!link||link.room!==room||mapForCode(room)!==arenaName||link.dc.readyState!=='open'){
    discard(link?.pc);return ws.close()
   }
   link.dc.onmessage=e=>{if(ws.readyState===1&&typeof e.data==='string'&&e.data.length<131072)ws.onmessage?.(e)}
   link.dc.onclose=link.dc.onerror=()=>ws.close()
   link.pc.onconnectionstatechange=()=>{if(link.pc.connectionState==='failed')ws.close()}
  }
  ws.readyState=1
  ws.onopen?.()
 })
 return ws
}

// Only direct LAN UDP candidates. The user hands the one-time description
// to the other player explicitly. No microphone, discovery backend or relay.
function localCandidate(line){
 const a=line.trim().split(/ +/)
 if(a[2]?.toLowerCase()!=='udp'||a[6]!=='typ'||a[7]!=='host')return false
 const addr=a[4]
 if(/^[a-z0-9-]{1,63}\.local$/i.test(addr))return true
 if(/^(fc|fd|fe[89ab])[\da-f:]+$/i.test(addr)&&addr.includes(':'))return true
 return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(addr)&&addr.split('.').length===4&&addr.split('.').every(n=>/^\d{1,3}$/.test(n)&&+n<=255)
}
function encode(pc,room,id){
 const {type,sdp}=pc.localDescription
 const clean=sdp.split('\r\n').filter(line=>!line.startsWith('a=candidate:')||localCandidate(line))
 if(!clean.some(line=>line.startsWith('a=candidate:')))throw Error('No local candidate')
 return 'F07-'+btoa(JSON.stringify([wireVersion,room,id,type,clean.join('\r\n')]))
}
function decode(text,expected){
 const value=text.replace(/\s/g,'')
 if(value.length>16384||!value.startsWith('F07-'))throw Error('Invalid code')
 const [version,room,id,type,sdp]=JSON.parse(atob(value.slice(4)))
 if(version!==wireVersion||!(/^[A-F0-9]{6}$/.test(room))||!(/^[a-f0-9]{24}$/.test(id))||type!==expected||typeof sdp!=='string')throw Error('Mismatch')
 const lines=sdp.split(/\r?\n/)
 const media=lines.filter(line=>line.startsWith('m='))
 const hints=lines.filter(line=>/^a=candidate:/i.test(line))
 if(media.length!==1||!media[0].startsWith('m=application ')||!hints.length||hints.length>24||!hints.every(localCandidate))throw Error('LAN data only')
 return {room,id,desc:{type,sdp}}
}
async function gather(pc,desc){
 await pc.setLocalDescription(desc)
 if(pc.iceGatheringState==='complete')return
 await new Promise(resolve=>{
  const end=()=>{clearTimeout(timer);pc.onicegatheringstatechange=null;resolve()}
  const timer=setTimeout(end,4000)
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete')end()}
 })
}
export function pair(L,room,join){
 if(dialog?.open)return
 const host=!!room,lobby=active
 let id=host?random(12):'',pc,timer,settled=false
 const panel=dialog=document.createElement('dialog')
 panel.id='pairLink'
 panel.setAttribute('aria-labelledby','pairTitle')
 const title=host?L('邀请玩家','Invite a player'):L('加入对局','Join a match')
 const prompt=host?L('将邀请码发给一位好友，再粘贴对方的回执。','Send your invite to one player, then paste their reply.'):L('粘贴房主的邀请码，生成回执后发回给房主。','Paste the host’s invite. Return the generated reply to the host.')
 const hint=host?L('粘贴好友的回执','Paste reply'):L('粘贴房主的邀请码','Paste invite')
 const output='<section hidden><label for="pairOut">'+(host?L('邀请码','Invite'):L('回执','Reply'))+'</label><div><input id="pairOut" readonly spellcheck="false"><button id="pairCopy">'+L('复制','Copy')+'</button></div></section>'
 const input='<section><label for="pairIn">'+hint+'</label><div><input id="pairIn" maxlength="16384" autocomplete="off" spellcheck="false" placeholder="F07-…"><button id="pairGo">'+(host?L('确认连接','Connect'):L('生成回执','Reply'))+'</button></div></section>'
 panel.innerHTML='<button id="pairClose" aria-label="'+L('关闭','Close')+'">×</button><b>FOUNDRY 07　/　LAN</b><h2 id="pairTitle">'+title+'</h2><p>'+prompt+'</p>'+(host?output+input:input+output)+'<p id="pairStatus" role="status"></p><small>'+L('限同一局域网。配对码含连接信息，仅发给可信好友。双方保持页面打开。','Same LAN only. Only share network details with trusted players. Keep both pages open.')+'</small>'
 document.body.append(panel)
 const status=byId('pairStatus'),field=byId('pairIn'),out=byId('pairOut'),go=byId('pairGo'),copy=byId('pairCopy')
 const reset=()=>{clearTimeout(timer);if(!settled)discard(pc);if(dialog===panel)dialog=null;panel.remove()}
 panel.onclose=reset
 byId('pairClose').onclick=()=>panel.close()
 panel.showModal()
 if(typeof RTCPeerConnection==='undefined'||host&&lobby.links.size>=capacity-1){
  go.disabled=field.disabled=true
  status.textContent=typeof RTCPeerConnection==='undefined'?L('当前浏览器无法直连，可直接开始单人对局。','LAN unavailable. Solo is ready.'):L('房间已满。','Room full.')
  return
 }
 function fail(msg){
  if(!panel.open||settled)return
  clearTimeout(timer);discard(pc)
  status.textContent=msg||L('未能建立连接，请检查网络并重新配对。','Pairing failed. Check your LAN and pair again.')
  field.disabled=go.disabled=copy.disabled=true
 }
 function watch(dc){
  if(dc.label!=='f07'||settled||!panel.open){dc.close();return}
  const done=()=>{
   if(settled||!panel.open||pc.connectionState==='closed')return
   settled=true;clearTimeout(timer)
   panel.close()
   if(host)lobby.accept(pc,dc)
   else{pending={room,pc,dc};join(room)}
  }
  dc.onopen=done
  if(dc.readyState==='open')done()
 }
 async function start(offer){
  pc=new RTCPeerConnection({iceServers:[]})
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')fail()}
  if(host)watch(pc.createDataChannel('f07',{ordered:true}))
  else{
   pc.ondatachannel=e=>watch(e.channel)
   await pc.setRemoteDescription(offer)
  }
  await gather(pc,host?await pc.createOffer():await pc.createAnswer())
  if(!panel.open)return
  out.value=encode(pc,room,id)
  out.closest('section').hidden=false
  if(host){go.disabled=field.disabled=false;field.focus()}
  status.textContent=host?L('请在两分钟内完成配对。','Pair within two minutes.'):L('把回执发给房主，连接后将自动进入房间。','Send the reply to the host. You will join automatically.')
 }
 timer=setTimeout(()=>fail(L('配对已过期，请关闭后重试。','Expired. Close and try again.')),120000)
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(out.value);copy.textContent=L('已复制','Copied')}
  catch{out.focus();out.select();status.textContent=L('请按 Ctrl + C 复制。','Press Ctrl + C to copy.')}
 }
 out.onclick=()=>out.select()
 go.onclick=async()=>{
  let m
  try{
   m=decode(field.value,host?'answer':'offer')
   if(host&&(id!==m.id||room!==m.room))throw Error('Stale')
  }catch{status.textContent=L('配对码无效或版本不符，请重新粘贴完整内容。','Invalid code or version. Paste the complete code.');return}
  go.disabled=field.disabled=true
  status.textContent=L('正在连接…','Connecting…')
  try{
   if(host)await pc.setRemoteDescription(m.desc)
   else{room=m.room;id=m.id;await start(m.desc)}
  }catch{fail()}
 }
 if(host){
  field.disabled=go.disabled=true
  status.textContent=L('正在生成邀请码…','Creating invite…')
  start().catch(()=>fail())
 }else field.focus()
}
