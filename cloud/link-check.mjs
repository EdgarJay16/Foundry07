// Measure the same TLS route as the game without allocating a player or room.
import {WebSocket} from '../ws/wrapper.mjs'
import {once} from 'node:events'
import {isIPv4} from 'node:net'
import assert from 'node:assert/strict'
const ip=process.argv[2]
assert(isIPv4(ip))
const pause=ms=>new Promise(r=>setTimeout(r,ms))
for(const route of ['/','/school','/train']){
 const ws=new WebSocket('wss://'+ip+route,{origin:'https://'+ip,handshakeTimeout:8000})
 const wire=[],app=[],sent=new Map()
 const stamp=(list,key)=>{
  if(sent.has(key))list.push(Math.round(performance.now()-sent.get(key)))
 }
 ws.on('pong',data=>stamp(wire,+data))
 ws.on('message',data=>{
  const msg=JSON.parse(data)
  if(msg.event==='pong')stamp(app,msg.at)
 })
 try{
  await once(ws,'open')
  for(let i=1;i<=26&&ws.readyState===1;i++){
   sent.set(i,performance.now())
   ws.ping(String(i))
   ws.send(JSON.stringify({type:'ping',at:i}))
   await pause(410)
  }
  await pause(1200)
  function stats(values){
   values.sort((a,b)=>a-b)
   const q=p=>values[Math.ceil(p*values.length)-1]
   return {n:values.length,median:q(.5),p95:q(.95),max:q(1)}
  }
  console.log(route,JSON.stringify({transport:stats(wire),application:stats(app)}))
 }finally{ws.close()}
}
