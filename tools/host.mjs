// Only the second loopback port is forwarded. Host.cmd exposes just messages.
// WebHost.cmd also serves the previously published browser bundle.
import http from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {WebSocketServer,WebSocket} from '../ws/wrapper.mjs'
import {friendPath,validHost,website} from '../public/friends.mjs'
import {runTunnel} from './tunnel.mjs'
export async function attachFriends(io,server,rooms,start=runTunnel){
 const web=process.env.F07_SHARE_SITE==='1'?(await import('./static-web.mjs')).webFiles():null
 const edge=http.createServer({headersTimeout:6500,requestTimeout:9500},web||((_,res)=>{
  res.writeHead(404,{'Cache-Control':'no-store','Connection':'close'}).end()
 }))
 edge.maxConnections=34
 let state='connecting',address='',stopped=false,child,timer,retries=0,probe,attempt=0
 const checkPath='/check/'+randomBytes(18).toString('hex')
 const guests=new WebSocketServer({server:edge,maxPayload:2048,
  perMessageDeflate:{clientNoContextTakeover:true,serverMaxWindowBits:13,zlibDeflateOptions:{level:3},concurrencyLimit:5},
  verifyClient:({origin,req})=>
  (origin==='null'||origin===website||!!web&&!!address&&origin==='https://'+address)&&
  (req.url===friendPath||req.url===checkPath)&&guests.clients.size<22})
 const pairs=new Map()
 guests.on('connection',(ws,req)=>{
  if(req.url===checkPath){ws.send('foundry-ready');ws.close();return}
  ws.guest=true
  const id=randomBytes(12).toString('hex')
  let count=0
  ws.pair=(r,signal)=>{
   const host=r.players.find(p=>p.ws?.share)?.ws
   if(!host||host.readyState!==1||++count>32||!signal)return
   if(!pairs.has(id))pairs.set(id,{ws,host})
   if(pairs.get(id).host===host)host.send(JSON.stringify({event:'pair',id,signal}))
  }
  ws.once('close',()=>pairs.delete(id))
  io.emit('connection',ws)
 })
 function send(ws,r){
  if(ws.readyState!==1||!r.friendPass)return
  const invite=state==='ready'?['F07Y1',r.code,address,r.friendPass].join(':'):''
  ws.send(JSON.stringify({event:'bridge',state,invite,web:!!web}))
 }
 io.on('connection',(ws,req)=>{
  if(req?.url==='/direct')ws.guest=true
  if(ws.guest)return
  ws.share=r=>send(ws,r)
  ws.answer=(id,signal)=>{
   const pair=pairs.get(id)
   if(pair?.host===ws&&pair.ws.readyState===1)pair.ws.send(JSON.stringify({event:'answer',signal}))
  }
 })
 function change(value,host=''){
  if(stopped)return
  state=value;address=host
  console.log('INVITE',state)
  for(const r of rooms.values())for(const p of r.players){
   const ws=p.ws
   ws?.share?.(r)
   if(value==='ready'&&r.friendPass&&ws?.guest&&ws.readyState===1)
    ws.send(JSON.stringify({event:'gateway',address:host}))
  }
 }
 edge.listen(0,'127.0.0.1')
 await once(edge,'listening')
 // Advertise only after the public URL delivers an actual WebSocket message
 // from this process. A DNS result or a 200 response is not a usable tunnel.
 function verify(host,n=0){
  const id=++attempt
  probe?.terminate()
  if(stopped||!validHost(host))return
  const ws=probe=new WebSocket('wss://'+host+checkPath,{origin:'null',handshakeTimeout:6500,maxPayload:128})
  let ok=false
  const wait=setTimeout(()=>ws.terminate(),8200)
  ws.on('error',()=>{})
  ws.on('message',data=>{
   if(stopped||id!==attempt||data.toString()!=='foundry-ready')return
   ok=true;retries=0;change('ready',host);ws.close()
  })
  ws.on('close',()=>{
   clearTimeout(wait)
   if(stopped||id!==attempt||ok)return
   if(n>=3)change('unreachable')
   timer=setTimeout(()=>verify(host,n+1),n<3?3000:30000)
  })
 }
 function connect(){
  if(stopped)return
  child=start(edge.address().port,host=>{
   clearTimeout(timer);change('checking');verify(host)
  },why=>{
   attempt++;clearTimeout(timer);probe?.terminate();change(why)
   if(!stopped&&!['missing','key','denied','limited'].includes(why))
    timer=setTimeout(connect,Math.min(60000,4500*2**retries++))
  })
 }
 function close(){
  if(stopped)return
  stopped=true;clearTimeout(timer);probe?.terminate();child?.()
  for(const ws of guests.clients)ws.terminate()
  guests.close();edge.close()
 }
 server.once('close',close)
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>{close();process.exit(0)})
 process.once('exit',close)
 server.once('listening',connect)
 return {close,port:edge.address().port}
}
