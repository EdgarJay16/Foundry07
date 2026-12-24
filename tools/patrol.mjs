// Opponent must be able to find a stationary human on either deck, without
// reading that player's position until vision or sound makes contact.
import assert from 'node:assert/strict'
process.env.F07_MAP='train'
const {start,tick,lobby}=await import('./authority.mjs')
const {rng}=await import('../public/world.mjs')
const results=[],miss=[],falls=[]
const first=Number(process.argv[3]||0)
for(let n=first;n<first+Number(process.argv[2]||36);n++){
 Math.random=rng(n+635)
 const r={players:[{id:0,ws:{readyState:0}}]}
 lobby(r);start(r);const [q,b]=r.players
 const initial=[q.x,q.y,q.z,b.y]
 for(let i=0;i<3000&&r.phase==='play';i++){
  q.input.z=i>90&&i<123?-Math.sign(q.z):0
  q.last=Date.now()
  tick(r)
  if(first&&i%240===0)console.log([r.time,q.x,q.y,q.z,q.hp,b.x,b.y,b.z,b.focus?.id??-1,b.memory?.until||0,b.route[0]?.x??0,b.route[0]?.z??0,b.shot,b.patrol?.y||0].map(n=>+n.toFixed(1)).join(' '))
 }
 if(r.winner===1&&b.kills===1)results.push(Math.ceil(r.time))
 else if(!b.hp)falls.push(n)
 else miss.push([n,initial,Math.round(q.z),Math.round(b.z),b.y,b.weapon])
}
results.sort((a,b)=>a-b)
console.log({wins:results.length,median:results[results.length>>1],worst:results.at(-1),timeouts:miss.length,miss:miss.slice(0,4),falls})
assert.equal(falls.length,0);assert.equal(miss.length,0)
