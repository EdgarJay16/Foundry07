// School simulation owns its own collision index, tick clock, navigation and loot.
// Only the parent accepts network connections and accesses the diagnostics DB.
import {EventEmitter} from 'node:events'
import {Worker, MessageChannel, parentPort, workerData} from 'node:worker_threads'

const counters={school:1,train:3,tide:4,relay:5}
export const child=Object.hasOwn(counters,workerData?.role)
const counts=child?workerData.counts:new Int32Array(new SharedArrayBuffer(24))
const index=child?counters[workerData.role]:0
export class Rooms extends Map{
 reserve(limit){
  if(!limit)return true
  if(Atomics.add(counts,2,1)>=limit){Atomics.sub(counts,2,1);return false}
  Atomics.add(counts,index,1)
  return true
 }
 delete(key){
  const reserved=this.get(key)?.reserved
  if(!super.delete(key))return false
  if(reserved){Atomics.sub(counts,index,1);Atomics.sub(counts,2,1)}
  return true
 }
}
const instances=new Map()
function sendToArena(ws,role,settle){
 let instance=instances.get(role)
 if(!instance){instance={clients:new Set()};instances.set(role,instance)}
 const {clients}=instance
 let simulation=instance.worker
 if(!simulation){
  simulation=instance.worker=new Worker(new URL('./server.mjs',import.meta.url),{
   env:{...process.env,F07_MAP:role,F07_ORIGIN:'',F07_TEST_SPEED:ws.roomLimit?'1':process.env.F07_TEST_SPEED||'1',F07_PRIVATE_HOST:'0'},
   workerData:{role,counts,limit:ws.roomLimit}
  })
  simulation.on('message',m=>{if(m.match)settle?.(m.match)})
  simulation.on('error',e=>console.error(role+' simulation stopped',e.message))
  simulation.on('exit',()=>{
   instances.delete(role)
   Atomics.sub(counts,2,Atomics.exchange(counts,counters[role],0))
   for(const ws of clients)ws.terminate()
  })
 }
 const {port1:port,port2}=new MessageChannel()
 const tx=data=>port.postMessage(data)
 let flight=0,queued=0
 // The worker stops sending when the socket is congested. Also report the
 // completion of pending writes, or it cannot observe an empty queue again.
 const progress=error=>{
  if(ws.readyState!==1)return
  if(error)return ws.terminate()
  const bytes=ws.bufferedAmount
  if(bytes!==queued){queued=bytes;tx({queued})}
 }
 clients.add(ws)
 simulation.postMessage({port:port2,account:ws.account,nickname:ws.nickname,melee:ws.melee,party:ws.party},[port2])
 if(ws.account)ws.updateParty=party=>tx({party})
 ws.on('error',()=>ws.terminate())
 ws.on('close',()=>{clients.delete(ws);port.close()})
 ws.on('message',bytes=>{
  if(++flight>128)return ws.close(1008)
  tx({data:bytes.toString()})
 })
 ws.on('pong',()=>tx({pong:true}))
 port.on('message',m=>{
  if(ws.readyState!==1)return
  if(m.ack){flight--;return}
  if(m.roomPresence)return ws.roomPresence?.(m.roomPresence)
  if(m.close)return ws.close(m.close)
  if(m.ping)return ws.ping()
  if(ws.bufferedAmount>524288)return ws.close(1013)
  ws.send(m.data,progress)
  progress()
 })
}
export function route(io,cloud,privateHost,settle){
 if(child){
  parentPort.on('message',({port,account,nickname,melee,party})=>{
   const ws=Object.assign(new EventEmitter(),{
    readyState:1,bufferedAmount:0,roomLimit:workerData.limit,account,nickname,melee,party,
    roomPresence:account?info=>port.postMessage({roomPresence:info}):null,
    send(data){if(this.readyState===1)port.postMessage({data})},
    ping(){port.postMessage({ping:true})},
    close(close=1000){if(this.readyState===1){this.readyState=2;port.postMessage({close})}},
    terminate(){this.close(1011)}
   })
   port.on('close',()=>{ws.readyState=3;ws.emit('close')})
   port.on('message',m=>{
    if(ws.readyState!==1)return
    if(m.party!==undefined)ws.party=m.party
    else if(m.data!==undefined){port.postMessage({ack:true});ws.emit('message',m.data)}
    else if(m.pong)ws.emit('pong')
    else ws.bufferedAmount=m.queued
   })
   io.emit('connection',ws)
  })
 }else{
  io.on('connection',(ws,req)=>{
   if(cloud)ws.roomLimit=cloud.roomLimit
   const role={'/school':'school','/train':'train','/?arena=tide':'tide','/?arena=relay':'relay'}[req?.url]
   if(!privateHost&&role){
    ws.bridged=true
    sendToArena(ws,role,settle)
   }
  })
 }
}
