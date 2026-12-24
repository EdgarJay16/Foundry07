// Deterministic, fast-forwarded authority with real navigation, loot and gunplay.
import {school,levelOf,matchSeconds} from '../public/arena.mjs'
import {guns,blocked} from '../public/world.mjs'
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
  server.slice(server.indexOf('const num='),server.indexOf("io.on('connection'"))+'\nexport {start,lobby,interact,inventory,advancePlate,damage,tick}'}
}})
const {start,lobby,interact,inventory,advancePlate,damage,tick}=await import(file.href)

Math.random=rng(17411)
const r={players:[]}
lobby(r);start(r);r.time=2
const i=r.loot.findIndex(l=>l.t===3&&!l.inactive)
assert(i>=0)
const [a,b]=r.players
const item=r.loot[i]
const position=p=>Object.assign(p,{x:item.x,z:item.z,y:item.y,drop:null,hp:100,armor:0,heal:0,input:{}})
position(a);position(b)
const take=()=>interact(r,a,i)
const bag=()=>inventory(r,b,{type:'loot',i,round:r.round,key:'',rev:0})
interact(r,a,i,true)
assert.equal(a.heal,0)
take()
assert.equal(a.heal,2)
for(let j=0;j<59;j++)advancePlate(r,a,{})
assert.equal(a.armor,0)
assert(r.items[i])
advancePlate(r,a,{fire:true})
assert.equal(a.heal,0)
assert(r.items[i])
take()
a.x+=4
advancePlate(r,a,{})
assert.equal(a.heal,0)
assert(r.items[i])
position(a)
take()
damage(r,a,1,b)
assert.equal(a.heal,0)
assert(r.items[i])
take()
assert.equal(bag(),'ok')
for(let j=0;j<60;j++){
 advancePlate(r,b,{})
 advancePlate(r,a,{})
}
assert.equal(b.armor,50)
assert.equal(a.armor,0)
assert(!r.items[i]&&!a.heal&&!b.heal)
r.items[i]=true
a.armor=72
take()
for(let j=0;j<60;j++)advancePlate(r,a,{})
assert.equal(a.armor,75)
assert(!r.items[i])
console.log('PASS',school?'school':'foundry','2s field armor via F and pack, interruption, movement, two clients racing, cap')

// The final kill coincides with a damaging tick outside the last safe zone.
const duel={players:[]}
lobby(duel);start(duel)
duel.time=matchSeconds-1.01
const [attacker,target,...rest]=duel.players
for(const p of rest)p.hp=0
if(!school)Object.assign(attacker,{x:0,y:0,z:93})
for(const p of [attacker,target]){
 Object.assign(p,{bot:false,ws:{readyState:0},last:Date.now(),hp:1,armor:0,drop:null,
  x:attacker.x,y:attacker.y,z:attacker.z-(p===target?1.1:0),
  input:{x:0,z:0,yaw:0,pitch:-.18,fire:p===attacker}})
}
if(school)duel.order=[levelOf(attacker.y),...[0,1,2,3].filter(f=>f!==levelOf(attacker.y))]
for(const z of duel.zones)Object.assign(z,{x:attacker.x+25,r:1})
tick(duel)
assert.equal(attacker.kills,1)
assert.equal(duel.winner,attacker.id)
assert.equal(duel.feed.length,1)
assert.equal(attacker.hp,1)
console.log('PASS last elimination beats same-tick zone damage')
