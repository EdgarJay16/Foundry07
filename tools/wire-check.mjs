// Replay real matches into both snapshot formats and compare every decoded
// field as observed by each seat. Includes observer transition, rematch,
// per-connection queue skips, plain clients and fresh compact reconnects.
import {decoder} from '../public/wire.mjs'
import {capacity} from '../public/arena.mjs'
import {rng} from '../public/world.mjs'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const file=new URL('../server.mjs',import.meta.url)
const server=readFileSync(file,'utf8')
const imports=server.split('\n').filter(s=>s.startsWith('import ')&&(s.includes('./public/')||s.includes('./navigation')||s.includes('./ws/career'))).join('\n')
registerHooks({load(url,context,next){
 if(url!==file.href)return next(url,context)
 return {shortCircuit:true,format:'module',source:imports+
  '\nconst dt=1/30,settle=()=>{},randomBytes=n=>({toString:()=>Math.floor(Math.random()*4294967296).toString(16)})\n'+
  server.slice(server.indexOf('const num='),server.indexOf("io.on('connection'"))+'\nexport {start,tick,lobby,snapshot}'}
}})
const {start,tick,lobby,snapshot}=await import(file.href)
Math.random=rng(9000521)
let packets=0,bytes=0,original=0,observers=0,refreshes=0,restores=0,skips=0,diffs=0
const seat=()=>({readyState:1,bufferedAmount:0,deltas:!process.argv.includes('--absolute'),decode:decoder(),send(raw){
 const msg=JSON.parse(raw)
 if(!['frame','state'].includes(msg.event))return
 if(!this.compact){this.original=msg;this.size=Buffer.byteLength(raw);return}
 const state=this.decode(msg)
 assert.deepEqual(state,this.original)
 if(msg.event==='frame'){
  if(msg.items!=null)refreshes++
  if(msg.diff)diffs++
  observers+=Number(!state.players[state.id].hp)
  packets++
  bytes+=Buffer.byteLength(raw)
  original+=this.size
 }
}})
const seats=Array.from({length:capacity},seat)
const r={players:[]}
for(let round=0;round<2;round++){
 lobby(r);start(r)
 for(let j=0;j<14000&&r.phase==='play';j++){
  tick(r)
  if(j%3===2&&r.phase==='play')continue
  if(j%559===13){seats[j%capacity]=seat();restores++}
  for(const p of r.players){
   // The uncompressed reference has its own channel. Switching negotiation
   // on a live channel would reset its baseline every test frame.
   const compact=seats[p.id]
   p.ws={readyState:1,compact:false,send:raw=>{compact.compact=false;compact.send(raw)}}
   p.ws.bufferedAmount=(j+121*p.id)%290<16?1e5:0
   if(p.ws.bufferedAmount)skips++
  }
  snapshot(r)
  for(const p of r.players){
   seats[p.id].bufferedAmount=p.ws.bufferedAmount
   p.ws=seats[p.id];p.ws.compact=true
  }
  snapshot(r)
  for(const p of r.players)p.ws=null
 }
 assert.equal(r.phase,'end')
}
console.log(JSON.stringify({packets,observers,restores,skips,refreshes,diffs,bytes,original,reductionPercent:+((1-bytes/original)*100).toFixed(2)}))
assert(process.argv.includes('--absolute')?diffs===0:diffs>packets*.8)
assert(packets>20000&&bytes/original<.53&&observers>100&&restores>10&&refreshes>120&&refreshes<packets*.16)
