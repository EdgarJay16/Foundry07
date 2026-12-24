// Bound local network QA to free resources. This never probes or controls any other app.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {getHeapStatistics} from 'node:v8'

export async function guard(stopServer){
 if(process.platform!=='win32'||!process.env.F07_PY)return ()=>{}
 const child=spawn(process.env.F07_PY,[fileURLToPath(new URL('reserve.py',import.meta.url)),'--watch'],{windowsHide:true,stdio:['pipe','pipe','inherit']})
 const stream=createInterface({input:child.stdout})
 let closed=false,first=null,min
 function close(){
  if(closed)return
  closed=true
  child.kill()
  console.log('Test minimum reserve GiB',min)
 }
 function abort(why){
  if(closed)return
  console.error('Stopping QA room:',why)
  close()
  try{stopServer()}finally{process.exit(2)}
 }
 const keys=['physical','commit','disk']
 // The packed channel is one bounded in-process VM with in-memory links.
 // No sockets, second game process, browser, rasterisation or disk cache.
 // With the compact navigation graph and capped V8 heap, keep at least
 // 20 times the permitted heap available at startup. Abort on a 50 MiB
 // disk drop, low commit, or unexpected growth outside the managed heap.
 const memoryOnly=process.argv[1].endsWith('scrimmage.mjs')&&process.argv.includes('--packed')&&
  process.argv[3]==='1'&&getHeapStatistics().heap_size_limit<144*1024**2
 let peakRSS=0
 const ready=new Promise(resolve=>{
  stream.on('line',line=>{
   let state
   try{state=JSON.parse(line)}catch{return abort('invalid telemetry')}
   if(!keys.every(k=>Number.isFinite(state[k])))return abort('missing telemetry')
   if(!first){
    first=state
    min=Object.fromEntries(keys.map(k=>[k,state[k]]))
    if(memoryOnly?(state.physical<3.2||state.commit<4.7||state.disk<2.85):
      (state.physical<5.8||state.commit<5.8||state.disk<5.3))return abort('insufficient reserve at launch')
    resolve()
   }
   for(const k of keys)min[k]=Math.min(min[k],state[k])
   if(memoryOnly){
    peakRSS=Math.max(peakRSS,Math.ceil(process.memoryUsage.rss()/1048576))
    min.peakRSSMiB=peakRSS
   }
   if(memoryOnly?(peakRSS>295||state.physical<2.6||state.commit<3.6||state.disk<Math.max(2.8,first.disk-.05)):
     (state.physical<3.3||state.commit<2.2||state.disk<Math.max(5,first.disk-.28)))abort('low resource reserve')
  })
 })
 stream.on('close',()=>abort('stopped telemetry'))
 child.on('error',()=>abort('cannot read telemetry'))
 await ready
 return close
}
