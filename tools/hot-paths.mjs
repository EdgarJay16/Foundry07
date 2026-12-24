// Dev.cmd node tools/hot-paths.mjs
// Reproducible local CPU timings. Microseconds per lookup or per room update,
// never presented as a browser frame rate or an estimate of server capacity.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {lobby,start,snapshot} from './authority.mjs'
import {arenaName,capacity} from '../public/arena.mjs'
import {rng} from '../public/world.mjs'
import {lootFor} from '../public/distribution.mjs'
import {freshLoadout} from '../public/loadout.mjs'
import {options} from '../public/arsenal.mjs'

if(arenaName==='foundry'){
 for(const map of ['school','train'])execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{stdio:'inherit',env:{...process.env,F07_MAP:map}})
}
Math.random=rng(99211)
const r=Math.random
const sig=createHash('sha256'),packets=createHash('sha256')
const samples=[]
for(let seed=1;seed<=4;seed++){
 const layout=lootFor(seed)
 const drops=layout.slice(0,7).map((v,j)=>({...v,t:2,x:v.x+.22,rev:j}))
 const items=[...layout,...drops].map(l=>!l.inactive&&r()>.08),bits=items.map(Number).join('')
 const player={weapon:4,...freshLoadout(),armor:0,hp:100}
 player.owned[4]=true;player.rack=[4,-1]
 // Use both faces of boundaries in addition to uniform offsets, including
 // all floors, server arrays and compact network bit strings.
 for(let i=0;i<1024;i++){
  const pick=Math.floor(r()*layout.length),l=layout[pick]
  const p={x:l.x+(i%11===0?2.65:(r()-.5)*8),y:l.y+(i%7===0?1.281:0),z:l.z+(i%11===0?0:(r()-.5)*8),yaw:r()*6.28,pitch:r()-.8,crouch:r()}
  const args=[p,player,i%2?bits:items,drops,pick,layout,!!(i&2)]
  const result=options(...args)
  sig.update(JSON.stringify(result.map(({i,l,d,rank,add})=>[i,l.t,d,rank,add])))
  assert(result.every(v=>v.l===(layout[v.i]||drops[v.i-layout.length])))
  samples.push(args)
 }
}
const seat=id=>({id,ws:{readyState:1,compact:true,bufferedAmount:0,send(raw){if(capture)packets.update(raw);count+=raw.length}}})
let capture=true,count=0
const room={players:Array.from({length:capacity},(_,id)=>seat(id))}
lobby(room);start(room)
const sync=i=>{
 room.time=i/20
 room.players[0].x+=.00002
 room.players[0].hp=i%59<11?0:100
 if(i%97===0)room.serial++
 snapshot(room)
}
for(let j=0;j<200;j++)sync(j)
capture=false
const bench=(n,run)=>{
 const t=[]
 for(let pass=0;pass<7;pass++){
  const begin=performance.now()
  for(let i=0;i<n;i++)run(i)
  t.push(1000*(performance.now()-begin)/n)
 }
 return Number(t.slice(2).sort((a,b)=>a-b)[2].toFixed(3))
}
const lookupUS=bench(16384,i=>{count+=options(...samples[i&4095]).length})
const roomUS=bench(3000,sync)
assert(count>1000000)
console.log(JSON.stringify({map:arenaName,layout:lootFor(1).length,samples:samples.length,lookupUS,roomUS,loot:sig.digest('hex'),wire:packets.digest('hex')}))
