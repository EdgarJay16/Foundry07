import {station,bench} from './yard.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {spawns,move,trace,loot} from '../public/world.mjs'
import {gunFor} from '../public/loadout.mjs'
import {path} from '../navigation.mjs'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
function traverse(p,waypoints){
 for(let [x,y,z] of waypoints){
  for(let n=0;n<900&&Math.hypot(x-p.x,z-p.z)>.12;n++)move(p,{x:x-p.x,z:z-p.z},1/30)
  assert(Math.hypot(x-p.x,y-p.y,z-p.z)<.25,JSON.stringify({p,target:[x,y,z]}))
 }
}
traverse({x:-22,z:19,y:0,vy:0},[[-22,6,1],[-22,12,-20],[-14,12,-20],[-14,18,-.9],[-22,18,-.9],[-22,18,-78],[-10,18,-78],[-10,12,-65],[-14,12,-65],[-14,6,-79],[-18,6,-79],[-18,0,-65]])
traverse({x:36.2,z:57,y:0,vy:0},[[36.2,-4,43],[36.2,-4,5],[39.73,-4,-5],[39.73,-4,-39],[36.2,-4,-44],[36.2,0,-57]])
for(let [a,b] of [[{x:-22,y:0,z:19},{x:-22,y:18,z:-77}],[{x:36,y:0,z:57},{x:36,y:0,z:-57}]]){
 let end=path(a,b).at(-1)
 assert(Math.hypot(end.x-b.x,end.y-b.y,end.z-b.z)<1.1)
}
assert(trace(-100,1.55,93,1,0,0,55)>=40)
assert(trace(-100,1.55,86,1,0,0,55)<10)
console.log('PASS skybridge, control room, gallery, pathfinding and cover')
const port=18200+Math.round(Math.random()*400)
let server=spawn(process.execPath,['tools/range.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','inherit']})
async function until(f){
 for(let i=0;i<450;i++){if(f())return;await wait(25)}
 throw new Error('Timeout: '+f)
}
async function join(type,code,token){
 let ws=new WebSocket('ws://127.0.0.1:'+port)
 let c={ws,events:[],send:m=>ws.send(JSON.stringify(m)),seq:0}
 ws.onmessage=({data})=>{
  let m=JSON.parse(data);c[m.event]=m
  if(m.event==='state')c.p=m.players.find(p=>p.id===m.id)
  else c.events.push(m)
 }
 await Promise.race([once(ws,'open'),once(ws,'error').then(()=>{throw Error('WebSocket failed')})])
 c.send({type,name:'M',code,token});await until(()=>c.p||c.error)
 return c
}
let pump
try{
 await once(server.stdout,'data')
 let owner=await join('create'),{code}=owner.joined
 let peers=[]
 for(let i=1;i<spawns.length;i++)peers.push(await join('join',code))
 let [target,runner]=peers
 target.send({type:'start'});await wait(300);assert.equal(owner.state.phase,'lobby')
 owner.send({type:'start'});await until(()=>owner.state?.time>.06)
 assert.equal(owner.state.players.length,spawns.length)
 assert(owner.state.players.every(p=>!p.bot&&p.online))
 owner.send({type:'take',i:station[0][0]})
 await until(()=>!owner.p.drop)
 assert.equal(owner.p.weapon,3);assert.equal(owner.grab,undefined)
 owner.send({type:'take',i:station[0][0]});await until(()=>owner.p.weapon===2)
 let shooting=true,moving=true
 pump=setInterval(()=>{
  owner.send({type:'input',seq:++owner.seq,yaw:Math.PI/2,pitch:-.012,fire:shooting,ads:true})
  runner.send({type:'input',seq:++runner.seq,x:0,z:moving?-1:0})
 },33)
 // The seventh sector changes the starts. Use this seat's station rather
 // than a stale pickup index on the other side of the freight yard.
 await until(()=>runner.p.z<92.65);moving=false
 const pickup=bench[runner.p.id][4]
 runner.send({type:'take',i:pickup});await until(()=>runner.grab)
 const expected=gunFor(loot[pickup].t)
 assert(expected>=0)
 assert.equal(runner.p.hp,100)
 await until(()=>target.p.hp===0);shooting=false
 assert.equal(owner.kill.source,owner.p.id);assert(owner.hit)
 const incoming=target.events.filter(e=>e.event==='hurt')
 assert(incoming.some(e=>e.armor&&e.flesh))
 assert(incoming.some(e=>!e.armor&&e.flesh))
 assert(incoming.every(e=>Number.isFinite(e.x)&&Number.isFinite(e.z)))
 assert.equal(owner.events.filter(e=>e.event==='hit'&&e.kill).length,1)
 owner.send({type:'reload'});await until(()=>owner.p.load>0)
 await until(()=>owner.state.mags[2]===15)
 target.send({type:'input',fire:true});await wait(160)
 assert.equal(target.p.hp,0)
 console.log('PASS owner-only start,',spawns.length,'peers, hold fire, loot, damage, hit markers, kill feed, reload and no respawn')
 runner.ws.close();await until(()=>owner.state.players[2]?.online===false)
 clearInterval(pump)
 let c=await join('resume',code,runner.joined.token)
 assert.equal(c.p.id,2);assert.equal(c.p.weapon,expected)
 owner.ws.close()
 await until(()=>c.state.host!==0)
 assert.equal(c.state.host,1)
 console.log('PASS reconnect retains inventory and transfers host')
}finally{clearInterval(pump);server.kill()}
