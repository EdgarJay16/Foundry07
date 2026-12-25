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
  server.slice(server.indexOf('const num='),server.indexOf("io.on('connection'"))+'\nexport {start,lobby,interact,inventory,damage,tick}'}
}})
const {start,lobby,interact,inventory,damage,tick}=await import(file.href)

Math.random=rng(17411)
const r={players:[]}
lobby(r);start(r);r.time=2
const i=r.loot.findIndex(l=>l.t===3&&!l.inactive)
assert(i>=0)
const [a,b]=r.players
const item=r.loot[i]
assert(r.players.every(p=>p.armor===50))
const position=p=>Object.assign(p,{x:item.x,z:item.z,y:item.y,drop:null,hp:100,heal:0,input:{x:1,run:true},vx:4})
position(a);position(b)
const take=()=>interact(r,a,i)
const bag=()=>inventory(r,b,{type:'loot',i,round:r.round,key:'',rev:0})
take()
assert.equal(a.armor,75);assert.equal(a.heal,0);assert.equal(a.vx,4)
assert(!r.items[i]&&!a.use)
assert.equal(bag(),'changed');assert.equal(b.armor,50)
take();assert.equal(a.armor,75)
r.items[i]=true
assert.equal(bag(),'ok');assert.equal(b.armor,75);assert.equal(b.heal,0)
take();assert.equal(a.armor,75)
r.items[i]=true
a.armor=96
a.x=item.x+4;take();assert.equal(a.armor,96)
a.x=item.x;interact(r,a,i,true);assert.equal(a.armor,100)
r.items[i]=true
take();assert(r.items[i])
assert.equal(a.armor,100)
r.time+=1;b.armor=100
assert.equal(bag(),'reserve');assert(r.items[i])
console.log('PASS',school?'school':'foundry','2 plates on spawn, running F / inventory / sweep grant once, range, contested pickup and cap of 4')

// Skip a field plate if the player is full, never start a timed action.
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
