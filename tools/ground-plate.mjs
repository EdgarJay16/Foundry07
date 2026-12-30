// Deterministic, fast-forwarded authority with real navigation, loot and gunplay.
import {arenaName,train,school,levelOf,matchSeconds} from '../public/arena.mjs'
import {footfall} from '../public/network.mjs'
import {advanceUse,interrupt,recovery} from '../public/support.mjs'
import {bagCap} from '../public/loadout.mjs'
import {decoder,encodeSnapshot} from '../public/wire.mjs'
import {guns,blocked} from '../public/world.mjs'
import {capacity} from '../public/arena.mjs'
import {rng} from '../public/world.mjs'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
{
 const base={hp:75,armor:0,underFire:0,memory:null,plates:2,heavyPlates:1,wraps:1,med:1,weapon:4}
 assert.equal(recovery(base,1,true),'plate')
 assert.equal(recovery(base,4,true),'heavyPlate')
 assert.equal(recovery({...base,hp:23},1,false),'wrap')
 assert.equal(recovery({...base,hp:23},7,true),'heal')
 assert.equal(recovery({...base,armor:51},8,true),'plate')
 const flank={...base,hp:80,memory:{until:15},lostAt:8,plates:0}
 assert.equal(recovery(flank,8.5,false),null)
 assert.notEqual(recovery(flank,9,true),'heavyPlate')
 assert.equal(recovery(flank,11,true),'heavyPlate')
 assert.equal(recovery({...flank,hp:44},11,true),'heal')
 assert.equal(recovery({...flank,hp:23},8.3,false),'wrap')
 const track={},q={weapon:3,ads:true,travel:0,speed:3/7.6}
 for(let i=0;i<40;i++){q.travel+=.3;assert.equal(footfall(track,q,100*i),null)}
 q.vy=-4;footfall(track,q,4000);q.vy=0
 assert(footfall(track,q,4100)?.landing)
 q.ads=false;q.speed=3.52/7.6;q.travel+=1.6
 assert(footfall(track,q,4200))
}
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
assert(r.players.every(p=>p.armor===50&&p.plates===0&&p.heavyPlates===0))
const position=p=>Object.assign(p,{x:item.x,z:item.z,y:item.y,drop:null,hp:100,heal:0,input:{x:1,run:true},vx:4})
position(a);position(b)
const take=()=>interact(r,a,i)
const bag=()=>inventory(r,b,{type:'loot',i,round:r.round,key:'',rev:0})
take()
assert.equal(a.armor,50);assert.equal(a.heal,0);assert.equal(a.vx,4);assert.equal(a.plates,1)
assert(!r.items[i]&&!a.use)
assert.equal(bag(),'changed');assert.equal(b.armor,50)
take();assert.equal(a.plates,1)
r.items[i]=true
assert.equal(bag(),'ok');assert.equal(b.armor,50);assert.equal(b.heal,0)
assert.equal(b.plates,1);take();assert.equal(a.plates,1)
r.items[i]=true
a.armor=100;a.bag=Array(bagCap).fill(8)
a.x=item.x+4;take();assert.equal(a.plates,1)
a.x=item.x;interact(r,a,i,true);assert.equal(a.plates,2);assert.equal(a.armor,100)
for(let j=0;j<2;j++){r.items[i]=true;take()}
assert.equal(a.plates,4)
r.items[i]=true
take();assert(r.items[i])
assert.equal(a.armor,100)
r.time+=1;b.armor=3;b.plates=4
assert.equal(bag(),'reserve');assert(r.items[i])
const heavy=r.loot.findIndex(l=>l.t===17&&!l.inactive)
assert(heavy>=0)
const site=r.loot[heavy]
Object.assign(a,{x:site.x,y:site.y,z:site.z})
for(let j=0;j<3;j++){r.items[heavy]=true;interact(r,a,heavy)}
assert(r.items[heavy]);assert.equal(a.heavyPlates,2);assert.equal(a.plates,4)
const use=type=>inventory(r,a,{type,duration:0,value:999})
assert.equal(use('heavyPlate'),'reserve')
a.armor=2
assert.equal(use('heavyPlate'),'ok')
assert.equal(a.heal,6);assert.equal(use('plate'),'busy')
advanceUse(a,5.999);assert.equal(a.armor,2)
assert.equal(a.heavyPlates,2);interrupt(a);advanceUse(a,1)
assert.equal(a.armor,2);assert.equal(a.heavyPlates,2)
assert.equal(use('plate'),'ok')
damage(r,a,1,b)
assert(!a.heal&&!a.use);assert.equal(a.plates,4)
assert.equal(use('plate'),'ok')
for(let j=0;j<60;j++)advanceUse(a,1/30)
assert.equal(a.plates,3);assert.equal(a.armor,26)
assert.equal(use('heavyPlate'),'ok')
advanceUse(a,6);advanceUse(a,6)
assert.equal(a.armor,100);a.armor=75;assert.equal(a.heavyPlates,1)
const ch={deltas:true},decode=decoder()
const frame=()=>decode(JSON.parse(encodeSnapshot({...r,items:r.items.join('')},a,ch,r.serial)))
assert.equal(frame().heavyPlates,1)
assert.equal(use('plate'),'ok');advanceUse(a,2)
assert.equal(a.armor,100);assert.equal(a.plates,2)
assert.equal(frame().plates,2);assert.equal(frame().heavyPlates,1)
assert.equal(use('plate'),'reserve')
Object.assign(b,{x:a.x,y:a.y,z:a.z,vy:0,heavyPlates:2})
damage(r,b,500,a)
const d=r.drops.at(-1),id=r.items.length-1
assert.equal(d.contents.plates,4);assert.equal(d.contents.heavyPlates,2)
Object.assign(a,{x:d.x,y:d.y,z:d.z})
const offer={type:'loot',round:r.round,rev:d.rev,i:id,key:'heavyPlates'}
assert.equal(inventory(r,a,offer),'ok')
assert.equal(a.heavyPlates,2);assert.equal(d.contents.heavyPlates,1);assert.equal(d.contents.plates,4)
r.time+=1;assert.equal(inventory(r,a,offer),'changed')
assert.equal(inventory(r,a,{...offer,rev:d.rev,key:''}),'ok')
assert.equal(a.plates,4);assert.equal(a.heavyPlates,2)
assert.equal(d.contents.plates,2);assert.equal(d.contents.heavyPlates,1)
r.time+=1;assert.equal(inventory(r,a,{...offer,rev:d.rev,key:''}),'full')
assert(r.items[id])
// A discarded plate keeps its size and can be reclaimed on the same map.
const previous=r.drops.length
assert.equal(inventory(r,a,{type:'discard',kind:'heavyPlate',i:0}),'ok')
assert.equal(a.heavyPlates,1)
assert.equal(r.drops.length,previous+1)
const tossed=r.drops.at(-1)
assert.equal(tossed.contents.heavyPlates,1)
assert.equal(tossed.contents.plates,0)
r.time+=1
Object.assign(a,{x:tossed.x,y:tossed.y,z:tossed.z})
assert.equal(inventory(r,a,{...offer,i:r.items.length-1,rev:tossed.rev}),'ok')
assert.equal(a.heavyPlates,2);assert(!r.items.at(-1))
console.log('PASS',arenaName,'2/4 on spawn, manual 4+2, full bag, held pickup, contention, cancellation, damage, simulated ticks, snapshots, partial death bags')

// A bot without a visible threat must use the same timer as a player. It
// should save its heavy plate when it is only missing a single segment.
for(const [armor,chosen,ticks] of [[0,'heavyPlate',180],[50,'heavyPlate',180],[75,'plate',60]]){
 const sim={players:[]}
 lobby(sim);start(sim);sim.time=2;sim.items.fill(false)
 const bot=sim.players[0],far=sim.players.at(-1)
 for(const q of sim.players)if(q!==bot&&q!==far)q.hp=0
 Object.assign(far,{bot:false,ws:{readyState:0},last:Date.now(),drop:null})
 Object.assign(bot,{plates:1,heavyPlates:1,armor,weapon:2,drop:null,think:0})
 bot.owned[2]=true;bot.mags[2]=15;bot.ammo[2]=45
 tick(sim)
 assert.equal(bot.use,chosen)
 for(let n=1;n<ticks-1;n++)tick(sim)
 assert.equal(bot.armor,armor)
 assert.equal(bot.plates+bot.heavyPlates,2)
 tick(sim)
 assert.equal(bot.armor,100)
 assert.equal(bot.plates+bot.heavyPlates,1)
 assert.equal(bot.heavyPlates,Number(chosen==='plate'))
}
console.log('PASS',arenaName,'bot armor selection and equal timing')
if(train)process.exit(0)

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
