// Portable objectives on a real loopback server. No world writes, private
// commands or forced teleports. Use public snapshots and normal controller input.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {testHost} from '../cloud/test-host.mjs'
import {WebSocket} from '../ws/wrapper.mjs'
import {decoder,wireVersion} from '../public/wire.mjs'
import {switchWorld,distance,eyePoint,visible} from '../public/world.mjs'

const map=process.argv[2]
assert(['relay','tide'].includes(map))
const coop=map==='tide'
await switchWorld(map)
const {path}=await import('../navigation.mjs')
const host=await testHost(false,true)
const peers=[]
async function until(fn,ms=12000){
 const until=Date.now()+ms
 while(!fn()){assert(Date.now()<until,String(fn));await wait(20)}
}
async function connect(data){
 const s=new WebSocket(host.url.replace('http:','ws:')+'/?arena='+map,{origin:host.url})
 const c={s,seq:0,route:[],next:0,send:m=>s.send(JSON.stringify(m))}
 const decode=decoder()
 s.on('message',d=>{
  const raw=JSON.parse(d),m=decode(raw)
  if(raw.event==='frame')c.send({type:'seen',round:m.round,at:m.time})
  if(m.event==='probe')c.send({type:'echo',n:m.n})
  if(m.event==='error')throw Error(m.reason)
  c[m.event]=m
 })
 await once(s,'open')
 c.send({wire:wireVersion,deltas:1,...data})
 await until(()=>c.state?.phase==='lobby')
 return c
}
function steer(c){
 const m=c.state,p=m.players[m.id],z=m.zone,e=z.ex,t=m.time
 if(!p.hp||e.phase!==1){c.next=0;c.route=[];return}
 let goal=z.next
 if(coop&&e.owner>=0)goal=m.players[e.owner]
 if(!coop&&m.id>0)return
 if(t>=c.next){
  c.route=path(p,goal);c.next=t+.6
 }
 while(c.route.length&&distance(c.route[0],p)<.55)c.route.shift()
 const a=distance(goal,p)>1.4?c.route[0]:null
 const q=coop&&m.players.slice(4).filter(q=>q.hp&&visible(p,q)).sort((a,b)=>distance(a,p)-distance(b,p))[0]
 const A=eyePoint(p),B=q?eyePoint(q):a||A,x=B.x-A.x,y=B.y-A.y-.31,dz=B.z-A.z
 const speed=a?1/Math.max(.56,Math.hypot(a.x-p.x,a.z-p.z)):0,fire=!!q&&t%1.37<1.1
 c.send({type:'input',round:m.round,stage:e.i,seq:++c.seq,x:a?(a.x-p.x)*speed:0,z:a?(a.z-p.z)*speed:0,
   yaw:Math.atan2(x,-dz),pitch:q?Math.atan2(y,Math.hypot(x,dz)):0,fire,ads:fire,run:!fire})
}
let timer
try{
 const leader=await connect({type:'create'})
 peers.push(leader)
 const code=leader.joined.code
 for(let i=1;i<(coop?4:8);i++)peers.push(await connect({type:'join',code}))
 leader.send({type:'start'})
 await until(()=>peers.every(c=>c.state.phase==='play'))
 const round=leader.state.round
 for(const c of peers)c.send({type:'draft',stage:0,pick:1,gunSlot:1,round})
 await until(()=>peers.every(c=>c.state.zone.ex.cards[c.state.id].length===1))
 timer=setInterval(()=>peers.forEach(steer),1000/30)
 let attempts=0,confirmed=false,command,after=false
 const end=Date.now()+145000
 while(Date.now()<end){
  await wait(28)
  const m=leader.state,e=m.zone.ex
  if(e.phase===2)break
  if(command){
   if(e.owner!==command.id){
    if(coop&&e.owner>=0&&e.pass>command.packet.version&&m.players[command.id].hp&&e.legs===0){
     confirmed=true;break
    }
    if(!coop&&e.lure&&!confirmed)confirmed=true
    if(!confirmed)command=null
   }else if(confirmed&&!coop&&!e.lure&&e.pass===undefined){
    // Re-acquiring the same dispatch must not pay take points twice.
    assert.equal(e.live[command.id],command.points)
    after=true;break
   }else if(m.time-command.time>1.5)command=null
   if(command)continue
  }
  if(e.owner<0||e.pass===undefined)continue
  const id=e.owner,p=m.players[id]
  if(p.load||p.heal||!p.hp)continue
  if(coop&&!m.players.slice(0,4).some(q=>q.id!==id&&q.hp&&distance(p,q)<2))continue
  const packet={type:'pass',round,stage:e.i,version:e.pass}
  command={packet,id,time:m.time,points:e.live?.[id]}
  peers[id].send(packet);peers[id].send(packet)
  attempts++
 }
 assert(confirmed&&(coop||after),map+' exchange not observed in '+attempts+' attempts')
 assert(leader.state.zone.ex.cards.every(x=>x.length===1))
 console.log(map,'PASS',peers.length,'controllers',coop?'direct co-op handoff':'decoy and recovery without duplicate credit',
  'attempts',attempts,'timestamp',leader.state.time.toFixed(1))
}finally{
 clearInterval(timer)
 for(const peer of peers)peer.s.close()
 await host.stop()
}
