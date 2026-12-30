import {capacity,arenaPath} from '../public/arena.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {spawns,move,stairs,loot,blocked,walkSpeed} from '../public/world.mjs'
for(let s of stairs){
 let p={x:s.x,z:s.z,y:s.y,vy:0}
 // Allow the standing start, then check the landing at the actual end of the flight.
 const distance=s.n*.36,limit=Math.ceil((.35+distance/walkSpeed)*30)
 for(let i=0;i<limit&&(p.z-s.z)*s.dir<distance;i++)move(p,{z:s.dir,x:0},1/30)
 assert((p.z-s.z)*s.dir>=distance)
 console.log('stair',s.x,s.z,p.y,p.z)
 assert(Math.abs(p.y-s.y-s.rise)<.28)
}
for(let p of [...spawns,...loot])assert(!blocked(p.x,p.z,p.y))
let server=spawn(process.execPath,['server.mjs'],{windowsHide:true,env:{...process.env,PORT:'17078',HOST:'127.0.0.1',F07_TEST_SPEED:'18'},stdio:['ignore','pipe','inherit']})
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(check){for(let i=0;i<1800;i++){if(check())return;await wait(25)}throw Error('timeout '+check)}
async function join(type,code,token){
 let ws=new WebSocket('ws://127.0.0.1:17078'+arenaPath)
 let c={send:m=>ws.send(JSON.stringify(m)),ws,events:[],stages:new Set()}
 ws.onmessage=({data})=>{let m=JSON.parse(data)
  if(m.event==='state'){c.s=m;c.stages.add(m.zone.stage)}
  else{c.events.push(m);c[m.event]=m}
 }
 await Promise.race([once(ws,'open'),once(ws,'error').then(()=>{throw Error('WebSocket connection failed')})]);c.send({type,code,token,name:'Check'})
 await until(()=>c.joined||c.error)
 return c
}
try{
 await once(server.stdout,'data')
 let a=await join('create'),code=a.joined.code
 let peers=await Promise.all(Array.from({length:capacity-1},()=>join('join',code)))
 assert.equal((await join('join',code)).error.reason,'full')
 a.send({type:'start'});await until(()=>a.s?.time>1)
 peers[0].ws.close()
 let restored=await join('resume',code,peers[0].joined.token)
 assert.equal(restored.joined.id,peers[0].joined.id)
 await until(()=>a.s.phase==='end')
 console.log(capacity,'clients',a.s.winner,a.s.time,a.stages,'kills',a.events.filter(m=>m.event==='kill').length)
 assert.equal(a.s.players.filter(p=>p.hp>0).length,1)
 a.send({type:'again'});await until(()=>a.s.phase==='lobby')
 assert.equal(a.s.players.length,capacity)
 let b=await join('create');b.send({type:'start'});await until(()=>b.end)
 const bots=b.s.players.filter(p=>p.bot)
 assert.equal(bots.length,capacity-1)
 assert(bots.every(p=>p.name)&&new Set(bots.map(p=>p.name)).size===bots.length)
 console.log('Bot match',b.end,b.s.time,b.stages,b.events.filter(m=>m.event==='kill'))
}finally{server.kill()}
